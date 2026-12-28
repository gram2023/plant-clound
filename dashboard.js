// แดชบอร์ดหลังบ้าน: เมนู, ภาพรวม, ตารางพรรณไม้, ข้อความแจ้ง (ใช้คู่กับ common.js และ admin.js)

const plantRows = document.getElementById('plantRows');
const plantTotal = document.getElementById('plantTotal');
const plantSearch = document.getElementById('plantSearch');
const dashMessage = document.getElementById('dashMessage');
const viewButtons = document.querySelectorAll('[data-view]');
const attentionList = document.getElementById('attentionList');
const recentList = document.getElementById('recentList');
const statIds = ['statTotal', 'statPhotos', 'statNoPhoto', 'statLocations'];
const views = {
  overview: document.getElementById('overviewView'),
  plants: document.getElementById('plantsView')
};

let plants = []; // ข้อมูลพรรณไม้ของหน้าหลังบ้าน
let loadRound = 0; // เพิ่มทุกครั้งที่ล้างจอ ผลโหลดที่ค้างจากรอบก่อนจะถูกทิ้ง

// 1. โหลดข้อมูล

async function loadDashboard() {

  const round = loadRound;

  if (!plants.length) plantRows.replaceChildren(messageRow('กำลังโหลด...'));

  const { data, error } = await db.select();

  // ออกจากระบบไปแล้วระหว่างรอ: ไม่เติมข้อมูลกลับลงจอ
  if (round !== loadRound) return false;

  if (error) {
    const text = 'ไม่สามารถโหลดข้อมูลได้: ' + error.message;
    plantRows.replaceChildren(messageRow(text));
    notify(text, true); // หน้าแรกคือภาพรวม จึงแจ้งด้านบนด้วย ไม่ใช่แค่ในตาราง
    console.error(error);
    return false;
  }

  plants = data || [];
  renderDashboard();
  return true;
}

function renderDashboard() {
  renderOverview();
  renderPlantsTable();
}

// 2. ตารางพรรณไม้ (จอใหญ่ = ตาราง, มือถือ = รายการแบบย่อ ดู admin.css)

function messageRow(text) {
  const tr = document.createElement('tr');
  tr.className = 'message-row';
  const td = document.createElement('td');
  td.className = 'message';
  td.colSpan = 7;
  td.textContent = text;
  tr.appendChild(td);
  return tr;
}

function cell(className, ...children) {
  const td = document.createElement('td');
  td.className = className;
  td.append(...children);
  return td;
}

function actionButton(className, text, label, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}

function plantRow(plant) {

  const images = plant.images || [];
  const tr = document.createElement('tr');
  tr.dataset.code = plant.plant_code;

  let thumb;
  if (images.length) {
    thumb = document.createElement('button');
    thumb.type = 'button';
    thumb.className = 'thumb-button';
    thumb.setAttribute('aria-label', 'ดูรูป ' + (plant.thai_name || ''));
    thumb.addEventListener('click', () => openLightbox(plant, 0));

    const img = document.createElement('img');
    img.src = imageUrl(images[0]);
    img.alt = '';
    img.loading = 'lazy';
    thumb.appendChild(img);
  } else {
    thumb = document.createElement('span');
    thumb.className = 'thumb-empty';
    thumb.textContent = '🌱';
    thumb.title = 'ยังไม่มีรูป';
  }

  const editButton = actionButton('edit-button', '✏️ แก้ไข',
    'แก้ไข ' + plant.plant_code, () => startEdit(plant));
  const deleteButton = actionButton('delete-button', '🗑️ ลบ',
    'ลบ ' + plant.plant_code, () => deletePlant(plant, deleteButton));

  tr.append(
    cell('cell-thumb', thumb),
    cell('cell-code', plant.plant_code || ''),
    cell('cell-name', plant.thai_name || 'ไม่ระบุชื่อ'),
    cell('cell-location', '📍 ' + (plant.location || '-')),
    cell('cell-photos', '📷 ' + images.length),
    hasPin(plant) ? cell('cell-pin pinned', '🗺️ ปักแล้ว') : cell('cell-pin', 'ยังไม่ปัก'),
    cell('cell-actions', editButton, deleteButton)
  );
  return tr;
}

function renderPlantsTable() {

  const keyword = plantSearch.value.trim().toLowerCase();

  const filtered = plants.filter(plant =>
    [plant.plant_code, plant.thai_name, plant.scientific_name, plant.location]
      .some(value => String(value || '').toLowerCase().includes(keyword))
  );

  plantTotal.textContent = '(' + plants.length + ')';

  if (filtered.length === 0) {
    plantRows.replaceChildren(messageRow(
      plants.length ? 'ไม่พบข้อมูลที่ค้นหา' : 'ยังไม่มีข้อมูลพรรณไม้'
    ));
    return;
  }

  plantRows.replaceChildren(...filtered.map(plantRow));
}

