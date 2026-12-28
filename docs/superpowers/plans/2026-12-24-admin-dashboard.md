# แดชบอร์ดหลังบ้าน Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เปลี่ยน admin.html เป็นแดชบอร์ดที่หน้าตาแยกจากหน้าบ้าน: เมนูข้าง, หน้า "ภาพรวม" (ตัวเลข/ต้องเติมข้อมูล/เพิ่มล่าสุด), หน้า "พรรณไม้" (ตาราง+ค้นหา), ฟอร์มเพิ่ม/แก้ไขใน popup

**Architecture:** `common.js` เหลือเฉพาะของที่ใช้ร่วม (เชื่อม Supabase, `db`, `imageUrl`, lightbox) ส่วนรายการการ์ดของหน้าบ้านย้ายไป `public.js` หน้าหลังบ้านมี `dashboard.js` (วาดมุมมอง) + `admin.js` (ล็อกอิน, ฟอร์มใน `<dialog>`, อัปโหลด, ลบ) และ `admin.css` โหลดหลัง `style.css` เพื่อ override พื้นหลัง/โครงหน้า

**Tech Stack:** HTML/CSS/JS ล้วน (classic `<script>`), supabase-js 2.45.4 จาก CDN (มี SRI), `<dialog>` ของเบราว์เซอร์

**Spec:** `docs/superpowers/specs/2026-12-24-admin-dashboard-design.md` (ต่อจาก `2026-12-22-admin-backoffice-design.md`)

## Global Constraints

- ไม่ติดตั้ง package ไม่มี build step ใช้ classic `<script src>` (ไม่ใช่ module) ลำดับ: CDN → `common.js` → สคริปต์ของหน้า
- หน้าบ้าน (index.html) หน้าตาและการทำงานต้องเหมือนเดิม (HTML ของรายการต้องเหมือนเดิมทุกตัวอักษร)
- คงของเดิมที่ทดสอบแล้วใน admin.js: ล็อกอิน/ออก (`scope: 'local'`, เน็ตหลุดก็ออกได้), ย่อรูป+อัปโหลด+ลบรูปที่อัปเมื่อบันทึกพลาด, เช็ก `data.length === 0` หลัง update/delete, ลบรูปเมื่อลบต้น
- คง CSP + SRI ใน admin.html และ SRI ใน index.html ไว้เหมือนเดิม
- ข้อความไทย สไตล์เดิม (emoji นำหัวข้อ) มือถือก่อน โหลดเร็ว
- ไม่ commit (ไม่ใช่ git repo) จบแต่ละ task หยุดให้ผู้ใช้ตรวจ
- ทดสอบ: node:test + Chrome headless (CDP) ใน scratchpad/tests (ต่อยอด `smoke.mjs`); ห้ามทดสอบที่เขียนข้อมูลจริงใน Supabase

## Review Focus

1. **ปิด popup ระหว่างกำลังบันทึก:** ถ้ากด Esc ตอนอัปโหลดอยู่ ฟอร์มจะถูกล้างกลางทาง คาดหวังว่าปิดไม่ได้จนบันทึกเสร็จ (Task 2 Step 1 `dialog stays open while saving`)
2. **ชื่อ/สถานที่ยาวบนจอมือถือ:** ตารางต้องไม่ล้นจอ 360px (Task 2 Step 1 `plants view fits 360px with long names`)
3. **ฟอร์มยาวกว่าจอมือถือ:** ปุ่มบันทึกต้องเลื่อนถึงได้ภายใน popup (Task 2 Step 1 `dialog scrolls on a short phone screen`)
4. **ยังไม่มีพรรณไม้เลย / ข้อมูลครบทุกต้น:** ตัวเลขเป็น 0 และมีข้อความบอก ไม่ใช่ช่องว่าง (Task 3 Step 1 `overview with no plants`)
5. **ออกจากระบบตอน popup เปิดอยู่:** popup ต้องปิดและข้อมูลบนจอหาย (Task 2 Step 1 `logout closes the dialog and clears the table`)

---

### Task 1: แยกรายการหน้าบ้านจาก common.js ไป public.js (หน้าตาเหมือนเดิม)

**Files:**
- Create: `public.js`
- Modify: `common.js`, `index.html`, `admin.html` (ชั่วคราว: โหลด `public.js` ก่อน `admin.js` จนกว่า Task 2 จะเลิกใช้)
- Test: `scratchpad/tests/dash1.test.mjs`

