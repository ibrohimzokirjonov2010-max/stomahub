-- 0085: promo-kod muddati serverda ham tekshiriladi.
-- Avval muddat (from_label / to_label) faqat sayt tomonida hisoblanardi: muddati o‘tgan kodni
-- to‘g‘ridan-to‘g‘ri check_promo / register_sale orqali ishlatish mumkin edi.
-- Yorliqlar matn ("24-noy 2026", "24-noyabr, 2026", "2026-11-24", yilsiz "24-noy"),
-- shuning uchun src/organizer/status.js dagi promoLabelIso / promoRange bilan bir xil o‘qiymiz.

create or replace function public.promo_label_iso(p_label text, p_fallback_year int default null)
returns date
language plpgsql immutable set search_path = public as $$
declare
  s text := lower(trim(coalesce(p_label, '')));
  m text[];
  w text;
  mi int := 0;
  y int;
  full_names text[] := array['yanvar','fevral','mart','aprel','may','iyun','iyul','avgust','sentyabr','oktyabr','noyabr','dekabr'];
  short_names text[] := array['yan','fev','mar','apr','may','iyn','iyl','avg','sen','okt','noy','dek'];
begin
  if s ~ '^\d{4}-\d{2}-\d{2}$' then
    begin return s::date; exception when others then return null; end;
  end if;
  m := regexp_match(s, '^(\d{1,2})-([^\s,]+)[\s,]*(\d{4})?$');
  if m is null then return null; end if;
  w := regexp_replace(m[2], '[ʻ''’‘]', '', 'g');
  -- iyun / iyul birinchi uch harfi bir xil: avval to‘liq nomning 4 harfini solishtiramiz
  for k in 1..12 loop
    if length(w) >= 4 and left(w, 4) = left(full_names[k], 4) then mi := k; exit; end if;
  end loop;
  if mi = 0 then
    for k in 1..12 loop
      if left(w, 3) = short_names[k] or left(w, 3) = left(full_names[k], 3) then mi := k; exit; end if;
    end loop;
  end if;
  y := coalesce(nullif(m[3], '')::int, p_fallback_year);
  if mi = 0 or y is null then return null; end if;
  begin return make_date(y, mi, m[1]::int); exception when others then return null; end;
end $$;

-- Bugun (Toshkent) promo amal qiladimi: tugash sanasi o‘tmagan va boshlanish sanasi kelgan.
-- Sanasiz kod — muddatsiz.
create or replace function public.promo_window_ok(p_from text, p_to text, p_today date default null)
returns boolean
language plpgsql stable set search_path = public as $$
declare
  v_today date := coalesce(p_today, (now() at time zone 'Asia/Tashkent')::date);
  v_to date := public.promo_label_iso(p_to);
  v_from date := public.promo_label_iso(p_from, case when v_to is null then null else extract(year from v_to)::int end);
begin
  if v_from is not null and v_to is not null and coalesce(p_from, '') !~ '\d{4}' and v_from > v_to then
    v_from := v_from - interval '1 year';
  end if;
  if v_to is not null and v_to < v_today then return false; end if;
  if v_from is not null and v_from > v_today then return false; end if;
  return true;
end $$;

revoke all on function public.promo_label_iso(text, int) from public;
revoke all on function public.promo_window_ok(text, text, date) from public;
grant execute on function public.promo_label_iso(text, int) to anon, authenticated;
grant execute on function public.promo_window_ok(text, text, date) to anon, authenticated;

