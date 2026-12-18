-- 0079: xavfsizlik tuzatishlari (kod tekshiruvi, 2026-12).
-- Bir marta ishga tushiriladi, qayta ishga tushirsa ham xato bermaydi.
--
-- 1. To'lovlar, hamyon va ro'yxatlar: tashkilotchi faqat o'qiydi. Yozuvlar faqat
--    SECURITY DEFINER funksiyalar (register_sale, refund_payment, withdraw_funds...) orqali.
-- 2. Seminarni "o'tkazildi" deb belgilash faqat tugash sanasidan keyin.
-- 3. withdraw_funds va sotuvchi pul yechish so'rovi bir vaqtda ikki marta yuborilsa ham
--    hamyondan ortiq pul chiqmaydi (advisory lock).
-- 4. Sotuvchi pul yechish so'rovini yaratgandan keyin summasini o'zgartira olmaydi.
-- 5. Sotuvchi sharhlarni o'chira yoki yangi sharh qo'sha olmaydi (faqat javob/yashirish).
-- 6. catalog_items: egasi kind/id ni o'zgartirib moderatsiyani chetlab o'ta olmaydi.
-- 7. Sertifikat faqat shu tashkilotchining o'z ishtirokchisiga beriladi.
-- 8. Sotuvchi buyurtmaning komissiya va to'lov summasini o'zgartira olmaydi.
-- 9. profiles.is_test ni foydalanuvchi o'zi o'zgartira olmaydi.
-- 10. support_messages: faqat o'z nomidan yozish.
-- 11. seller-media: 10 MB va xavfsiz fayl turlari (HTML/SVG yuklab bo'lmaydi).
-- 12. Telefon/Telegram uchun ichki email domenlarida faqat server akkaunt ocha oladi.
-- 13. Demo tashkilotchi akkaunti (paroli repoda ochiq) bloklanadi.

-- 1 -------------------------------------------------------------------------
drop policy if exists payments_owner on public.payments;
create policy payments_owner on public.payments
  for select to authenticated using (organizer_id = auth.uid() and public.is_organizer());

drop policy if exists wallet_owner on public.wallet_transactions;
create policy wallet_owner on public.wallet_transactions
  for select to authenticated using (organizer_id = auth.uid() and public.is_organizer());

drop policy if exists registrations_owner on public.registrations;
create policy registrations_owner on public.registrations
  for select to authenticated using (organizer_id = auth.uid() and public.is_organizer());

-- 2 -------------------------------------------------------------------------
create or replace function public.seminar_held_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  v_today text := to_char(now() at time zone 'Asia/Tashkent', 'YYYY-MM-DD');
  v_end text;
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin()
     or current_setting('stomahub.trusted', true) = 'on' then
    return new;
  end if;
  if (coalesce(new.held, false) and (tg_op = 'INSERT' or not coalesce(old.held, false)))
     or (new.status = 'yakunlangan' and (tg_op = 'INSERT' or old.status is distinct from 'yakunlangan')) then
    v_end := coalesce(nullif(new.end_date, ''), nullif(new.start_date, ''), '9999-12-31');
    if v_end > v_today then
      raise exception 'Seminar tugagach (%) o‘tkazildi deb belgilash mumkin', v_end;
    end if;
  end if;
  if tg_op = 'UPDATE' and coalesce(old.held, false) and not coalesce(new.held, false) then
    new.held := true;
  end if;
  return new;
end $$;
drop trigger if exists seminars_held_guard on public.seminars;
create trigger seminars_held_guard before insert or update on public.seminars
  for each row execute function public.seminar_held_guard();

-- 3 -------------------------------------------------------------------------
create or replace function public.withdraw_funds(p_amount numeric, p_card text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_avail numeric;
  v_id text;
begin
  if not public.is_organizer() then
    return jsonb_build_object('ok', false, 'error', 'Ruxsat yo‘q');
  end if;
  if coalesce(p_amount, 0) < 1000 then
    return jsonb_build_object('ok', false, 'error', 'Kamida 1 000 so‘m kiriting');
  end if;
  -- Bir tashkilotchining so'rovlari navbat bilan bajariladi
  perform pg_advisory_xact_lock(hashtext('withdraw:' || auth.uid()::text));
  select available into v_avail from public.organizer_wallet(auth.uid());
  if p_amount > coalesce(v_avail, 0) then
    return jsonb_build_object('ok', false, 'error', 'Yechib olish mumkin bo‘lgan summadan oshmasin');
  end if;
  v_id := 'w-' || floor(extract(epoch from clock_timestamp()) * 1000)::text || '-' || substr(md5(random()::text), 1, 4);
  insert into public.wallet_transactions (id, organizer_id, amount, card, date_label, method, kind)
  values (v_id, auth.uid(), p_amount, coalesce(nullif(p_card, ''), '4521'), to_char(now(), 'DD.MM.YYYY'), 'card', 'withdraw');
  insert into public.activity_log (id, organizer_id, icon, title, text, time_label, sort_at)
  values (
    'wd-' || v_id, auth.uid(), 'pay', 'Pul yechish so‘rovi',
    trim(to_char(p_amount, 'FM999 999 999 999')) || ' so‘m',
    to_char(now(), 'HH24:MI'), -floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  );
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.withdraw_funds(numeric, text) from public;
grant execute on function public.withdraw_funds(numeric, text) to authenticated;

-- 4 -------------------------------------------------------------------------
drop policy if exists seller_payouts_own_write on public.seller_payouts;
drop policy if exists seller_payouts_own_insert on public.seller_payouts;
create policy seller_payouts_own_insert on public.seller_payouts
  for insert to authenticated with check (seller_id = auth.uid() and public.is_seller());

create or replace function public.seller_payout_guard()
returns trigger language plpgsql set search_path = public as $$
declare v jsonb;
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op <> 'INSERT' then
    raise exception 'Pul yechish so‘rovini o‘zgartirib bo‘lmaydi';
  end if;
  perform pg_advisory_xact_lock(hashtext('payout:' || new.seller_id::text));
  v := public.seller_wallet();
  if new.amount is null or new.amount <= 0
     or new.amount > (v->>'earned')::numeric - (v->>'withdrawn')::numeric then
    raise exception 'Hamyonda yetarli mablag'' yo''q';
  end if;
  new.status := 'pending';
  new.reviewed_at := null;
  new.reviewed_by := null;
  new.reject_reason := null;
  return new;
end $$;
drop trigger if exists seller_payouts_guard on public.seller_payouts;
create trigger seller_payouts_guard before insert or update or delete on public.seller_payouts
  for each row execute function public.seller_payout_guard();

-- 5 -------------------------------------------------------------------------
drop policy if exists seller_reviews_own_write on public.seller_reviews;
drop policy if exists seller_reviews_own_update on public.seller_reviews;
create policy seller_reviews_own_update on public.seller_reviews
  for update to authenticated
  using (seller_id = auth.uid() and public.is_seller())
  with check (seller_id = auth.uid() and public.is_seller());

-- 6 -------------------------------------------------------------------------
create or replace function public.catalog_items_identity_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then return new; end if;
  if new.kind is distinct from old.kind or new.id is distinct from old.id
     or new.owner_id is distinct from old.owner_id then
    raise exception 'E’lon turini yoki egasini o‘zgartirib bo‘lmaydi';
  end if;
  return new;
end $$;
drop trigger if exists catalog_items_a_identity_guard on public.catalog_items;
create trigger catalog_items_a_identity_guard before update on public.catalog_items
  for each row execute function public.catalog_items_identity_guard();

-- 7 -------------------------------------------------------------------------
create or replace function public.cert_to_customer()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
  s public.seminars;
  v_name text;
begin
  if new.state is distinct from 'done' then return new; end if;
  if tg_op = 'UPDATE' and old.state = 'done' then return new; end if;
  if new.seminar_id is null then return new; end if;
  select r.customer_id into v_user from public.registrations r
   where r.id = regexp_replace(new.id, '^cert-', '')
     and r.seminar_id = new.seminar_id
     and r.organizer_id = new.organizer_id;
  if v_user is null then return new; end if;
  select * into s from public.seminars where id = new.seminar_id and organizer_id = new.organizer_id;
  if s.id is null then return new; end if;
  select nullif(public.display_name(p.name, p.full_name, p.email), '') into v_name from public.profiles p where p.id = v_user;
  insert into public.customer_certificates (user_id, course_id, title, issued_at, file_url,
                                            kind, hours, cme, format, place, speaker, holder_name)
  values (v_user, 'seminar:' || new.seminar_id, coalesce(nullif(new.seminar_title, ''), 'Seminar sertifikati'),
          public.tashkent_today(), '',
          'seminar',
          nullif(public.seminar_num(s.form->>'cmeHours'), 0),
          nullif(public.seminar_num(s.form->>'cmePoints'), 0),
          nullif(s.format, ''), nullif(s.place, ''), nullif(s.speaker, ''),
          coalesce(v_name, nullif(trim(new.name), '')))
  on conflict (user_id, course_id) do update set
    title = excluded.title, issued_at = excluded.issued_at, kind = excluded.kind,
    hours = excluded.hours, cme = excluded.cme, format = excluded.format, place = excluded.place,
    speaker = excluded.speaker, holder_name = excluded.holder_name;
  return new;
end $$;

-- 8 -------------------------------------------------------------------------
create or replace function public.seller_orders_commission_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then return new; end if;
  new.commission := old.commission;
  new.payout := old.payout;
  -- '[demo:' belgisi buyurtmani admin ko'rinishidan yashirardi
  if coalesce(new.note, '') like '%[demo:%' and coalesce(old.note, '') not like '%[demo:%' then
    new.note := old.note;
  end if;
  return new;
end $$;
drop trigger if exists seller_orders_0_commission_guard on public.seller_orders;
create trigger seller_orders_0_commission_guard before update on public.seller_orders
  for each row execute function public.seller_orders_commission_guard();

-- 9 -------------------------------------------------------------------------
create or replace function public.profile_test_flag_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then new.is_test := false; else new.is_test := old.is_test; end if;
  return new;
end $$;
drop trigger if exists profiles_test_flag_guard on public.profiles;
create trigger profiles_test_flag_guard before insert or update on public.profiles
  for each row execute function public.profile_test_flag_guard();

-- 10 ------------------------------------------------------------------------
drop policy if exists messages_owner on public.support_messages;
drop policy if exists messages_owner_read on public.support_messages;
drop policy if exists messages_owner_insert on public.support_messages;
create policy messages_owner_read on public.support_messages
  for select to authenticated using (organizer_id = auth.uid() or author_id = auth.uid());
create policy messages_owner_insert on public.support_messages
  for insert to authenticated with check (author_id = auth.uid() and organizer_id = auth.uid());

-- 11 ------------------------------------------------------------------------
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array[
         'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
         'application/pdf', 'video/mp4',
         'application/msword',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/vnd.ms-excel',
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
       ]
 where id = 'seller-media';

-- 12 ------------------------------------------------------------------------
-- GoTrue created_by belgisini qatorni qo‘shgandan keyin, o‘sha tranzaksiya ichida yozadi.
-- Shuning uchun tekshiruv tranzaksiya oxirida (deferred) qilinadi: server ochgan hisob o‘tadi,
-- ommaviy parol bilan ro‘yxatdan o‘tish esa rad etiladi.
drop trigger if exists auth_users_reserved_email on auth.users;
drop function if exists public.reserved_email_guard();
create or replace function public.reserved_email_guard_commit()
returns trigger language plpgsql security definer set search_path = public as $$
declare cur auth.users;
begin
  select * into cur from auth.users where id = new.id;
  if found
     and lower(coalesce(cur.email, '')) ~ '@(phone|telegram)\.stomahub\.uz$'
     and coalesce(cur.raw_app_meta_data->>'created_by', '') <> 'server' then
    raise exception 'Bu email manzilini ishlatib bo‘lmaydi';
  end if;
  return null;
end $$;
drop trigger if exists auth_users_reserved_email_commit on auth.users;
create constraint trigger auth_users_reserved_email_commit after insert or update of email on auth.users
  deferrable initially deferred
  for each row execute function public.reserved_email_guard_commit();

-- 13 ------------------------------------------------------------------------
update auth.users
   set banned_until = 'infinity'
 where id = '11111111-1111-4111-8111-111111111111'
   and email = 'organizer@stomahub.uz';
