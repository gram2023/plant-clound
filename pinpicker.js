// ปักหมุดตำแหน่งพรรณไม้ในฟอร์มหลังบ้าน: แตะบนแผนที่ / ลากหมุด / ใช้ GPS / ลบหมุด
// ค่าหมุดเก็บในตัวแปร pin เอง (ไม่อ่านจาก Leaflet) จึงบันทึกพิกัดเดิมได้แม้โหลดแผนที่ไม่ได้

const pinField = document.getElementById('pinField');
const pinMapBox = document.getElementById('pinMap');
const pinLocate = document.getElementById('pinLocate');
const pinClear = document.getElementById('pinClear');
const pinStatus = document.getElementById('pinStatus');
const pinMessage = document.getElementById('pinMessage');

let pin = { lat: null, lng: null };
let pinMap = null;     // แผนที่ Leaflet (สร้างครั้งแรกตอนเปิดฟอร์ม เพราะตอน popup ปิดอยู่แผนที่ไม่มีขนาด)
let pinMarker = null;
let locateRound = 0;   // เพิ่มทุกครั้งที่ล้างฟอร์ม ผล GPS ที่มาช้าจากฟอร์มก่อนจะถูกทิ้ง

function currentPin() {
  return { lat: pin.lat, lng: pin.lng };
}

function setPin(lat, lng) {
  pin = { lat, lng };
  pinStatus.textContent = lat === null
    ? 'ยังไม่ได้ปักหมุด — แตะบนแผนที่เพื่อปัก'
    : '📍 ' + lat.toFixed(6) + ', ' + lng.toFixed(6);
  drawPin();
}

function drawPin() {
  if (!pinMap) return;
  if (pin.lat === null) {
    if (pinMarker) pinMarker.remove();
    pinMarker = null;
    return;
  }
  if (!pinMarker) {
    pinMarker = L.marker([pin.lat, pin.lng], { icon: treeIcon(), draggable: true, title: 'ลากเพื่อย้ายหมุด' }).addTo(pinMap);
    pinMarker.on('dragend', () => {
      const p = pinMarker.getLatLng().wrap();
      setPin(p.lat, p.lng);
      pinMessage.textContent = '';
    });
  } else {
    pinMarker.setLatLng([pin.lat, pin.lng]);
  }
}

function showPin(plant) {
  if (hasPin(plant)) setPin(plant.lat, plant.lng);
  else setPin(null, null);
}

function resetPin() {
  locateRound++;
  pinLocate.disabled = false;
  pinMessage.textContent = '';
  setPin(null, null);
}

// เรียกหลัง showModal(): ตอนนี้ popup มีขนาดจริงแล้ว
function refreshPinMap() {
  if (!mapReady()) {
    pinMapBox.hidden = true;
    pinLocate.hidden = true;
    pinMessage.textContent = 'โหลดแผนที่ไม่ได้ ตำแหน่งเดิมจะยังอยู่';
    return;
  }
  if (!pinMap) {
    pinMap = createMap(pinMapBox);
    pinMap.on('click', event => {
      // wrap(): เลื่อนแผนที่ข้ามรอบโลกแล้ว lng เกิน 180 ได้ ฐานข้อมูลรับแค่ −180..180
      const p = event.latlng.wrap();
      setPin(p.lat, p.lng);
      pinMessage.textContent = '';
    });
  }
  pinMap.invalidateSize();
  drawPin();

  const pinned = plants.filter(hasPin);
  if (pin.lat !== null) {
    pinMap.setView([pin.lat, pin.lng], PIN_ZOOM);
  } else if (pinned.length) {
    pinMap.fitBounds(pinned.map(p => [p.lat, p.lng]), { padding: [30, 30], maxZoom: PIN_ZOOM });
  } else {
    pinMap.setView(THAILAND_VIEW.center, THAILAND_VIEW.zoom);
  }
}

// ล็อกระหว่างบันทึก: พิกัดที่บันทึกคือค่าตอนกดบันทึก
function setPinLocked(locked) {
  pinField.inert = locked;
}

pinClear.addEventListener('click', () => {
  setPin(null, null);
  pinMessage.textContent = '';
});

pinLocate.addEventListener('click', () => {
  // GPS ใช้ได้เฉพาะเว็บ https (หรือเปิดในเครื่อง)
  if (!window.isSecureContext || !navigator.geolocation) {
    pinMessage.textContent = 'ใช้ GPS ได้เฉพาะเว็บที่เป็น https — แตะบนแผนที่แทน';
    return;
  }
  const round = locateRound;
  pinLocate.disabled = true;
  pinMessage.textContent = 'กำลังหาตำแหน่ง...';

  navigator.geolocation.getCurrentPosition(position => {
    if (round !== locateRound) return;
    pinLocate.disabled = false;
    const { latitude, longitude, accuracy } = position.coords;
    setPin(latitude, longitude);
    if (pinMap) pinMap.setView([latitude, longitude], PIN_ZOOM);
    pinMessage.textContent = 'แม่นยำประมาณ ±' + Math.round(accuracy) + ' เมตร';
  }, error => {
    if (round !== locateRound) return;
    pinLocate.disabled = false;
    pinMessage.textContent = error.code === 1
      ? 'เบราว์เซอร์ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง — เปิดสิทธิ์ตำแหน่งแล้วลองใหม่ หรือแตะบนแผนที่แทน'
      : 'หาตำแหน่งไม่ได้ — ลองใหม่ในที่โล่ง หรือแตะบนแผนที่แทน';
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
});