-- check_promo: muddat sharti qo‘shildi (qolgani 0045/0060 dagidek)
CREATE OR REPLACE FUNCTION public.check_promo(p_seminar_id text, p_code text, p_amount numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sem public.seminars%rowtype;
  v_promo public.promo_codes%rowtype;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_amount numeric := least(greatest(coalesce(p_amount, 0), 0), 50000000);
  v_discount numeric := 0;
begin
  if v_code = '' then return jsonb_build_object('ok', false, 'error', 'Promokodni kiriting'); end if;
  if length(v_code) > 64 then return jsonb_build_object('ok', false, 'error', 'Promokod topilmadi yoki muddati o‘tgan'); end if;
  select * into v_sem from public.seminars
   where id = p_seminar_id and published and status <> 'qoralama' and not hidden and not coalesce(is_test, false);
  if not found then return jsonb_build_object('ok', false, 'error', 'Seminar topilmadi'); end if;
  -- register_for_seminar (0032) bilan bir xil qoida
  select * into v_promo from public.promo_codes
   where upper(code) = v_code and status = 'faol' and organizer_id = v_sem.organizer_id
     and (seminar_id is null or seminar_id = 'all' or seminar_id = v_sem.id)
     and (limit_n = 0 or used < limit_n)
      and public.promo_window_ok(from_label, to_label)
   order by case when seminar_id = v_sem.id then 0 else 1 end
   limit 1;
  if not found then return jsonb_build_object('ok', false, 'error', 'Promokod topilmadi yoki muddati o‘tgan'); end if;
  if v_promo.kind = 'summa' then v_discount := least(v_amount, v_promo.value);
  else v_discount := round(v_amount * v_promo.value / 100.0); end if;
  -- Faqat natija: kodlar ro‘yxati, limit, ishlatilgan soni qaytarilmaydi
  return jsonb_build_object('ok', true, 'code', v_code, 'kind', v_promo.kind, 'value', v_promo.value, 'discount', v_discount);
end $function$;

-- check_promo_ticket: muddat sharti qo‘shildi (qolgani 0045/0060 dagidek)
CREATE OR REPLACE FUNCTION public.check_promo_ticket(p_seminar_id text, p_ticket_id text, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sem public.seminars%rowtype;
  v_ticket public.tickets%rowtype;
  v_promo public.promo_codes%rowtype;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_amount numeric := 0;
  v_early numeric := 0;
  v_early_until text := '';
  v_today text := to_char(now() at time zone 'Asia/Tashkent', 'YYYY-MM-DD');
  v_discount numeric := 0;
begin
  if v_code = '' then return jsonb_build_object('ok', false, 'error', 'Promokodni kiriting'); end if;
  if length(v_code) > 64 then return jsonb_build_object('ok', false, 'error', 'Promokod topilmadi yoki muddati o‘tgan'); end if;
  select * into v_sem from public.seminars
   where id = p_seminar_id and published and status <> 'qoralama' and not hidden and not coalesce(is_test, false);
  if not found then return jsonb_build_object('ok', false, 'error', 'Seminar topilmadi'); end if;
  select * into v_ticket from public.tickets where id = p_ticket_id and seminar_id = v_sem.id and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'Chipta turi topilmadi'); end if;
  v_amount := greatest(coalesce(v_ticket.price, 0), 0);
  select coalesce(nullif(x->>'earlyPrice', '')::numeric, 0), coalesce(x->>'earlyUntil', '')
    into v_early, v_early_until
    from jsonb_array_elements(case when jsonb_typeof(v_sem.form->'tickets') = 'array' then v_sem.form->'tickets' else '[]'::jsonb end) x
   where x->>'id' = v_ticket.id limit 1;
  if coalesce(v_early, 0) > 0 and coalesce(v_early_until, '') <> '' and v_today <= v_early_until and v_early < v_amount then
    v_amount := v_early;
  end if;
  if v_amount <= 0 then return jsonb_build_object('ok', false, 'error', 'Bepul chiptaga promokod qo‘llanmaydi'); end if;
  select * into v_promo from public.promo_codes
   where upper(code) = v_code and status = 'faol' and organizer_id = v_sem.organizer_id
     and (seminar_id is null or seminar_id = 'all' or seminar_id = v_sem.id)
     and (limit_n = 0 or used < limit_n)
      and public.promo_window_ok(from_label, to_label)
   order by case when seminar_id = v_sem.id then 0 else 1 end
   limit 1;
  if not found then return jsonb_build_object('ok', false, 'error', 'Promokod topilmadi yoki muddati o‘tgan'); end if;
  if v_promo.value <= 0 or (v_promo.kind = 'foiz' and v_promo.value > 100) then
    return jsonb_build_object('ok', false, 'error', 'Promokod noto‘g‘ri sozlangan');
  end if;
  if v_promo.kind = 'summa' then
    if v_promo.value > v_amount then
      return jsonb_build_object('ok', false, 'error', 'Promokod chegirmasi chipta narxidan katta');
    end if;
    v_discount := v_promo.value;
  else
    v_discount := round(v_amount * v_promo.value / 100.0);
  end if;
  return jsonb_build_object('ok', true, 'code', v_code, 'kind', v_promo.kind, 'value', v_promo.value,
                            'amount', v_amount, 'discount', v_discount, 'total', greatest(0, v_amount - v_discount));
end $function$;

-- register_sale: muddat sharti qo‘shildi (qolgani 0045/0060 dagidek)
CREATE OR REPLACE FUNCTION public.register_sale(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_seminar public.seminars%rowtype;
  v_ticket public.tickets%rowtype;
  v_promo public.promo_codes%rowtype;
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_paid numeric := 0;
  v_code text := '';
  v_id text;
  v_pay_id text;
  v_name text;
  v_ticket_name text;
  v_customer uuid := auth.uid();
  v_when text;
  v_avatar text;
  v_face integer;
  v_has_promo boolean := false;
  v_ticket_ok boolean := false;
  v_pending boolean := false;
  v_early numeric := 0;
  v_early_until text := '';
  v_has_tickets boolean := false;
  v_today text := to_char(now() at time zone 'Asia/Tashkent', 'YYYY-MM-DD');
begin
  if payload is null or coalesce(payload->>'seminarId', '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Seminar tanlanmagan');
  end if;
  v_name := trim(coalesce(payload->>'name', ''));
  if char_length(v_name) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Ismni kiriting');
  end if;

  select * into v_seminar from public.seminars where id = payload->>'seminarId' for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Seminar topilmadi');
  end if;
  if v_seminar.status in ('bekor', 'yakunlangan') or not v_seminar.published or v_seminar.status = 'qoralama'
     or v_seminar.hidden or coalesce(nullif(v_seminar.end_date, ''), v_seminar.start_date, '9999-12-31') < v_today then
    return jsonb_build_object('ok', false, 'error', 'Ro‘yxatdan o‘tish yopiq');
  end if;
  -- 0060: tashkilotchi o‘z seminariga xaridor sifatida yozila olmaydi (do‘kondagi kabi)
  if v_customer is not null and v_customer = v_seminar.organizer_id then
    return jsonb_build_object('ok', false, 'error', 'O‘z seminaringizga ro‘yxatdan o‘ta olmaysiz');
  end if;

  -- 0060: chipta faqat shu seminarning haqiqiy, faol chiptasi bo‘lishi shart.
  -- Prefiks bo‘yicha qidiruv va mijoz yuborgan subtotal ga qaytish olib tashlandi (VIP xatosi).
  select exists (select 1 from public.tickets where seminar_id = v_seminar.id and active) into v_has_tickets;
  v_ticket_name := nullif(trim(coalesce(payload->>'ticket', '')), '');
  select * into v_ticket
  from public.tickets
  where seminar_id = v_seminar.id
    and active
    and (
      (coalesce(payload->>'ticketId', '') <> '' and id = payload->>'ticketId')
      or (coalesce(payload->>'ticketId', '') = '' and v_ticket_name is not null and lower(name) = lower(v_ticket_name))
    )
  order by sort_at
  limit 1
  for update;
  v_ticket_ok := found;

  if not v_ticket_ok then
    if v_has_tickets then
      return jsonb_build_object('ok', false, 'error', 'Chipta turi topilmadi. Sahifani yangilab, chiptani qayta tanlang');
    end if;
    return jsonb_build_object('ok', false, 'error', 'Bu seminar uchun chiptalar hali qo‘shilmagan');
  end if;
  if v_ticket.seats > 0 and v_ticket.sold >= v_ticket.seats then
    return jsonb_build_object('ok', false, 'error', 'Bu chipta turi tugagan');
  end if;
  v_subtotal := greatest(coalesce(v_ticket.price, 0), 0);
  v_ticket_name := v_ticket.name;
  -- Early bird narxi seminars.form->tickets[] da saqlanadi (sahifadagi bilan bir manba)
  select coalesce(nullif(x->>'earlyPrice', '')::numeric, 0), coalesce(x->>'earlyUntil', '')
    into v_early, v_early_until
    from jsonb_array_elements(case when jsonb_typeof(v_seminar.form->'tickets') = 'array' then v_seminar.form->'tickets' else '[]'::jsonb end) x
   where x->>'id' = v_ticket.id
   limit 1;
  if coalesce(v_early, 0) > 0 and coalesce(v_early_until, '') <> '' and v_today <= v_early_until and v_early < v_subtotal then
    v_subtotal := v_early;
  end if;

  v_code := upper(trim(coalesce(payload->>'promoCode', '')));
  if v_code <> '' then
    select * into v_promo
    from public.promo_codes
    where upper(code) = v_code
      and status = 'faol'
      and organizer_id = v_seminar.organizer_id
      and (seminar_id is null or seminar_id = 'all' or seminar_id = v_seminar.id)
      and (limit_n = 0 or used < limit_n)
      and public.promo_window_ok(from_label, to_label)
    order by case when seminar_id = v_seminar.id then 0 when seminar_id = 'all' or seminar_id is null then 1 else 2 end
    limit 1
    for update;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'Promokod topilmadi yoki muddati o‘tgan');
    end if;
    v_has_promo := true;
    if v_promo.value <= 0 or (v_promo.kind = 'foiz' and v_promo.value > 100) then
      return jsonb_build_object('ok', false, 'error', 'Promokod noto‘g‘ri sozlangan');
    end if;
    if v_subtotal <= 0 then
      return jsonb_build_object('ok', false, 'error', 'Bepul chiptaga promokod qo‘llanmaydi');
    end if;
    if v_promo.kind = 'summa' then
      if v_promo.value > v_subtotal then
        return jsonb_build_object('ok', false, 'error', 'Promokod chegirmasi chipta narxidan katta');
      end if;
      v_discount := v_promo.value;
    else
      v_discount := round(v_subtotal * least(v_promo.value, 100) / 100.0);
    end if;
  end if;

  v_paid := greatest(0, v_subtotal - v_discount);
  -- Real to‘lov shlyuzi yo‘q: pullik chipta har doim 'kutilmoqda' bo‘lib yoziladi, tashkilotchi tasdiqlaydi.
  v_pending := v_paid > 0;
  v_id := coalesce(nullif(payload->>'clientId', ''), (floor(extract(epoch from clock_timestamp()) * 1000)::bigint)::text);
  if exists (select 1 from public.registrations where id = v_id) then
    v_id := v_id || floor(random() * 1000)::text;
  end if;
  v_pay_id := 'ST' || to_char(now(), 'YYYY') || '-' || v_id;
  v_when := to_char(now(), 'FMDD') || '-' ||
    (array['yanvar','fevral','mart','aprel','may','iyun','iyul','avgust','sentabr','oktabr','noyabr','dekabr'])[extract(month from now())::int]
    || ' ' || to_char(now(), 'YYYY') || ', ' || to_char(now(), 'HH24:MI');
  v_avatar := coalesce(nullif(payload->>'avatar', ''), '/images/avatar.jpg');
  v_face := (abs(hashtext(v_id)) % 8);

  perform set_config('stomahub.trusted', 'on', true);

  insert into public.registrations (
    id, seminar_id, organizer_id, customer_id, name, clinic, phone, email, ticket, ticket_id,
    pay, registered, city, role, avatar, code, arrived, sort_at
  ) values (
    v_id, v_seminar.id, v_seminar.organizer_id, v_customer, v_name,
    coalesce(nullif(payload->>'clinic', ''), '—'),
    coalesce(payload->>'phone', ''),
    coalesce(payload->>'email', ''),
    v_ticket_name, v_ticket.id,
    case when v_pending then 'wait' else 'paid' end, v_when,
    coalesce(nullif(trim(payload->>'city'), ''), ''),
    coalesce(nullif(trim(payload->>'spec'), ''), ''),
    v_avatar, 'QR-' || v_id, false, -floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  );

  insert into public.payments (
    id, registration_id, seminar_id, organizer_id, customer_id, who, clinic, seminar_title,
    sum, gross, discount, promo, method, state, phone, email, ticket, when_label, avatar, face, sort_at
  ) values (
    v_pay_id, v_id, v_seminar.id, v_seminar.organizer_id, v_customer, v_name,
    coalesce(nullif(payload->>'clinic', ''), '—'),
    v_seminar.title, v_paid, v_subtotal, v_discount,
    case when v_has_promo then v_promo.code else '' end,
    coalesce(nullif(payload->>'method', ''), 'Click'),
    case when v_pending then 'wait' else 'ok' end,
    coalesce(payload->>'phone', ''),
    coalesce(payload->>'email', ''),
    v_ticket_name, v_when, v_avatar, v_face,
    -floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  );

  update public.seminars
  set sold = sold + 1,
      revenue = revenue + case when v_pending then 0 else v_paid end,
      seats = greatest(seats, sold + 1)
  where id = v_seminar.id;

  update public.tickets set sold = sold + 1 where id = v_ticket.id;

  if v_has_promo then
    update public.promo_codes set used = used + 1 where id = v_promo.id;
  end if;

  insert into public.activity_log (id, organizer_id, icon, title, text, time_label, sort_at)
  values (
    'act-' || v_id, v_seminar.organizer_id, 'pay', case when v_pending then 'Yangi ro‘yxat (to‘lov kutilmoqda)' else 'Ro‘yxatdan o‘tdi (bepul)' end,
    v_name || ' — ' || trim(to_char(v_paid, 'FM999 999 999 999')) || ' so‘m',
    to_char(now(), 'HH24:MI'),
    -floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  );

  return jsonb_build_object(
    'ok', true, 'pending', v_pending,
    'gross', v_subtotal,
    'ticketId', v_ticket.id,
    'paid', v_paid,
    'discount', v_discount,
    'promo', case when v_has_promo then v_promo.code else '' end,
    'promoId', case when v_has_promo then v_promo.id else '' end,
    'person', jsonb_build_object(
      'id', v_id,
      'name', v_name,
      'clinic', coalesce(nullif(payload->>'clinic', ''), '—'),
      'phone', coalesce(payload->>'phone', ''),
      'email', coalesce(payload->>'email', ''),
      'ticket', v_ticket_name,
      'pay', case when v_pending then 'wait' else 'paid' end,
      'registered', v_when,
      'city', coalesce(nullif(trim(payload->>'city'), ''), ''),
      'role', coalesce(nullif(trim(payload->>'spec'), ''), ''),
      'avatar', v_avatar,
      'seminarId', v_seminar.id,
      'arrived', false,
      'code', 'QR-' || v_id
    ),
    'payment', jsonb_build_object(
      'id', v_pay_id,
      'who', v_name,
      'clinic', coalesce(nullif(payload->>'clinic', ''), '—'),
      'seminar', v_seminar.title,
      'seminarId', v_seminar.id,
      'sum', v_paid,
      'gross', v_subtotal,
      'discount', v_discount,
      'promo', case when v_has_promo then v_promo.code else '' end,
      'method', coalesce(nullif(payload->>'method', ''), 'Click'),
      'state', case when v_pending then 'wait' else 'ok' end,
      'phone', coalesce(payload->>'phone', ''),
      'email', coalesce(payload->>'email', ''),
      'ticket', v_ticket_name,
      'when', v_when,
      'avatar', v_avatar,
      'face', v_face
    ),
    'seminar', (
      select jsonb_build_object(
        'id', s.id,
        'sold', s.sold,
        'revenue', s.revenue,
        'checked', s.checked,
        'seats', s.seats
      )
      from public.seminars s where s.id = v_seminar.id
    )
  );
exception when others then
  return jsonb_build_object('ok', false, 'error', sqlerrm);
end $function$;