// 2.1 ภาพรวม

const hasText = value => String(value || '').trim() !== '';

function summarize(list) {
  return {
    total: list.length,
    photos: list.reduce((sum, plant) => sum + (plant.images || []).length, 0),
    noPhoto: list.filter(plant => !(plant.images || []).length).length,
    locations: new Set(list.filter(plant => hasText(plant.location))
      .map(plant => plant.location.trim())).size
  };
}

function needsAttention(list) {
  return list
    .map(plant => ({
      plant,
      missing: [
        !(plant.images || []).length && 'รูป',
        !hasText(plant.scientific_name) && 'ชื่อวิทยาศาสตร์',
        !hasText(plant.location) && 'สถานที่ปลูก',
        !hasPin(plant) && 'ตำแหน่งบนแผนที่'
      ].filter(Boolean)
    }))
    .filter(item => item.missing.length);
}

// เรียงตามวันที่เพิ่ม ใหม่ → เก่า (ไม่มีวันที่ไว้ท้ายสุด)
function recentPlants(list, n = 5) {
  return [...list]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, n);
}

function overviewItem(plant, note, ...extra) {
  const li = document.createElement('li');

  const main = document.createElement('div');
  main.className = 'item-main';

  const code = document.createElement('span');
  code.className = 'item-code';
  code.textContent = plant.plant_code + ' ';

  const name = document.createElement('strong');
  name.textContent = plant.thai_name || 'ไม่ระบุชื่อ';

  main.append(code, name);

  if (note) {
    const small = document.createElement('small');
    small.className = 'item-note';
    small.textContent = note;
    main.appendChild(small);
  }

  li.append(main, ...extra);
  return li;
}

function messageItem(text) {
  const li = document.createElement('li');
  li.className = 'message';
  li.textContent = text;
  return li;
}

function renderOverview() {

  const summary = summarize(plants);
  [summary.total, summary.photos, summary.noPhoto, summary.locations].forEach((value, i) => {
    document.getElementById(statIds[i]).textContent = value.toLocaleString('th-TH');
  });

  const attention = needsAttention(plants);
  attentionList.replaceChildren(...(attention.length
    ? attention.map(({ plant, missing }) => overviewItem(plant, 'ยังไม่มี: ' + missing.join(', '),
        actionButton('edit-button', '✏️ แก้ไข', 'แก้ไข ' + plant.plant_code, () => startEdit(plant))))
    : [messageItem('ข้อมูลครบทุกต้นแล้ว 🎉')]));

  const recent = recentPlants(plants);
  recentList.replaceChildren(...(recent.length
    ? recent.map(plant => {
        const date = document.createElement('span');
        date.className = 'item-date';
        date.textContent = plant.created_at ? new Date(plant.created_at).toLocaleDateString('th-TH') : '';
        return overviewItem(plant, '', date);
      })
    : [messageItem('ยังไม่มีข้อมูลพรรณไม้')]));
}

// 3. สลับหน้า (ภาพรวม / พรรณไม้)

function showView(name) {
  Object.entries(views).forEach(([key, view]) => { view.hidden = key !== name; });
  viewButtons.forEach(button => {
    if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

// 4. ล้างข้อมูลบนจอ (ตอนออกจากระบบ)

function clearDashboard() {
  loadRound++;
  plants = [];
  plantSearch.value = '';
  plantRows.replaceChildren();
  plantTotal.textContent = '';
  statIds.forEach(id => { document.getElementById(id).textContent = '–'; });
  attentionList.replaceChildren();
  recentList.replaceChildren();
  notify('');
}

// 5. แถวที่เพิ่งบันทึกกะพริบสั้น ๆ + ข้อความแจ้งที่หายเอง

function flashRow(code) {
  const row = [...plantRows.children].find(tr => tr.dataset.code === code);
  if (!row) return;
  row.classList.add('row-flash');
  row.addEventListener('animationend', () => row.classList.remove('row-flash'), { once: true });
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

let notifyTimer = null;

// isError = ข้อความผิดพลาด: สีแดงและค้างไว้จนมีข้อความใหม่
function notify(message, isError = false) {
  dashMessage.textContent = message;
  dashMessage.classList.toggle('error', isError);
  clearTimeout(notifyTimer);
  if (message && !isError) {
    notifyTimer = setTimeout(() => { dashMessage.textContent = ''; }, 4000);
  }
}

// 6. ปุ่มต่าง ๆ (openAddForm อยู่ใน admin.js ที่โหลดทีหลัง จึงเรียกผ่านฟังก์ชันครอบ)

viewButtons.forEach(button =>
  button.addEventListener('click', () => showView(button.dataset.view))
);
plantSearch.addEventListener('input', renderPlantsTable);
document.getElementById('addPlantButton').addEventListener('click', () => openAddForm());
