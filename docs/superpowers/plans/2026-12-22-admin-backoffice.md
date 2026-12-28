# หน้าหลังบ้าน + ล็อกอินแอดมิน Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** หน้าหลักให้คนทั่วไปดูอย่างเดียว ส่วนการเพิ่ม/แก้/ลบ ย้ายไปหน้า admin.html ที่ต้องล็อกอินด้วยบัญชี Supabase Auth และฐานข้อมูลกันคนที่ไม่ได้ล็อกอินด้วย RLS

**Architecture:** แยก CSS และโค้ดแสดงรายการที่ใช้ร่วมกันไป `style.css` + `common.js` แล้วให้ทั้งสองหน้าโหลดใช้ ส่วนโค้ดแก้ไขทั้งหมดอยู่ใน `admin.js` ใช้ `<script>` ธรรมดา (ไม่ใช่ module) เพื่อให้ตัวแปร top-level ใช้ข้ามไฟล์ได้ ความปลอดภัยจริงอยู่ที่กฎ RLS ใน Supabase ไม่ใช่การซ่อนปุ่ม

**Tech Stack:** HTML/CSS/JS ล้วน, supabase-js 2.45.4 (CDN เดิม), Supabase Auth + Postgres RLS + Storage policies

**Spec:** `docs/superpowers/specs/2026-12-22-admin-backoffice-design.md`

## Global Constraints

- ไม่ติดตั้ง package ใหม่ ไม่มี build step ใช้ supabase-js จาก `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js` เหมือนเดิม
- ใช้ classic `<script src>` ตามลำดับ: CDN → `common.js` → สคริปต์ของหน้า ห้ามใช้ `type="module"`
- ย้ายโค้ดแบบคงเดิม (คอมเมนต์ไทย, error handling, ข้อความ) เว้นแต่ task สั่งให้เปลี่ยน
- ข้อความบนหน้าเว็บเป็นภาษาไทย สไตล์เดิม (emoji นำหัวข้อ)
- ห้ามใส่ service_role key ในไฟล์ใด ใช้ publishable key เดิม
- ออกแบบมือถือก่อน
- โฟลเดอร์นี้ไม่ใช่ git repo และผู้ใช้ไม่ได้สั่ง commit: จบแต่ละ task ให้หยุดรอผู้ใช้ตรวจ แทนการ commit
- ลำดับขึ้นเว็บจริง: ขึ้นได้หลังจบ Task 2 (ความปลอดภัยเท่าเดิม) และ**ต้องขึ้นก่อน Task 3 Step 2** เพราะหลังรัน SQL เว็บเวอร์ชันเก่าจะแก้ไขข้อมูลไม่ได้

## วิธีตรวจที่ใช้ร่วมกัน (smoke check)

รันจากโฟลเดอร์โปรเจกต์ (Git Bash) แล้วปิดเซิร์ฟเวอร์ด้วย PID ของตัวเองเมื่อเสร็จ:

```bash
python -m http.server 8765 &   # เปิดเว็บในเครื่อง
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
OUT=$(mktemp -d)
dump() { "$CHROME" --headless=new --disable-gpu --virtual-time-budget=8000 --dump-dom "http://localhost:8765/$1" 2>/dev/null; }
dump index.html > $OUT/index.dom; dump admin.html > $OUT/admin.dom
```

ค่าตั้งต้นก่อนเริ่ม (วัดแล้ว 2026-12-22): `index.html` แสดง `id="count">14 รายการ` และมี `class="plant-card` 14 ใบ (ถ้าข้อมูลเปลี่ยน ให้เทียบกับตัวเลขที่วัดได้ก่อนเริ่ม Task 1)

## Review Focus

1. **ยังเปิดให้สมัครสมาชิกเอง:** ใครก็สมัครผ่าน API ด้วย key สาธารณะ แล้วได้สิทธิ์ `authenticated` เขียนข้อมูลได้ทันที คาดหวังว่าสมัครไม่ได้ (Task 3 Step 4 ข้อ e)
2. **ที่เก็บรูปยังเปิดอยู่:** คนไม่ล็อกอินอัปโหลดหรือลบรูปได้ คาดหวังว่าถูกปฏิเสธ (Task 3 Step 4 ข้อ d)
3. **REST ไม่ฟ้อง error ตอนแก้/ลบไม่ได้:** RLS ทำให้ได้ `200 []` แทน error ต้องเช็กว่าแถวยังอยู่จริง (Task 3 Step 4 ข้อ b, c)
4. **ออกจากระบบเครื่องเดียวแล้วเครื่องอื่นหลุดด้วย:** `signOut()` ค่าเริ่มต้นเป็น global คาดหวังว่าหลุดแค่เครื่องที่กด (Task 2 Step 6 ข้อ 9)
5. **รหัสผิดหรือเน็ตหลุดตอนล็อกอิน:** ปุ่มต้องกดใหม่ได้ และเห็นข้อความไทย (Task 2 Step 6 ข้อ 1)