**Interfaces:**
- Produces (`common.js`): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TABLE_NAME`, `supabaseClient`, `db` (select คืน `plant_code, thai_name, scientific_name, location, images, created_at`), `IMAGE_BUCKET`, `MAX_IMAGES`, `imageUrl(path)`, lightbox ทั้งชุด (`openLightbox(plant, index)` ฯลฯ)
- Produces (`public.js`, ย้ายมาแบบคงเดิม): `list`, `count`, `search`, `plants`, `animateNext`, `cardActions`, `renderPlants()`, `loadPlants()`, `loadWithAnimation()`, ตัวฟังค้นหา
- `index.html` เรียก `loadPlants()` เองเหมือนเดิม (`public.js` ไม่เรียกเอง)

- [ ] **Step 1: เก็บค่าตั้งต้น + เขียนทดสอบ** บันทึก `listHtml` ของ index.html ปัจจุบันลงไฟล์ `baseline-list.html` แล้วเขียน:
  - `home list HTML is unchanged after the split` — `listHtml` เท่ากับไฟล์ baseline
  - `home loads common.js then public.js` — `scripts` มีทั้งสองตามลำดับ, `errors` ว่าง
  - `db.select returns created_at` — act: `(await db.select()).data.every(p => p.created_at)` = `true`
  - `admin page still shows the login form` — เหมือนทดสอบเดิม
- [ ] **Step 2: รันให้ล้ม** → Expected: ข้อ public.js และ created_at ล้ม
- [ ] **Step 3: ย้ายโค้ด** sections 2, 4, 5, 6.0, 7 ของ common.js ไป `public.js` แบบคงเดิม; `db.select` เพิ่ม `created_at`; แก้คอมเมนต์หัวไฟล์ common.js ให้ตรงหน้าที่ใหม่
- [ ] **Step 4: รัน dash1 + task2 tests** → Expected: ผ่านทั้งหมด
- [ ] **Step 5: หยุดให้ผู้ใช้ตรวจ** (หน้าบ้านและหลังบ้านต้องใช้ได้เหมือนเดิม)

---

### Task 2: โครงแดชบอร์ด + หน้า "พรรณไม้" + ฟอร์มใน popup

**Files:**
- Create: `admin.css`, `dashboard.js`
- Modify: `admin.html`, `admin.js`, `public.js` (ลบ `cardActions`/อนิเมชันที่ไม่มีใครใช้แล้ว)
- Test: `scratchpad/tests/dash2.test.mjs` (+ ปรับ `task2.test.mjs` ให้ใช้ id ใหม่)

**Interfaces:**
- Consumes: `common.js` จาก Task 1
- Produces (`dashboard.js`):
  - `let plants = []` (ข้อมูลของหน้าหลังบ้าน)
  - `loadDashboard(): Promise<boolean>` — `db.select()` → `plants` → `renderDashboard()`; error → ข้อความ `'ไม่สามารถโหลดข้อมูลได้: ' + error.message` ในตาราง
  - `renderDashboard()` — Task 2 เรียก `renderPlantsTable()`; Task 3 เพิ่ม `renderOverview()`
  - `renderPlantsTable()` — กรองด้วยค่าใน `#plantSearch` (รหัส/ชื่อ/ชื่อวิทย์/สถานที่ เหมือนหน้าบ้าน) วาดแถวลง `#plantRows` แต่ละแถว `data-code`, มีรูปเล็ก (กดเปิด lightbox), รหัส, ชื่อ, สถานที่, `📷 n`, ปุ่ม `✏️ แก้ไข` (`startEdit(plant)`) และ `🗑️ ลบ` (`deletePlant(plant, button)`); ไม่เจอ → `ไม่พบข้อมูลที่ค้นหา`; ไม่มีข้อมูล → `ยังไม่มีข้อมูลพรรณไม้`; หัวตาราง `#plantTotal` = `'(' + plants.length + ')'`
  - `showView(name: 'overview' | 'plants')` — สลับ `#overviewView` / `#plantsView` และ `aria-current="page"` ที่ปุ่มเมนู `[data-view]`
  - `clearDashboard()` — `plants = []` ล้างตาราง (และภาพรวมใน Task 3)
  - `flashRow(code: string)` — ใส่คลาส `row-flash` ให้แถวนั้น (ลบออกเมื่ออนิเมชันจบ)
  - `notify(message: string)` — แสดงใน `#dashMessage` (role=status) ลบเองใน 4 วินาที
- Produces (`admin.js`): `openAddForm()`, `startEdit(plant)`, `cancelEdit()` (ปิด popup; ถ้าไม่ได้เปิดอยู่ก็ `resetForm()`), `resetForm()` (เนื้อ `cancelEdit` เดิมโดยไม่ render), `deletePlant(plant, button)`

