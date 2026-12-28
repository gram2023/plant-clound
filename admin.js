// หน้าหลังบ้าน: ล็อกอินแอดมิน + ฟอร์มเพิ่ม/แก้ใน popup + ลบพรรณไม้และรูป (ใช้คู่กับ common.js และ dashboard.js)

// 1.1 รูปพรรณไม้ (Supabase Storage)

const MAX_IMAGE_SIDE = 1280; // ย่อด้านยาวสุดเหลือไม่เกินกี่พิกเซล

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// ย่อรูปและแปลงเป็น JPEG ก่อนอัปโหลด ช่วยประหยัดพื้นที่และโหลดเร็วขึ้น
async function resizeImage(file) {
  const url = URL.createObjectURL(file);
  try {
    let img;
    try {
      img = await loadImageElement(url);
    } catch (e) {
      throw new Error('เปิดไฟล์รูป "' + file.name + '" ไม่ได้ (ลองใช้ไฟล์ JPG หรือ PNG)');
    }

    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white'; // พื้นขาวสำหรับรูป PNG โปร่งใส
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('แปลงรูปไม่สำเร็จ')),
        'image/jpeg',
        0.85
      )
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

// อัปโหลดหลายรูป ถ้ารูปไหนพลาด จะลบรูปที่อัปไปแล้วในรอบนี้ทิ้ง แล้วแจ้ง error
async function uploadImages(files) {
  const paths = [];
  for (const file of files) {
    const blob = await resizeImage(file).catch(async e => {
      await removeImages(paths);
      throw e;
    });

    const path = 'plants/' + Date.now() + '-' +
      Math.random().toString(36).slice(2, 10) + '.jpg';

    const { error } = await supabaseClient.storage
      .from(IMAGE_BUCKET)
      .upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });

    if (error) {
      await removeImages(paths);
      throw new Error('อัปโหลดรูปไม่สำเร็จ: ' + error.message);
    }
    paths.push(path);
  }
  return paths;
}

async function removeImages(paths) {
  if (!paths || paths.length === 0) return;
  try {
    const { error } = await supabaseClient.storage.from(IMAGE_BUCKET).remove(paths);
    if (error) console.warn('ลบรูปไม่สำเร็จ', error);
  } catch (e) {
    console.warn('ลบรูปไม่สำเร็จ', e);
  }
}

// 2. ประกาศตัวแปร

const plantForm = document.getElementById('plantForm');
const saveButton = document.getElementById('saveButton');
const formMessage = document.getElementById('formMessage');
const plantDialog = document.getElementById('plantDialog');
const formTitle = document.getElementById('formTitle');
const cancelEditButton = document.getElementById('cancelEditButton');
const codeInput = document.getElementById('code');

let editingCode = null; // รหัสพรรณไม้ที่กำลังแก้ไข (null = โหมดเพิ่มใหม่)

// 2.0 รูปในฟอร์ม
//     รูปเดิม = { path }   รูปใหม่ที่ยังไม่อัปโหลด = { file, preview }

const imageGrid = document.getElementById('imageGrid');
const addImageTile = document.getElementById('addImageTile');
const imageInput = document.getElementById('imageInput');
const imageCounter = document.getElementById('imageCounter');

let formImages = [];
let removedImages = []; // path ของรูปเดิมที่ถูกเอาออกระหว่างแก้ไข

function renderFormImages() {

  const thumbs = formImages.map((item, index) => {
    const box = document.createElement('div');
    box.className = 'thumb' + (item.file ? ' is-new' : '');

    const img = document.createElement('img');
    img.src = item.file ? item.preview : imageUrl(item.path);
    img.alt = 'รูปที่ ' + (index + 1);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-image';
    remove.textContent = '✕';
    remove.setAttribute('aria-label', 'เอารูปที่ ' + (index + 1) + ' ออก');
    remove.addEventListener('click', () => {
      const [removed] = formImages.splice(index, 1);
      if (removed.preview) URL.revokeObjectURL(removed.preview);
      if (removed.path) removedImages.push(removed.path);
      renderFormImages();
    });

    box.append(img, remove);
    return box;
  });

  imageGrid.replaceChildren(...thumbs, addImageTile);
  addImageTile.hidden = formImages.length >= MAX_IMAGES;
  imageCounter.textContent = formImages.length + '/' + MAX_IMAGES;
}