---

### Task 1: แยก CSS และโค้ดที่ใช้ร่วมกันออกเป็นไฟล์กลาง (หน้าตา/การทำงานเหมือนเดิม 100%)

**Files:**
- Create: `style.css`, `common.js`
- Modify: `index.html`

**Interfaces:**
- Produces (ใน `common.js`, top-level): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TABLE_NAME`, `supabaseClient`, `db` (select/insert/update/remove เดิม), `IMAGE_BUCKET`, `MAX_IMAGES`, `imageUrl(path)`, `list`, `count`, `search`, `plants`, `animateNext`, `renderPlants()`, `loadPlants(): Promise<boolean>`, `loadWithAnimation(codes, type)`, โค้ด lightbox ทั้งหมด (`openLightbox(plant, index)` ฯลฯ), ตัวฟัง `search` input
- Produces (ใหม่): `let cardActions = null;` — ฟังก์ชัน `(plant, li) => void` ที่หน้าแก้ไขตั้งค่าเพื่อเพิ่มปุ่ม/คลาสลงการ์ด `renderPlants()` เรียก `if (cardActions) cardActions(plant, li);` ก่อน `list.appendChild(li)`
- `common.js` ไม่เรียก `loadPlants()` เอง แต่ละหน้าเรียกเอง

- [ ] **Step 1: วัดค่าตั้งต้น** รัน smoke check กับ `index.html` เดิม จดตัวเลข count และจำนวนการ์ด

- [ ] **Step 2: สร้าง `style.css`** ย้าย CSS ใน `<style>` ของ `index.html` (บรรทัด 12–574) มาทั้งก้อน แล้วแทนที่ด้วย `<link rel="stylesheet" href="style.css">` (ยังไม่ลบ class ใด)

- [ ] **Step 3: สร้าง `common.js`** ย้ายจาก inline script ตาม Interfaces ด้านบน: ส่วน 1 (เชื่อมต่อ + `db`), `IMAGE_BUCKET`/`MAX_IMAGES`/`imageUrl`, `list`/`count`/`search`/`plants`, `animateNext`/`animatedCard`, ส่วน 4 `renderPlants`, ส่วน 5 `loadPlants`, `loadWithAnimation`, ส่วน 7 ค้นหา, 7.1 lightbox
  ใน `renderPlants` ย้ายสองจุดที่อ้างโค้ดแก้ไข (`plant.plant_code === editingCode` → คลาส `editing` และบล็อก `if (currentUser) {...}` ปุ่มจัดการ) ออกไปไว้ใน `cardActions` ที่ inline script ของ `index.html` ตั้งค่า

- [ ] **Step 4: แก้ `index.html`** โหลด `<script src="common.js"></script>` ต่อจาก CDN; inline script เหลือเฉพาะส่วนที่ไม่ได้ย้าย + กำหนด `cardActions = (plant, li) => {...}` (คลาส editing + ปุ่มเมื่อ `currentUser`) ส่วน "9. เริ่มต้นระบบ" คงเดิม

- [ ] **Step 5: ตรวจ**
  Run: `node --check common.js`
  Expected: ไม่มี output
  Run: smoke check → `grep -o 'id="count">[^<]*' $OUT/index.dom; grep -c 'class="plant-card' $OUT/index.dom`
  Expected: ตัวเลขเท่ากับ Step 1

- [ ] **Step 6: หยุดให้ผู้ใช้ตรวจ** ขอให้เปิดหน้าเว็บ ลองลงชื่อ/แก้ไข/ลบ/ออก (กู้คืน)/ดูรูป ทั้งหมดต้องเหมือนเดิม และหน้าตาเหมือนเดิมทั้งจอมือถือและคอม

---

### Task 2: หน้าหลังบ้าน admin.html + ล็อกอินจริง, หน้าหลักดูอย่างเดียว

**Files:**
- Create: `admin.html`, `admin.js`
- Modify: `index.html`, `style.css`

**Interfaces:**
- Consumes: ทุกอย่างใน `common.js` จาก Task 1 รวม `cardActions`
- Produces (ใน `admin.js`): `showAuthState(session)`, `loginErrorText(error): string`, `startAdmin(): Promise<void>`

- [ ] **Step 1: ผู้ใช้ตั้งค่าใน Supabase Dashboard** (Claude อธิบายทีละขั้น ผู้ใช้ทำเอง)
  - Authentication → Users → Add user → Create new user: ใส่อีเมล + รหัสผ่านแอดมิน ติ๊ก **Auto Confirm User**
  - Authentication → Sign In / Providers: ปิด **Allow new users to sign up** (Email provider ยังเปิดอยู่)
  - ห้ามส่งรหัสผ่านมาในแชต

- [ ] **Step 2: `index.html` เป็นหน้าดูอย่างเดียว**
  ลบ: `.user-box` ใน header, `#loginNote`, `#formSection`, `#loginOverlay`, และ inline script ทั้งหมด แทนด้วย `<script>loadPlants();</script>`
  footer เพิ่มต่อท้ายบรรทัดเครดิต: ` · <a href="admin.html">สำหรับผู้ดูแล</a>`