- [ ] **Step 1: เขียนทดสอบ** (ใช้ session ปลอมแล้วเรียก `plants = FIXTURE; renderDashboard()` ใน act; FIXTURE 3 ต้น หนึ่งต้นชื่อ/สถานที่ยาว 80 ตัวอักษร หนึ่งต้นไม่มีรูป)
  - `no session: only the login form` (เดิม) · `CSP and SRI unchanged, nothing blocked`
  - `table shows one row per plant with code, name, location and photo count`
  - `search filters rows and shows the not-found message`
  - `edit opens the dialog filled in, code read-only` — `plantDialog.open === true`, `#formTitle` = `✏️ แก้ไขพรรณไม้ <code>`
  - `add opens an empty dialog` — `#formTitle` = `➕ เพิ่มข้อมูลพรรณไม้`, `#code` แก้ได้
  - `Esc closes the dialog and resets the form`
  - `dialog stays open while saving` — ตั้ง `saveButton.disabled = true` แล้วส่ง Esc → ยังเปิด
  - `plants view fits 360px with long names` — `overflowX === false`
  - `dialog scrolls on a short phone screen` — ที่ 360×640 เปิด dialog: `scrollHeight > clientHeight` และ `#saveButton` เลื่อนให้เห็นได้ (`scrollIntoView` แล้วอยู่ในกรอบ dialog)
  - `logout closes the dialog and clears the table`
  - เดิมที่ต้องยังผ่าน: รหัสผิด/เน็ตหลุดตอนล็อกอิน, เน็ตหลุดตอนออก, หน้าบ้าน (dash1)
- [ ] **Step 2: รันให้ล้ม** → Expected: ข้อใหม่ล้มเพราะยังไม่มี `#plantRows`/`plantDialog`
- [ ] **Step 3: `admin.html`** โครงใหม่ (คง head/CSP/SRI, `#loginSection`):
  - `#adminSection` = `<aside class="sidebar">` (แบรนด์ `🌿 Plant Cloud` + `หลังบ้าน`, ปุ่มเมนู `data-view="overview"` `▣ ภาพรวม`, `data-view="plants"` `🌱 พรรณไม้`, `#userEmail`, `#logoutButton`) + `<main class="dash">` มี `#dashMessage`, `<section id="overviewView">` (ว่างไว้ให้ Task 3), `<section id="plantsView">` (หัวข้อ `🌱 พรรณไม้ <span id="plantTotal">`, `#plantSearch`, ปุ่ม `#addPlantButton` `➕ เพิ่มพรรณไม้`, `<table>` + `<tbody id="plantRows">`)
  - `<dialog id="plantDialog">` ห่อฟอร์มเดิมทั้งชุด (id เดิมทุกตัว) ปุ่ม `#cancelEditButton` ข้อความ `ยกเลิก` แสดงตลอด
  - footer เครดิตรูปเดิม, lightbox เดิม; scripts: CDN → `common.js` → `dashboard.js` → `admin.js` (เลิกโหลด `public.js`); โหลด `style.css` แล้ว `admin.css`
- [ ] **Step 4: `admin.css`** พื้นหลังเรียบ `#f4f6f3` (ซ่อน `body::before/::after`), กล่องขาว, สีหลัก `var(--green)`; มือถือ: เมนูเป็นแถบบน, ตารางเป็นรายการแบบย่อ (แถว `display:grid`), ≥ 900px: sidebar ซ้ายกว้าง 220px; `dialog` กว้างสูงสุด 560px, `max-height: 90vh; overflow:auto`; `.row-flash` ใช้ keyframes `cardFlash` เดิม
- [ ] **Step 5: `dashboard.js`** ตาม Interfaces; ปุ่มเมนูเรียก `showView`; `#plantSearch` input → `renderPlantsTable()`; `#addPlantButton` → `openAddForm()`
- [ ] **Step 6: `admin.js`** ลบ `cardActions`, `playLeaveAnimation`, `addPhotosToPlant` (เพิ่มรูปทำในฟอร์มแก้ไขแทน); `startEdit` เปิด `plantDialog.showModal()` แทนการเลื่อนจอ; dialog `close` → `resetForm()`; dialog `cancel` → `preventDefault()` ถ้า `saveButton.disabled`; หลังบันทึกสำเร็จ: `cancelEdit()`, `await loadDashboard()`, `flashRow(code)`, `notify('บันทึกข้อมูลสำเร็จแล้ว!' | 'แก้ไขข้อมูลสำเร็จแล้ว!')`; หลังลบ: `await loadDashboard()`, `notify('ลบ ' + label + ' แล้ว')`; `startAdmin` = `migrateLocalData()` → `loadDashboard()` → `showView('plants')`; ออกจากระบบ = `cancelEdit()` + `clearDashboard()`
- [ ] **Step 7: `public.js`** ลบ `cardActions`, `animateNext`/`animatedCard`, `loadWithAnimation` (หน้าบ้านไม่ได้ใช้) — `home list HTML is unchanged` ต้องยังผ่าน
- [ ] **Step 8: รันทดสอบทั้งหมด + ภาพหน้าจอ 360/1280** → Expected: ผ่านทั้งหมด ดูภาพแล้วไม่มีอะไรล้น/ทับ
- [ ] **Step 9: หยุดให้ผู้ใช้ตรวจ** ผู้ใช้ล็อกอินจริง: เพิ่ม (มีรูป) / แก้ (เอารูปออก+เพิ่มรูป) / ลบ / ค้นหา / กด Esc ปิด popup / ดูบนมือถือ