function clearFormImages() {
  formImages.forEach(item => item.preview && URL.revokeObjectURL(item.preview));
  formImages = [];
  removedImages = [];
  renderFormImages();
}

imageInput.addEventListener('change', () => {

  const picked = [...imageInput.files].filter(f => f.type.startsWith('image/'));
  imageInput.value = '';

  const space = MAX_IMAGES - formImages.length;

  if (picked.length > space) {
    alert('ใส่รูปได้ไม่เกิน ' + MAX_IMAGES + ' รูป\nเพิ่มได้อีก ' + space + ' รูป ระบบจะเลือกรูปแรกๆ ให้');
  }

  picked.slice(0, space).forEach(file => {
    formImages.push({ file, preview: URL.createObjectURL(file) });
  });

  renderFormImages();
});

// 2.1 ระบบล็อกอินแอดมิน (Supabase Auth: อีเมล + รหัสผ่าน)
//     บัญชีสร้างใน Supabase Dashboard เท่านั้น (ปิดการสมัครเอง)
//     สิทธิ์เพิ่ม/แก้/ลบ จริง ๆ คุมด้วยกฎ RLS ในฐานข้อมูล การซ่อนหน้านี้เป็นแค่หน้าตา

const loginSection = document.getElementById('loginSection');
const adminSection = document.getElementById('adminSection');
const loginForm = document.getElementById('loginForm');
const loginEmail = document.getElementById('loginEmail');
const loginPassword = document.getElementById('loginPassword');
const loginSubmit = document.getElementById('loginSubmit');
const loginMessage = document.getElementById('loginMessage');
const userEmail = document.getElementById('userEmail');
const logoutButton = document.getElementById('logoutButton');

let signedIn = false;

function loginErrorText(error) {
  // status 0 = ต่อเซิร์ฟเวอร์ไม่ได้ (supabase-js ส่งกลับเป็น error ไม่ได้ throw)
  if (error.status === 0) {
    return 'เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
  }
  if (error.code === 'invalid_credentials' || error.message === 'Invalid login credentials') {
    return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  }
  if (error.code === 'email_not_confirmed') {
    return 'บัญชีนี้ยังไม่ได้ยืนยันอีเมล (ตอนสร้างผู้ใช้ใน Supabase ให้ติ๊ก Auto Confirm User)';
  }
  if (error.status === 429) {
    return 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่';
  }
  return 'เข้าสู่ระบบไม่สำเร็จ: ' + error.message;
}

async function startAdmin() {
  showView('overview');
  await migrateLocalData();
  await loadDashboard();
}

function showAuthState(session) {
  const loggedIn = !!session;

  loginSection.hidden = loggedIn;
  adminSection.hidden = !loggedIn;
  logoutButton.hidden = !loggedIn;
  userEmail.textContent = loggedIn ? '👤 ' + session.user.email : '';

  // โหลดรายการเฉพาะตอนเพิ่งล็อกอิน (ตอนต่ออายุ token จะไม่โหลดซ้ำ)
  // ห้าม await เรียก supabase ใน callback ของ onAuthStateChange (ค้างได้) จึงเลื่อนไปทำทีหลัง
  if (loggedIn && !signedIn) {
    loginMessage.textContent = '';
    setTimeout(startAdmin, 0);
  }

  // เพิ่งออกจากระบบ: ปิด popup ล้างฟอร์ม รูปที่เลือกค้างไว้ และข้อมูลบนจอ
  if (!loggedIn && signedIn) {
    cancelEdit();
    clearDashboard();
    showMessage('');
  }

  signedIn = loggedIn;
}