- [ ] **Step 3: สร้าง `admin.html`**
  - `<title>Plant Cloud | หลังบ้าน</title>`, head เหมือน index (ฟอนต์ + `style.css`)
  - header: `.brand` = `🌿 Plant Cloud · หลังบ้าน`, `.user-box` มี `<span id="userEmail">` และ `<button id="logoutButton" hidden>ออกจากระบบ</button>` (ไม่มี hero)
  - main:
    - `<section id="loginSection" hidden>` ห่อ `<form class="login-card" id="loginForm">`: หัวข้อ `🔒 เข้าสู่ระบบผู้ดูแล`, `#loginEmail` (`type="email"`, `autocomplete="username"`, required), `#loginPassword` (`type="password"`, `autocomplete="current-password"`, required), ปุ่ม submit `#loginSubmit` = `เข้าสู่ระบบ`, `<p id="loginMessage" class="error" role="alert">`, ลิงก์ `← กลับหน้าหลัก` ไป `index.html`
    - `<div id="adminSection" hidden>` ห่อ `.summary`, `.list-section`, และ `#formSection` (ย้าย markup จาก index เดิม ไม่ใส่ `hidden`)
  - lightbox markup เดิม (common.js ต้องใช้) และ footer เดิม
  - scripts: CDN → `common.js` → `admin.js`
  - ทั้งสอง section เริ่มต้น `hidden` เพื่อไม่ให้ฟอร์มกระพริบตอนมี session อยู่แล้ว

- [ ] **Step 4: สร้าง `admin.js`**
  - ย้ายมาจาก inline script ของ Task 1 แบบคงเดิม: `MAX_IMAGE_SIDE`, `loadImageElement`, `resizeImage`, `uploadImages`, `removeImages`, ตัวแปรฟอร์ม, รูปในฟอร์ม (2.0), `showMessage`, `startEdit`, `cancelEdit`, ตัวฟัง submit, `playLeaveAnimation`, `addPhotosToPlant`, `deletePlant`, `migrateLocalData`, และ `cardActions` (ตัดเงื่อนไข `currentUser` ออก เพราะหน้านี้แสดงการ์ดเฉพาะตอนล็อกอิน)
  - ไม่ย้าย (ลบทิ้ง): ระบบใส่ชื่อ 2.1 และระบบกู้คืน 2.2 ทั้งหมด (`USER_KEY`, `DELETED_KEY`, `rememberDeleted`, restore ตอน logout)
  - `deletePlant`: ข้อความยืนยัน `'ต้องการลบพรรณไม้ "' + label + '" ใช่หรือไม่?\nลบแล้วกู้คืนไม่ได้'`; ลบแถวสำเร็จแล้วเรียก `removeImages(plant.images || [])` แบบไม่ await (เหมือนตอนแก้ไข)
  - `supabaseClient.auth.onAuthStateChange((event, session) => showAuthState(session))` — ห้าม `await` เรียก supabase ใน callback นี้ (supabase-js ค้างได้) ใช้ `setTimeout(startAdmin, 0)`
  - `showAuthState(session)`: สลับ `hidden` ของ `#loginSection` / `#adminSection` / `#logoutButton`, ใส่ `session.user.email` ใน `#userEmail`; เรียก `startAdmin` เฉพาะตอนเปลี่ยนจาก "ไม่ล็อกอิน" → "ล็อกอิน" (event `TOKEN_REFRESHED` ห้ามโหลดซ้ำ); ตอนออก: ถ้ากำลังแก้ไขให้ `cancelEdit()`, ล้าง `plants = []` และ `list.replaceChildren()`, `showMessage('')`
  - `startAdmin()`: `await migrateLocalData(); await loadPlants();`
  - submit `#loginForm`: ปิดปุ่ม + ข้อความ `กำลังเข้าสู่ระบบ...`, `signInWithPassword({ email, password })`; error → `#loginMessage` = `loginErrorText(error)`; สำเร็จ → ล้างช่องรหัสผ่าน; `finally` เปิดปุ่มคืน; จับ exception แสดง `เกิดข้อผิดพลาดในการเชื่อมต่อ`
  - `loginErrorText(error)`: `error.message === 'Invalid login credentials'` → `อีเมลหรือรหัสผ่านไม่ถูกต้อง`; `error.status === 429` → `ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่`; อื่น ๆ → `'เข้าสู่ระบบไม่สำเร็จ: ' + error.message`
  - `#logoutButton`: `confirm('ต้องการออกจากระบบใช่หรือไม่?')` → `supabaseClient.auth.signOut({ scope: 'local' })` (ให้หลุดแค่เครื่องนี้) error → `alert`

