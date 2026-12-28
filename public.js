// รายการพรรณไม้แบบการ์ด + ค้นหา (หน้าบ้าน) ใช้คู่กับ common.js

// 2. ตัวแปรของรายการพรรณไม้

const list = document.getElementById('list');
const count = document.getElementById('count');
const search = document.getElementById('search');

let plants = [];

// 4. แสดงรายการพรรณไม้

function renderPlants() {

  const keyword = search.value.trim().toLowerCase();

  const filtered = plants.filter(plant =>
    String(plant.plant_code || '').toLowerCase().includes(keyword) ||
    String(plant.thai_name || '').toLowerCase().includes(keyword) ||
    String(plant.scientific_name || '').toLowerCase().includes(keyword) ||
    String(plant.location || '').toLowerCase().includes(keyword)
  );

  list.replaceChildren();

  if (filtered.length === 0) {
    const li = document.createElement('li');
    li.className = 'message';
    li.textContent = plants.length
      ? 'ไม่พบข้อมูลที่ค้นหา'
      : 'ยังไม่มีข้อมูลพรรณไม้';
    list.appendChild(li);
    return;
  }

  filtered.forEach(plant => {

    const li = document.createElement('li');
    li.className = 'plant-card';

    const code = document.createElement('div');
    code.className = 'plant-code';
    code.textContent = plant.plant_code || 'ไม่มีรหัส';

    const name = document.createElement('h4');
    name.className = 'plant-name';
    name.textContent = '🌿 ' + (plant.thai_name || 'ไม่ระบุชื่อ');

    const scientific = document.createElement('p');
    scientific.textContent =
      'ชื่อวิทยาศาสตร์: ' + (plant.scientific_name || '-');

    const location = document.createElement('p');
    location.textContent =
      '📍 สถานที่ปลูก: ' + (plant.location || '-');

    li.dataset.code = plant.plant_code;

    const images = plant.images || [];

    if (images.length) {
      const cover = document.createElement('button');
      cover.type = 'button';
      cover.className = 'card-cover';
      cover.setAttribute('aria-label', 'ดูรูป ' + (plant.thai_name || ''));
      cover.addEventListener('click', () => openLightbox(plant, 0));

      const img = document.createElement('img');
      img.src = imageUrl(images[0]);
      img.alt = plant.thai_name || '';
      img.loading = 'lazy';
      cover.appendChild(img);

      if (images.length > 1) {
        const badge = document.createElement('span');
        badge.className = 'photo-count';
        badge.textContent = '📷 ' + images.length;
        cover.appendChild(badge);
      }

      li.appendChild(cover);
    }

    li.append(code, name, scientific, location);

    list.appendChild(li);

  });

}

// 5. โหลดข้อมูลจากฐานข้อมูล

async function loadPlants() {

  count.textContent = 'กำลังโหลด...';

  const { data, error } = await db.select();

  if (error) {
    count.textContent = 'เกิดข้อผิดพลาด';

    list.replaceChildren();

    const li = document.createElement('li');
    li.className = 'message';
    li.textContent = 'ไม่สามารถโหลดข้อมูลได้: ' + error.message;

    list.appendChild(li);

    console.error(error);
    return false;
  }

  plants = data || [];

  count.textContent =
    plants.length.toLocaleString('th-TH') + ' รายการ';

  renderPlants();

  return true;
}

// 7. ค้นหาข้อมูล (กรองเฉพาะการ์ด แผนที่แสดงทุกต้นเสมอ)

search.addEventListener('input', renderPlants);

// 8. แผนที่พรรณไม้ (สร้างเมื่อมีต้นที่ปักหมุดแล้วเท่านั้น หน้าจะได้ไม่ช้าโดยไม่จำเป็น)

const mapSection = document.getElementById('mapSection');

let plantMap = null;
let plantMarkers = null;

function renderPlantMap() {

  const pinned = plants.filter(hasPin);

  if (!pinned.length || !mapReady()) {
    mapSection.hidden = true;
    return;
  }

  mapSection.hidden = false; // แสดงก่อนสร้าง ไม่งั้นแผนที่วัดขนาดได้ 0

  if (!plantMap) {
    plantMap = createMap(document.getElementById('plantMap'));
    plantMarkers = L.layerGroup().addTo(plantMap);
  }

  plantMap.invalidateSize();
  plantMarkers.clearLayers();

  pinned.forEach(plant => {
    L.marker([plant.lat, plant.lng], { icon: treeIcon(), title: plant.thai_name || plant.plant_code })
      .bindPopup(() => mapPopup(plant))
      .addTo(plantMarkers);
  });

  plantMap.fitBounds(pinned.map(p => [p.lat, p.lng]), { padding: [30, 30], maxZoom: PIN_ZOOM });
}

// เนื้อหา popup ของหมุด สร้างด้วย DOM (ข้อมูลจากฐานข้อมูลเป็นข้อความเสมอ)
function mapPopup(plant) {

  const box = document.createElement('div');
  box.className = 'map-popup';

  const images = plant.images || [];

  if (images.length) {
    const img = document.createElement('img');
    img.className = 'map-popup-thumb';
    img.src = imageUrl(images[0]);
    img.alt = plant.thai_name || '';
    box.appendChild(img);
  }

  const name = document.createElement('strong');
  name.textContent = plant.thai_name || 'ไม่ระบุชื่อ';

  const code = document.createElement('span');
  code.className = 'map-popup-code';
  code.textContent = plant.plant_code;

  box.append(name, code);

  if (plant.location) {
    const location = document.createElement('span');
    location.textContent = '📍 ' + plant.location;
    box.appendChild(location);
  }

  if (images.length) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'map-popup-photo';
    button.textContent = '📷 ดูรูป (' + images.length + ')';
    button.addEventListener('click', () => openLightbox(plant, 0));
    box.appendChild(button);
  }

  return box;
}