supabaseClient.auth.onAuthStateChange((event, session) => showAuthState(session));

loginForm.addEventListener('submit', async event => {
  event.preventDefault();

  loginSubmit.disabled = true;
  loginSubmit.textContent = 'กำลังเข้าสู่ระบบ...';
  loginMessage.textContent = '';

  try {
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: loginEmail.value.trim(),
      password: loginPassword.value
    });

    if (error) {
      loginMessage.textContent = loginErrorText(error);
      return;
    }

    loginPassword.value = '';
  } catch (e) {
    console.error(e);
    loginMessage.textContent = 'เกิดข้อผิดพลาดในการเชื่อมต่อ';
  } finally {
    loginSubmit.disabled = false;
    loginSubmit.textContent = 'เข้าสู่ระบบ';
  }
});

logoutButton.addEventListener('click', async () => {
  if (!confirm('ต้องการออกจากระบบใช่หรือไม่?')) return;

  logoutButton.disabled = true;

  try {
    // scope 'local' = ออกเฉพาะเครื่องนี้ (ค่าเริ่มต้นของ supabase-js จะออกทุกเครื่องที่ใช้บัญชีนี้)
    const { error } = await supabaseClient.auth.signOut({ scope: 'local' });

    // เน็ตหลุด: supabase-js จะไม่ลบการล็อกอิน จึงลบเองในเครื่องนี้
    // ไม่ปล่อยให้ค้างบนคอมที่ใช้ร่วมกัน (supabase-js อ่าน session จาก localStorage ทุกครั้ง)
    if (error && error.status === 0) {
      localStorage.removeItem(supabaseClient.auth.storageKey);
      showAuthState(null);
      return;
    }

    if (error) alert('ออกจากระบบไม่สำเร็จ: ' + error.message);
  } catch (e) {
    console.error(e);
    alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
  } finally {
    logoutButton.disabled = false;
  }
});

// 3. แสดงข้อความแจ้งเตือน

function showMessage(message, type = '') {
  formMessage.textContent = message;
  formMessage.className = type;
}

// 5.1 ฟอร์มใน popup: เพิ่มใหม่ / แก้ไข

function openAddForm() {
  resetForm();
  showMessage('');
  plantDialog.showModal();
  refreshPinMap();
}

function startEdit(plant) {

  editingCode = plant.plant_code;

  codeInput.value = plant.plant_code || '';
  codeInput.readOnly = true; // รหัสเป็นคีย์หลัก แก้ไม่ได้
  document.getElementById('thaiName').value = plant.thai_name || '';
  document.getElementById('scientificName').value = plant.scientific_name || '';
  document.getElementById('location').value = plant.location || '';

  clearFormImages();
  formImages = (plant.images || []).map(path => ({ path }));
  renderFormImages();
  showPin(plant);

  formTitle.textContent = '✏️ แก้ไขพรรณไม้ ' + plant.plant_code;
  saveButton.textContent = 'บันทึกการแก้ไข';
  showMessage('');

  plantDialog.showModal();
  refreshPinMap();
  document.getElementById('thaiName').focus();
}

// ล้างฟอร์มกลับเป็นโหมดเพิ่มใหม่ (ไม่ปิด popup)
function resetForm() {

  editingCode = null;

  plantForm.reset();
  clearFormImages();
  resetPin();
  codeInput.readOnly = false;

  formTitle.textContent = '➕ เพิ่มข้อมูลพรรณไม้';
  saveButton.textContent = 'บันทึกข้อมูล';
}

// ปิด popup (ฟอร์มถูกล้างตอน popup ปิด ดูตัวฟัง close ด้านล่าง)
function cancelEdit() {
  if (plantDialog.open) plantDialog.close();
  else resetForm();
}

cancelEditButton.addEventListener('click', () => {
  cancelEdit();
  showMessage('');
});

// กด Esc ระหว่างบันทึก: ห้ามปิด ไม่งั้นฟอร์มถูกล้างกลางทาง
plantDialog.addEventListener('cancel', event => {
  if (saveButton.disabled) event.preventDefault();
});