- [ ] **Step 5: `style.css`** ลบ CSS ที่ไม่มีใครใช้แล้ว: `.login-overlay`, `.login-overlay[hidden]`, `.login-note`, `.login-note button`; เพิ่ม `#loginSection .login-card { margin: 40px auto; }`

- [ ] **Step 6: ตรวจ**
  Run: `node --check common.js && node --check admin.js` → Expected: ไม่มี output
  Run: smoke check แล้ว
  - `index`: count และจำนวน `class="plant-card` เท่าค่าตั้งต้น; `grep -c 'card-actions\|id="plantForm"\|id="loginButton"' $OUT/index.dom` = 0; `grep -c 'href="admin.html"' $OUT/index.dom` = 1
  - `admin` (ไม่มี session): `grep -o '<section id="loginSection"[^>]*>' $OUT/admin.dom` = `<section id="loginSection">` (ไม่มี hidden); `grep -o '<div id="adminSection"[^>]*>'` มี `hidden`; `grep -c 'class="plant-card'` = 0
  ผู้ใช้ทดสอบเองด้วยบัญชีแอดมิน (บน `http://localhost:8765/admin.html`):
  1. รหัสผิด → `อีเมลหรือรหัสผ่านไม่ถูกต้อง` และกดปุ่มใหม่ได้
  2. รหัสถูก → เห็นรายการ + อีเมลที่หัวเว็บ
  3. เพิ่มพรรณไม้ `ZZ-TEST` พร้อมรูป 2 รูป
  4. แก้ไข: เอารูปออก 1 รูป เพิ่ม 1 รูป บันทึก
  5. เพิ่มรูปจากปุ่ม 📷 บนการ์ด
  6. ลบ `ZZ-TEST` → ข้อความ "ลบแล้วกู้คืนไม่ได้" → หายไป, รีเฟรชแล้วยังหาย, รูปใน Storage ของต้นนี้หายด้วย
  7. รีเฟรช / ปิดเปิดเบราว์เซอร์ → ยังล็อกอินอยู่
  8. ออกจากระบบ → กลับหน้าล็อกอิน รายการหายจากจอ
  9. ล็อกอินใน Chrome และ Edge พร้อมกัน → ออกจาก Chrome แล้ว Edge ยังใช้ได้
  10. ย่อจอขนาดมือถือ (DevTools) → ฟอร์มล็อกอินและรายการไม่ล้นจอ

- [ ] **Step 7: หยุดให้ผู้ใช้ตรวจ แล้วให้ผู้ใช้ขึ้นเว็บจริง** (บอกเช็กลิสต์นี้)
  - ก่อนอัปโหลด: ใครที่ยังลงชื่อแบบเก่าค้างและเคยลบพรรณไม้ ให้กด "ออกจากระบบ" ในเว็บเวอร์ชันเก่าก่อน ไม่งั้นข้อมูลที่ลบไว้จะหายถาวร (ระบบกู้คืนเก็บไว้แค่ในเบราว์เซอร์)
  - อัปโหลดไฟล์: `index.html`, `admin.html`, `style.css`, `common.js`, `admin.js`
  - บอกผู้ใช้ว่าตอนนี้ฐานข้อมูลยังเปิดให้คนทั่วไปเขียนได้เหมือนเดิม จนกว่าจะจบ Task 3

---

### Task 3: ตั้งกฎ RLS ตาราง + Storage และพิสูจน์ว่าคนไม่ล็อกอินเขียนไม่ได้

