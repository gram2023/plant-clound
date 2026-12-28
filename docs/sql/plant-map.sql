-- เพิ่มพิกัดแผนที่ให้ตารางพรรณไม้ (รันครั้งเดียวใน Supabase → SQL Editor; รันซ้ำได้ไม่พัง)
alter table public.plants
  add column if not exists lat double precision,
  add column if not exists lng double precision;

-- ต้องมีทั้งคู่หรือว่างทั้งคู่ และอยู่ในช่วงที่เป็นไปได้บนโลก
alter table public.plants drop constraint if exists plants_lat_lng_check;
alter table public.plants add constraint plants_lat_lng_check check (
  (lat is null and lng is null)
  or (lat between -90 and 90 and lng between -180 and 180)
);

-- ให้ API ของ Supabase รู้จักคอลัมน์ใหม่ทันที
notify pgrst, 'reload schema';