plantDialog.addEventListener('close', () => {
  // event close มาทีหลัง ถ้า popup ถูกเปิดใหม่ไปแล้วก็ไม่ต้องล้าง
  if (plantDialog.open) return;
  // เบราว์เซอร์บางครั้งไม่ยอมให้กัน Esc (กดซ้ำเร็ว ๆ) จึงเปิดกลับเองถ้ายังบันทึกอยู่
  if (saveButton.disabled && signedIn) {
    plantDialog.showModal();
    return;
  }
  resetForm();
});

// 6. บันทึกข้อมูลเมื่อกดปุ่ม (เพิ่มใหม่ หรือ บันทึกการแก้ไข)

plantForm.addEventListener('submit', async function(event) {

  event.preventDefault();

  const plant = {
    plant_code: document.getElementById('code').value.trim(),
    thai_name: document.getElementById('thaiName').value.trim(),
    scientific_name:
      document.getElementById('scientificName').value.trim() || null,
    location:
      document.getElementById('location').value.trim() || null,
    ...currentPin() // พิกัดตอนกดบันทึก (ล็อกหมุดไว้จนบันทึกเสร็จ)
  };

  if (!plant.plant_code || !plant.thai_name) {
    showMessage('กรุณากรอกข้อมูลให้ครบ', 'error');
    return;
  }

  const isEditing = editingCode !== null;
  const newFiles = formImages.filter(item => item.file).map(item => item.file);

  let uploaded = [];  // path ของรูปที่อัปโหลดในรอบนี้
  let saved = false;  // บันทึกลงตารางสำเร็จหรือยัง (ถ้าไม่สำเร็จจะลบรูปที่อัปไปทิ้ง)

  saveButton.disabled = true;
  cancelEditButton.disabled = true;
  // ล็อกกล่องรูประหว่างบันทึก: รายการรูปที่จะบันทึกสร้างหลังอัปโหลดเสร็จ ถ้ากด ✕/เพิ่มรูปตอนนี้จะบันทึกผิดชุด
  imageGrid.inert = true;
  setPinLocked(true);
  saveButton.textContent = newFiles.length
    ? 'กำลังอัปโหลดรูป...'
    : 'กำลังบันทึก...';

  showMessage('');

  try {

    if (newFiles.length) {
      uploaded = await uploadImages(newFiles);
      saveButton.textContent = 'กำลังบันทึก...';
    }

    // เรียงรูปตามลำดับในฟอร์ม (รูปเดิมใช้ path เดิม รูปใหม่ใช้ path ที่เพิ่งอัป)
    let next = 0;
    plant.images = formImages.map(item => item.path || uploaded[next++]);

    if (isEditing) {

      const { data, error } = await db.update(editingCode, {
        thai_name: plant.thai_name,
        scientific_name: plant.scientific_name,
        location: plant.location,
        lat: plant.lat,
        lng: plant.lng,
        images: plant.images
      });

      if (error) {
        showMessage('แก้ไขไม่สำเร็จ: ' + error.message, 'error');
        return;
      }

      if (!data || data.length === 0) {
        showMessage(
          'แก้ไขไม่สำเร็จ: ไม่มีสิทธิ์แก้ไขข้อมูล (ตรวจสอบ policy ใน Supabase)',
          'error'
        );
        return;
      }

      saved = true;

      // ลบไฟล์รูปที่เอาออกระหว่างแก้ไข (ทำเบื้องหลัง)
      removeImages(removedImages.slice());

      const updatedCode = editingCode;
      saveButton.disabled = false; // ปลดก่อนปิด popup ไม่งั้นตัวฟัง close จะเปิดกลับ
      cancelEdit();
      await loadDashboard();
      flashRow(updatedCode);
      notify('แก้ไขข้อมูลสำเร็จแล้ว!');
      return;
    }

    const { error } = await db.insert(plant);

    if (error) {

      if (error.code === '23505') {
        showMessage('รหัสพรรณไม้นี้มีอยู่แล้ว', 'error');
      } else {
        showMessage(
          'บันทึกไม่สำเร็จ: ' + error.message,
          'error'
        );
      }

      return;
    }

    saved = true;

    plantSearch.value = ''; // ให้เห็นแถวที่เพิ่งเพิ่ม
    saveButton.disabled = false;
    cancelEdit();
    await loadDashboard();
    flashRow(plant.plant_code);
    notify('บันทึกข้อมูลสำเร็จแล้ว!');

  } catch (error) {

    console.error(error);

    showMessage(
      error && error.message ? error.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ',
      'error'
    );

  } finally {

    // บันทึกไม่สำเร็จ → ลบรูปที่เพิ่งอัปโหลดทิ้ง ไม่ให้ค้างใน Storage
    if (!saved && uploaded.length) {
      removeImages(uploaded);
    }

    saveButton.disabled = false;
    cancelEditButton.disabled = false;
    imageGrid.inert = false;
    setPinLocked(false);
    saveButton.textContent =
      editingCode !== null ? 'บันทึกการแก้ไข' : 'บันทึกข้อมูล';

  }

});