**Files:** ไม่มีไฟล์โค้ด (SQL รันใน Supabase SQL Editor โดยผู้ใช้)

ก่อนเริ่ม: ยืนยันกับผู้ใช้ว่าเว็บจริงเป็นเวอร์ชันใหม่ (Task 2 Step 7) แล้ว

- [ ] **Step 1: ผู้ใช้รัน SQL ดูกฎเดิม** แล้วส่งผลลัพธ์มา

```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where (schemaname = 'public' and tablename = 'plants')
   or (schemaname = 'storage' and tablename = 'objects');
select relrowsecurity from pg_class where oid = 'public.plants'::regclass;
```

- [ ] **Step 2: Claude เขียน SQL ชุดเดียว** = `drop policy` ทุกตัวของ `public.plants` และทุกตัวของ `storage.objects` ที่เกี่ยวกับ `plant-images` (ใช้ชื่อจริงจาก Step 1) ตามด้วย:

```sql
alter table public.plants enable row level security;
create policy "plants_public_read"  on public.plants for select to anon, authenticated using (true);
create policy "plants_admin_insert" on public.plants for insert to authenticated with check (true);
create policy "plants_admin_update" on public.plants for update to authenticated using (true) with check (true);
create policy "plants_admin_delete" on public.plants for delete to authenticated using (true);
-- bucket เป็น public อยู่แล้ว คนทั่วไปดูรูปผ่าน URL ได้โดยไม่ต้องมี select policy
create policy "plant_images_admin_select" on storage.objects for select to authenticated using (bucket_id = 'plant-images');
create policy "plant_images_admin_insert" on storage.objects for insert to authenticated with check (bucket_id = 'plant-images');
create policy "plant_images_admin_update" on storage.objects for update to authenticated using (bucket_id = 'plant-images');
create policy "plant_images_admin_delete" on storage.objects for delete to authenticated using (bucket_id = 'plant-images');
```

  ผู้ใช้รันใน SQL Editor แล้วรัน query Step 1 ซ้ำ → Expected: เหลือเฉพาะกฎชื่อข้างบน, `relrowsecurity = true`

- [ ] **Step 3: ผู้ใช้เพิ่ม `ZZ-RLS-TEST` ผ่านหน้าหลังบ้าน** (เป้าหมายให้ทดสอบแก้/ลบ โดยไม่แตะข้อมูลจริง)

- [ ] **Step 4: Claude ทดสอบในฐานะคนไม่ล็อกอิน**
  ตั้งค่า: `URL=https://jktzdyooyskdcirleinn.supabase.co; KEY=$(grep -o "sb_publishable_[A-Za-z0-9_]*" common.js)` ทุกคำสั่งใส่ `-H "apikey: $KEY" -s -w "\n%{http_code}\n"`
  - a. `GET $URL/rest/v1/plants?select=plant_code&limit=1` → Expected: `200` มีข้อมูล
  - b. `PATCH $URL/rest/v1/plants?plant_code=eq.ZZ-RLS-TEST` + `Prefer: return=representation` + body `{"location":"anon"}` → Expected: `[]` และในหน้าหลังบ้าน location ไม่เปลี่ยน
  - c. `DELETE $URL/rest/v1/plants?plant_code=eq.ZZ-RLS-TEST` + `Prefer: return=representation` → Expected: `[]` และแถวยังอยู่
  - d. `POST $URL/rest/v1/plants` body `{"plant_code":"ZZ-RLS-TEST2","thai_name":"ทดสอบ"}` → Expected: `401` มี `42501`
  - e. `POST $URL/storage/v1/object/plant-images/plants/zz-rls-test.txt` `--data-binary test` → Expected: `400`/`403` มีคำว่า `row-level security`
  - f. `POST $URL/auth/v1/signup` body `{"email":"rls-test@example.com","password":"Rls-Test-12345"}` → Expected: error `Signups not allowed`
  ถ้าข้อไหน "สำเร็จ" ผิดคาด: หยุด แจ้งผู้ใช้ และเก็บกวาด (ลบแถว/ไฟล์/ผู้ใช้ทดสอบใน Dashboard) ก่อนแก้กฎ

- [ ] **Step 5: ผู้ใช้ทดสอบหลังบ้านซ้ำ** ข้อ 3–6 ของ Task 2 Step 6 ต้องยังทำได้ จากนั้นลบ `ZZ-RLS-TEST`

- [ ] **Step 6: สรุปผลทดสอบข้อ a–f ให้ผู้ใช้** พร้อมบอกว่าข้อไหนยังไม่ได้ตรวจ
