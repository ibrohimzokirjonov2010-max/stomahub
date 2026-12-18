-- 0084: Shifokor o‘zi olgan sertifikatni (boshqa tashkilotdan) profilga yuklashi. NOT applied automatically.
--   Bucket 'user-certificates' (yopiq): 10 MB gacha, JPG/PNG/WEBP/HEIC rasm yoki PDF.
--   Yo‘l: <foydalanuvchi uid>/<vaqt>-<fayl nomi>. Faqat egasi yuklaydi, ko‘radi va o‘chiradi (signed URL).
--   customer_certificates: avval foydalanuvchi faqat o‘qiy olardi. Endi u faqat o‘zi yuklagan ('own:' bilan
--   boshlanadigan, CME balisiz, raqamsiz) qatorlarni qo‘sha / o‘zgartira / o‘chira oladi. StomaHub bergan
--   seminar va kurs sertifikatlarini avvalgidek faqat server yozadi. O‘qish: o‘z qatorlarining hammasi.
-- Takror ishga tushirish xavfsiz (idempotent). Hech qanday qator o‘chirilmaydi.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('user-certificates', 'user-certificates', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists user_certificates_insert_own on storage.objects;
create policy user_certificates_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'user-certificates' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists user_certificates_read_own on storage.objects;
create policy user_certificates_read_own on storage.objects for select to authenticated
  using (bucket_id = 'user-certificates' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists user_certificates_delete_own on storage.objects;
create policy user_certificates_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'user-certificates' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists customer_certificates_own on public.customer_certificates;
drop policy if exists customer_certificates_read_own on public.customer_certificates;
create policy customer_certificates_read_own on public.customer_certificates
  for select to authenticated using (user_id = auth.uid());

drop policy if exists customer_certificates_insert_uploaded on public.customer_certificates;
create policy customer_certificates_insert_uploaded on public.customer_certificates
  for insert to authenticated
  with check (user_id = auth.uid() and course_id like 'own:%' and coalesce(kind, '') = 'own'
              and coalesce(cme, 0) = 0 and code is null);

drop policy if exists customer_certificates_update_uploaded on public.customer_certificates;
create policy customer_certificates_update_uploaded on public.customer_certificates
  for update to authenticated
  using (user_id = auth.uid() and course_id like 'own:%')
  with check (user_id = auth.uid() and course_id like 'own:%' and coalesce(kind, '') = 'own'
              and coalesce(cme, 0) = 0 and code is null);

drop policy if exists customer_certificates_delete_uploaded on public.customer_certificates;
create policy customer_certificates_delete_uploaded on public.customer_certificates
  for delete to authenticated using (user_id = auth.uid() and course_id like 'own:%');

-- 0072 dan beri jadvalga faqat SELECT ruxsati bor edi; yozish yuqoridagi RLS bilan faqat 'own:' qatorlariga.
grant insert, update, delete on public.customer_certificates to authenticated;