---

### Task 3: หน้า "ภาพรวม"

**Files:**
- Modify: `dashboard.js`, `admin.html` (เนื้อใน `#overviewView`), `admin.css`, `admin.js` (`startAdmin` เปิด `overview`)
- Test: `scratchpad/tests/dash3.test.mjs`

**Interfaces:**
- Consumes: `plants`, `renderDashboard`, `startEdit`, `showView` จาก Task 2
- Produces (`dashboard.js`):
  - `summarize(list) → { total, photos, noPhoto, locations }` (`locations` = จำนวนค่า `location` ที่ไม่ว่างและไม่ซ้ำ หลัง `trim()`)
  - `needsAttention(list) → Array<{ plant, missing: string[] }>` — `missing` เรียง `['รูป', 'ชื่อวิทยาศาสตร์', 'สถานที่ปลูก']` เฉพาะที่ขาด; เฉพาะต้นที่ขาดอย่างน้อย 1
  - `recentPlants(list, n = 5) → plant[]` เรียง `created_at` ใหม่ → เก่า
  - `renderOverview()` — ช่องตัวเลข `#statTotal`, `#statPhotos`, `#statNoPhoto`, `#statLocations`; รายการ `#attentionList` (แต่ละรายการ: รหัส ชื่อ `ยังไม่มี: <missing join ', '>` ปุ่ม `✏️ แก้ไข` → `startEdit(plant)`; ว่าง → `ข้อมูลครบทุกต้นแล้ว 🎉`); `#recentList` (รหัส ชื่อ วันที่ `toLocaleDateString('th-TH')`; ว่าง → `ยังไม่มีข้อมูลพรรณไม้`)

- [ ] **Step 1: เขียนทดสอบ**
  - `summarize counts plants, photos, missing photos and distinct locations` — FIXTURE → `{ total: 3, photos: <ผลรวม>, noPhoto: 1, locations: <ค่าไม่ซ้ำ> }` (มีสถานที่ซ้ำ 1 คู่ และมีช่องว่างหน้า/หลัง)
  - `needsAttention lists only incomplete plants with what is missing`
  - `recentPlants returns newest first, at most 5` (FIXTURE 7 ต้น)
  - `overview is the first view after login and shows the numbers`
  - `edit button in the attention list opens that plant`
  - `overview with no plants` — ตัวเลข 0 ทั้ง 4 ช่อง, `ข้อมูลครบทุกต้นแล้ว 🎉`, `ยังไม่มีข้อมูลพรรณไม้`
  - `menu switches between overview and plants`
  - `overview fits 360px`
- [ ] **Step 2: รันให้ล้ม** → Expected: `summarize is not defined` ฯลฯ
- [ ] **Step 3: เพิ่มฟังก์ชันและ markup ตาม Interfaces;** `renderDashboard()` เรียก `renderOverview()` ด้วย; `startAdmin` → `showView('overview')`
- [ ] **Step 4: รันทดสอบทั้งหมด + ภาพหน้าจอ** → Expected: ผ่านทั้งหมด
- [ ] **Step 5: หยุดให้ผู้ใช้ตรวจ** แล้วตรวจทั้งงานด้วยผู้ตรวจอีกตัว ก่อนให้ผู้ใช้อัปโหลด `index.html`, `admin.html`, `admin.css`, `style.css`, `common.js`, `public.js`, `dashboard.js`, `admin.js`
