// แผนที่ที่ใช้ร่วมทั้งหน้าบ้านและหลังบ้าน (Leaflet + ภาพแผนที่ OpenStreetMap)
// ถ้าโหลด Leaflet ไม่ได้ (CDN ล่ม/เน็ตช้า) ให้เช็ก mapReady() ก่อนเรียกฟังก์ชันที่สร้างแผนที่

const THAILAND_VIEW = { center: [13.0, 101.0], zoom: 5 };
const PIN_ZOOM = 18;

function mapReady() {
  return typeof L !== 'undefined';
}

function hasPin(plant) {
  return Number.isFinite(plant.lat) && Number.isFinite(plant.lng);
}

// ล้อเมาส์ไม่ซูม (กันจอเลื่อนแล้วไปติดแผนที่) ใช้ปุ่ม +/− หรือสองนิ้วแทน
function createMap(element, options = {}) {
  const map = L.map(element, { scrollWheelZoom: false, ...options });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
  }).addTo(map);
  return map;
}

// หมุดรูป 🌳 (ไม่ต้องโหลดไฟล์รูปหมุดของ Leaflet)
function treeIcon() {
  return L.divIcon({ className: 'tree-pin', html: '🌳', iconSize: [32, 32], iconAnchor: [16, 28], popupAnchor: [0, -26] });
}
