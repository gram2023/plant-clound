// โค้ดที่ใช้ร่วมกันทุกหน้า: เชื่อมต่อ Supabase, ลิงก์รูป, ดูรูปขนาดใหญ่ (lightbox)
// โหลดเป็น <script> ธรรมดา (ไม่ใช่ module) ตัวแปรด้านล่างจึงใช้ข้ามไฟล์ได้

// 1. เชื่อมต่อ Supabase
//    ใส่ค่าจาก Supabase Dashboard > Project Settings > API
//    ใช้ "anon public" key เท่านั้น (ห้ามใช้ service_role key ในหน้าเว็บ)

const SUPABASE_URL = 'https://jktzdyooyskdcirleinn.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_MS7PzSQHzVXGmor2A4PVvA_0aXFjrqU';
const TABLE_NAME = 'plants';

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const db = {
  async select() {
    return await supabaseClient
      .from(TABLE_NAME)
      .select('plant_code, thai_name, scientific_name, location, images, created_at, lat, lng')
      .order('plant_code', { ascending: true });
  },
  async insert(plant) {
    return await supabaseClient
      .from(TABLE_NAME)
      .insert(plant);
  },
  async update(plantCode, changes) {
    // .select() คืนแถวที่ถูกแก้ ใช้เช็กว่าแก้ได้จริง (ถ้าไม่มี policy จะได้ 0 แถว)
    return await supabaseClient
      .from(TABLE_NAME)
      .update(changes)
      .eq('plant_code', plantCode)
      .select('plant_code');
  },
  async remove(plantCode) {
    // .select() คืนแถวที่ถูกลบ ใช้เช็กว่าลบได้จริง
    // (ถ้าไม่มี policy ให้ลบ Supabase จะไม่แจ้ง error แต่ลบได้ 0 แถว)
    return await supabaseClient
      .from(TABLE_NAME)
      .delete()
      .eq('plant_code', plantCode)
      .select('plant_code');
  }
};

// 1.1 รูปพรรณไม้ (Supabase Storage)

const IMAGE_BUCKET = 'plant-images';
const MAX_IMAGES = 5;

function imageUrl(path) {
  return supabaseClient.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

// 7.1 ดูรูปขนาดใหญ่ (lightbox)

const lightbox = document.getElementById('lightbox');
const lightboxImage = document.getElementById('lightboxImage');
const lightboxCaption = document.getElementById('lightboxCaption');
const lightboxPrev = document.getElementById('lightboxPrev');
const lightboxNext = document.getElementById('lightboxNext');
const lightboxClose = document.getElementById('lightboxClose');

let lightboxImages = [];
let lightboxIndex = 0;
let lightboxTitle = '';

function openLightbox(plant, index) {
  lightboxImages = plant.images || [];
  if (!lightboxImages.length) return;

  lightboxTitle = (plant.thai_name || '') + ' · ' + plant.plant_code;
  lightboxIndex = index;
  lightbox.hidden = false;
  showLightboxImage();
  lightboxClose.focus();
}

function showLightboxImage() {
  const total = lightboxImages.length;
  lightboxImage.src = imageUrl(lightboxImages[lightboxIndex]);
  lightboxImage.alt = lightboxTitle;
  lightboxCaption.textContent =
    lightboxTitle + (total > 1 ? '  (' + (lightboxIndex + 1) + '/' + total + ')' : '');
  lightboxPrev.hidden = total < 2;
  lightboxNext.hidden = total < 2;
}

function stepLightbox(step) {
  const total = lightboxImages.length;
  lightboxIndex = (lightboxIndex + step + total) % total;
  showLightboxImage();
}

function closeLightbox() {
  lightbox.hidden = true;
  lightboxImage.removeAttribute('src');
}

lightboxPrev.addEventListener('click', () => stepLightbox(-1));
lightboxNext.addEventListener('click', () => stepLightbox(1));
lightboxClose.addEventListener('click', closeLightbox);

lightbox.addEventListener('click', event => {
  if (event.target === lightbox) closeLightbox();
});

document.addEventListener('keydown', event => {
  if (lightbox.hidden) return;
  if (event.key === 'Escape') closeLightbox();
  if (event.key === 'ArrowLeft' && lightboxImages.length > 1) stepLightbox(-1);
  if (event.key === 'ArrowRight' && lightboxImages.length > 1) stepLightbox(1);
});