// 6.1 ลบพรรณไม้

async function deletePlant(plant, button) {

  const label = plant.plant_code + ' ' + (plant.thai_name || '');

  if (!confirm('ต้องการลบพรรณไม้ "' + label + '" ใช่หรือไม่?\nลบแล้วกู้คืนไม่ได้')) {
    return;
  }

  button.disabled = true;
  button.textContent = 'กำลังลบ...';

  try {

    const { data, error } = await db.remove(plant.plant_code);

    if (error) {
      alert('ลบไม่สำเร็จ: ' + error.message);
      return;
    }

    if (!data || data.length === 0) {
      alert('ลบไม่สำเร็จ: ไม่มีสิทธิ์ลบข้อมูล (ตรวจสอบ policy ใน Supabase)');
      return;
    }

    // ลบไฟล์รูปของต้นนี้ใน Storage ด้วย (ทำเบื้องหลัง)
    removeImages(plant.images || []);

    await loadDashboard();
    notify('ลบ ' + label + ' แล้ว');

  } catch (error) {

    console.error(error);
    alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');

  } finally {

    if (button.isConnected) {
      button.disabled = false;
      button.textContent = '🗑️ ลบ';
    }

  }
}

// 8. ย้ายข้อมูลเก่าจาก localStorage ขึ้น Supabase (ทำครั้งเดียว)

const OLD_STORAGE_KEY = 'plantCloud.plants';

async function migrateLocalData() {
  let oldRows = [];
  try {
    oldRows = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY)) || [];
  } catch (e) {
    return;
  }
  if (!Array.isArray(oldRows) || oldRows.length === 0) return;

  const rows = oldRows
    .filter(p => p && p.plant_code && p.thai_name)
    .map(p => ({
      plant_code: String(p.plant_code).trim(),
      thai_name: String(p.thai_name).trim(),
      scientific_name: p.scientific_name || null,
      location: p.location || null
    }));

  if (rows.length === 0) return;

  // ignoreDuplicates: รหัสที่มีใน Supabase แล้วจะถูกข้าม ไม่เขียนทับ
  const { error } = await supabaseClient
    .from(TABLE_NAME)
    .upsert(rows, { onConflict: 'plant_code', ignoreDuplicates: true });

  if (error) {
    console.error('ย้ายข้อมูลเก่าไม่สำเร็จ', error);
    return;
  }

  try { localStorage.removeItem(OLD_STORAGE_KEY); } catch (e) {}
  console.log('ย้ายข้อมูลเก่าขึ้น Supabase แล้ว ' + rows.length + ' รายการ');
}

// 9. เริ่มต้นระบบ (รายการพรรณไม้โหลดหลังล็อกอิน ดู showAuthState)

renderFormImages();

