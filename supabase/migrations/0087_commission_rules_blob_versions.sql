-- 0087: komissiya qoidalari — yagona manba (arxitektura, 2026-12-22).
-- Bir marta ishga tushiriladi; qayta ishga tushirsa ham xato bermaydi.
--
-- Oldin 12% kod va bazada ~10 joyda qotib qolgan edi, seller_orders esa 12% dan boshqa
-- foizni CHECK bilan taqiqlardi. Endi:
--   1. public.commission_rules — admin boshqaradigan qoidalar (scope: product | seminar,
--      kategoriya, foiz, amal qilish muddati, ustuvorlik).
--   2. public.commission_rate_for(scope, category, at) — qaysi foiz qo'llanishini yagona joyda hal qiladi.
--   3. seller_order_items.commission_rate — har bir qator o'z kategoriyasining foizini saqlaydi;
--      seller_orders.commission_rate = qatorlarning summaga qarab o'rtacha foizi. commission/payout
--      generated ustunlari, escrow va admin hisobotlari shu ustunni o'qiydi — ular o'zgarmaydi.
--   4. payments.commission_rate — har bir seminar to'lovi o'z foizini saqlaydi (eski to'lovlar 12%).
--   5. payments.settled_via — pul kimda: 'organizer' (ishtirokchi tashkilotchiga to'g'ridan-to'g'ri
--      to'lagan, tashkilotchi tasdiqlagan) yoki 'platform' (Click/Payme orqali platformaga tushgan).
--      organizer_wallet endi faqat platformaga tushgan pulni yechib olish mumkin deb hisoblaydi;
--      tashkilotchiga to'g'ridan-to'g'ri tushgan puldan esa komissiya qarzi hisoblanadi.
--   6. notify_seminar_sale va admin_money saqlangan foizni ishlatadi.
--
-- Mavjud buyurtma va to'lovlarning foizi o'zgarmaydi (12%). Yangi foizlar faqat yangi yozuvlarga.

-- 1 -------------------------------------------------------------------------
create table if not exists public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  scope text not null check (scope in ('product', 'seminar')),
  category text,
  rate numeric(6,4) not null check (rate >= 0 and rate <= 0.5),
  priority integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint commission_rules_window check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists commission_rules_lookup_idx on public.commission_rules (scope, active, priority desc);

alter table public.commission_rules enable row level security;
drop policy if exists commission_rules_read on public.commission_rules;
create policy commission_rules_read on public.commission_rules
  for select to authenticated using (true);
drop policy if exists commission_rules_admin_write on public.commission_rules;
create policy commission_rules_admin_write on public.commission_rules
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.commission_rules to authenticated;
grant insert, update, delete on public.commission_rules to authenticated;

create or replace function public.commission_rules_touch()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.category := nullif(trim(coalesce(new.category, '')), '');
  return new;
end $$;
drop trigger if exists commission_rules_touch on public.commission_rules;
create trigger commission_rules_touch before insert or update on public.commission_rules
  for each row execute function public.commission_rules_touch();

-- Boshlang'ich qoidalar (Ibrohim tanlagan model, 2026-12-22). Admin panelda o'zgartiriladi.
-- Ishga tushirish chegirmasi (hammaga 5%) muddati belgilanmaguncha o'chiq turadi.
insert into public.commission_rules (code, scope, category, rate, priority, active, note) values
  ('product-default',  'product', null,                    0.12, 0,   true,  'Sotuvchilar: umumiy'),
  ('seminar-default',  'seminar', null,                    0.09, 0,   true,  'Seminar tashkilotchilari: har bir ro''yxatdan'),
  ('product-jihoz',    'product', 'Stomatologik jihozlar', 0.07, 10,  true,  'Qimmat jihozlar'),
  ('product-uskuna',   'product', 'Uskunalar',             0.07, 10,  true,  'Qimmat jihozlar'),
  ('launch-product',   'product', null,                    0.05, 100, false, 'Ishga tushirish: hammaga 5% (muddatini belgilang)'),
  ('launch-seminar',   'seminar', null,                    0.05, 100, false, 'Ishga tushirish: hammaga 5% (muddatini belgilang)')
on conflict (code) do nothing;

-- 2 -------------------------------------------------------------------------
-- Eng yuqori ustuvorlik, keyin kategoriyali qoida umumiysidan ustun. Qoida topilmasa — eski 12%.
create or replace function public.commission_rate_for(p_scope text, p_category text default null, p_at timestamptz default now())
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((
    select r.rate
      from public.commission_rules r
     where r.active
       and r.scope = p_scope
       and (r.starts_at is null or r.starts_at <= p_at)
       and (r.ends_at is null or r.ends_at > p_at)
       and (r.category is null or lower(r.category) = lower(trim(coalesce(p_category, ''))))
     order by r.priority desc, (r.category is not null) desc, r.updated_at desc
     limit 1
  ), 0.12)
$$;
revoke all on function public.commission_rate_for(text, text, timestamptz) from public;
grant execute on function public.commission_rate_for(text, text, timestamptz) to anon, authenticated;

-- 3 -------------------------------------------------------------------------
alter table public.seller_order_items add column if not exists commission_rate numeric(6,4);
update public.seller_order_items i
   set commission_rate = coalesce(o.commission_rate, 0.12)
  from public.seller_orders o
 where o.id = i.order_id and i.commission_rate is null;

-- Generated ustunlar commission_rate ga bog'liq: turini o'zgartirish uchun vaqtincha olib tashlanadi
-- (saqlangan qiymatlar shu foiz bilan qayta hisoblanadi, ma'lumot o'zgarmaydi).
alter table public.seller_orders drop column if exists commission;
alter table public.seller_orders drop column if exists payout;
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.seller_orders'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%commission_rate%'
  loop
    execute format('alter table public.seller_orders drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.seller_orders alter column commission_rate type numeric(7,6);
alter table public.seller_orders alter column commission_rate set default public.commission_rate_for('product');
alter table public.seller_orders add constraint seller_orders_commission_rate_range
  check (commission_rate >= 0 and commission_rate <= 0.5);
alter table public.seller_orders add column commission numeric(14,0) generated always as (
  case when status = 'bekor_qilindi' then 0
       else round(greatest(subtotal - discount_amount, 0) * commission_rate) end
) stored;
alter table public.seller_orders add column payout numeric(14,0) generated always as (
  case when status = 'bekor_qilindi' then 0
       else greatest(subtotal - discount_amount, 0) - round(greatest(subtotal - discount_amount, 0) * commission_rate) + delivery_fee end
) stored;

-- Qator qo'shilganda: mahsulot kategoriyasiga qarab foiz (faqat definer funksiyalar yoki admin qo'sha oladi,
-- 0042 seller_order_items_a_guard). Admin aniq foiz bersa, o'shani saqlaydi.
create or replace function public.seller_order_items_commission()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_cat text;
begin
  if new.commission_rate is null then
    select p.category into v_cat from public.seller_products p where p.id = new.product_id;
    new.commission_rate := public.commission_rate_for('product', v_cat);
  end if;
  return new;
end $$;
drop trigger if exists seller_order_items_b_commission on public.seller_order_items;
create trigger seller_order_items_b_commission before insert on public.seller_order_items
  for each row execute function public.seller_order_items_commission();

-- Buyurtma foizi = qatorlar foizining summaga qarab o'rtachasi. Yopilgan buyurtmaga tegilmaydi.
create or replace function public.seller_order_items_blend()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_order uuid := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
begin
  update public.seller_orders o
     set commission_rate = coalesce((
           select round(sum(i.total * i.commission_rate) / nullif(sum(i.total), 0), 6)
             from public.seller_order_items i
            where i.order_id = v_order and i.commission_rate is not null
         ), o.commission_rate)
   where o.id = v_order
     and o.status not in ('yetkazildi', 'bekor_qilindi')
     and coalesce(o.payment_status, '') not in ('released', 'refunded', 'refund_pending');
  return null;
end $$;
drop trigger if exists seller_order_items_c_blend on public.seller_order_items;
create trigger seller_order_items_c_blend after insert or update or delete on public.seller_order_items
  for each row execute function public.seller_order_items_blend();

-- 4 -------------------------------------------------------------------------
alter table public.payments add column if not exists commission_rate numeric(7,6);
update public.payments set commission_rate = 0.12 where commission_rate is null;
alter table public.payments alter column commission_rate set default public.commission_rate_for('seminar');
alter table public.payments alter column commission_rate set not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payments_commission_rate_range') then
    alter table public.payments add constraint payments_commission_rate_range
      check (commission_rate >= 0 and commission_rate <= 0.5);
  end if;
end $$;

-- 5 -------------------------------------------------------------------------
-- Hozircha seminar puli Click/Payme orqali o'tmaydi: register_sale 'wait' yozadi, tashkilotchi
-- pulni o'zi olib confirm_registration_payment bilan tasdiqlaydi. Demak mavjud to'lovlarning hammasi
-- tashkilotchida. Onlayn seminar to'lovi qo'shilganda u 'platform' yozadi.
alter table public.payments add column if not exists settled_via text not null default 'organizer';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payments_settled_via_check') then
    alter table public.payments add constraint payments_settled_via_check
      check (settled_via in ('organizer', 'platform'));
  end if;
end $$;

create or replace function public.organizer_wallet(p_org uuid)
returns table (hold numeric, available numeric, transferred numeric)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hold numeric := 0;
  v_ready numeric := 0;
  v_out numeric := 0;
begin
  if auth.uid() is distinct from p_org and coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    raise exception 'ruxsat yo‘q';
  end if;
  -- Faqat platformaga tushgan pul yechib olinadi; seminar o'tkazilgach ochiladi.
  select coalesce(sum(x.net) filter (where x.ready), 0), coalesce(sum(x.net) filter (where not x.ready), 0)
    into v_ready, v_hold
    from (
      select coalesce(p.sum, 0) - round(coalesce(p.sum, 0) * p.commission_rate) as net,
             coalesce(s.held or s.status = 'yakunlangan', false) as ready
        from public.payments p
        left join public.seminars s on s.id = p.seminar_id
       where p.organizer_id = p_org and p.state = 'ok' and p.settled_via = 'platform'
    ) x;
  select coalesce(sum(amount), 0) into v_out
    from public.wallet_transactions
   where organizer_id = p_org and kind = 'withdraw';
  hold := v_hold;
  available := greatest(0, v_ready - v_out);
  transferred := v_out;
  return next;
end $$;
revoke all on function public.organizer_wallet(uuid) from public;
grant execute on function public.organizer_wallet(uuid) to authenticated;

-- Tashkilotchiga to'g'ridan-to'g'ri tushgan puldan platformaga qarz (komissiya).
create or replace function public.organizer_commission_due(p_org uuid)
returns numeric language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is distinct from p_org and coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    raise exception 'ruxsat yo‘q';
  end if;
  return coalesce((
    select sum(round(coalesce(p.sum, 0) * p.commission_rate))
      from public.payments p
     where p.organizer_id = p_org and p.state = 'ok' and p.settled_via = 'organizer'
  ), 0);
end $$;
revoke all on function public.organizer_commission_due(uuid) from public;
grant execute on function public.organizer_commission_due(uuid) to authenticated;

-- 6 -------------------------------------------------------------------------
create or replace function public.notify_seminar_sale()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_fee numeric;
  v_pct text;
begin
  if new.state is distinct from 'ok' then return new; end if;
  v_fee := round(coalesce(new.sum, 0) * new.commission_rate);
  v_pct := trim(to_char(round(new.commission_rate * 100, 1), 'FM990.9')) ;
  v_pct := regexp_replace(v_pct, '\.$', '');
  if new.customer_id is not null then
    insert into public.customer_notifications (user_id, kind, title, body, link)
    values (
      new.customer_id, 'seminar', 'Seminar to''lovi qabul qilindi',
      coalesce(new.seminar_title, 'Seminar') || ' · ' || trim(to_char(coalesce(new.sum, 0), 'FM999 999 999 999')) || ' so''m',
      '/profil/seminarlar'
    );
  end if;
  if new.organizer_id is not null then
    insert into public.customer_notifications (user_id, kind, title, body, link)
    values (
      new.organizer_id, 'seminar', 'Yangi ishtirokchi',
      coalesce(new.who, 'Ishtirokchi') || ' · ' || trim(to_char(coalesce(new.sum, 0), 'FM999 999 999 999')) || ' so''m, platforma komissiyasi '
        || v_pct || '% (' || trim(to_char(v_fee, 'FM999 999 999 990')) || ' so''m)',
      '/tashkilotchi/ishtirokchilar'
    );
  end if;
  return new;
end $$;

-- 7 -------------------------------------------------------------------------
-- user_blobs: optimistik versiya. Oldin ikki qurilmadan saqlash bir-birini jimgina o'chirardi.
-- Endi save_user_blob(kind, payload, base_version) faqat versiya mos kelsa yozadi; aks holda
-- serverdagi yangi holatni qaytaradi va mijoz uni o'z o'zgarishlari bilan birlashtirib qayta yuboradi.
alter table public.user_blobs add column if not exists version bigint not null default 1;

create or replace function public.save_user_blob(p_kind text, p_payload jsonb, p_base_version bigint default 0)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.user_blobs%rowtype;
begin
  if v_uid is null then raise exception 'Kirish kerak'; end if;
  if coalesce(trim(p_kind), '') = '' or length(p_kind) > 64 then raise exception 'Noto‘g‘ri tur'; end if;
  if p_payload is null then raise exception 'Bo‘sh ma’lumot'; end if;

  select * into v_row from public.user_blobs where user_id = v_uid and kind = p_kind for update;
  if not found then
    insert into public.user_blobs (user_id, kind, payload, updated_at, version)
    values (v_uid, p_kind, p_payload, now(), 1)
    on conflict (user_id, kind) do nothing;
    if found then
      return jsonb_build_object('ok', true, 'version', 1);
    end if;
    select * into v_row from public.user_blobs where user_id = v_uid and kind = p_kind for update;
  end if;

  if v_row.version is distinct from coalesce(p_base_version, 0) then
    return jsonb_build_object('ok', false, 'conflict', true, 'version', v_row.version, 'payload', v_row.payload);
  end if;

  update public.user_blobs
     set payload = p_payload, updated_at = now(), version = v_row.version + 1
   where user_id = v_uid and kind = p_kind;
  return jsonb_build_object('ok', true, 'version', v_row.version + 1);
end $$;
revoke all on function public.save_user_blob(text, jsonb, bigint) from public, anon;
grant execute on function public.save_user_blob(text, jsonb, bigint) to authenticated;

-- Eski mijoz (to'g'ridan-to'g'ri upsert) ham versiyani oshirsin, aks holda yangi mijoz uning
-- yozganini ko'rmay ustidan yozib yuborardi.
create or replace function public.user_blobs_bump_version()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.version is not distinct from old.version then
    new.version := old.version + 1;
  end if;
  return new;
end $$;
drop trigger if exists user_blobs_bump_version on public.user_blobs;
create trigger user_blobs_bump_version before update on public.user_blobs
  for each row execute function public.user_blobs_bump_version();

-- 6b ------------------------------------------------------------------------
-- admin_money: 0080 bilan bir xil; seminar tushumi/komissiyasi to'lovlardan, foiz qoidalardan.
create or replace function public.admin_money(p_from timestamptz, p_to timestamptz, p_exclude_test boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_from timestamptz := coalesce(p_from, date_trunc('month', now()));
  v_to timestamptz := coalesce(p_to, now());
  -- 0087: ko'rsatiladigan foiz = hozirgi umumiy mahsulot qoidasi (buyurtmalar o'z foizini saqlaydi)
  v_pct numeric := round(public.commission_rate_for('product') * 100, 2);
  v jsonb;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  with allo as (
    select x.*, public.order_is_demo(x) as demo, coalesce(x.payment_method, '') in ('cash', 'naqd') as is_cash,
           greatest(x.subtotal - coalesce(x.discount_amount, 0), 0) as net,
           (x.status = 'yetkazildi' and coalesce(x.payment_status, '') not in ('refunded', 'refund_pending', 'failed')) as earned
      from public.seller_orders x
     where not (coalesce(p_exclude_test, false) and public.order_is_test(x))
  ), o as (select * from allo where created_at between v_from and v_to),
  led as (select l.* from public.seller_payout_ledger l join allo a on a.id = l.order_id and not a.demo),
  -- 0087: seminar tushumi va komissiyasi to'lovning o'zidan (to'langan summa va saqlangan foiz)
  sem as (
    select p.id, coalesce(p.sum, 0) as price, round(coalesce(p.sum, 0) * p.commission_rate) as commission
      from public.payments p
     where p.state = 'ok' and p.created_at between v_from and v_to
  ),
  -- naqd: yetkazilgan buyurtma = pul olingan, shuning uchun "kutilmoqda" emas
  cp as (select * from allo where is_cash and not demo and status not in ('bekor_qilindi', 'yetkazildi')
           and coalesce(payment_status, 'pending') not in ('paid', 'released', 'refunded', 'refund_pending')),
  cpaid as (select * from allo where is_cash and not demo
              and (coalesce(payment_status, '') in ('paid', 'released') or earned))
  select jsonb_build_object(
    'orders_count', (select count(*) from o),
    'orders_delivered', (select count(*) from o where earned and not demo),
    'orders_in_progress', (select count(*) from o where status not in ('yetkazildi', 'bekor_qilindi') and not demo),
    'orders_cancelled', (select count(*) from o where status = 'bekor_qilindi'),
    'orders_demo', (select count(*) from o where demo),
    'turnover', coalesce((select sum(subtotal) from o where earned and not demo), 0),
    'turnover_delivered', coalesce((select sum(subtotal) from o where earned and not demo), 0),
    'turnover_in_progress', coalesce((select sum(subtotal) from o where status not in ('yetkazildi', 'bekor_qilindi') and not demo), 0),
    'commission', coalesce((select sum(commission) from o where earned and not demo), 0),
    'commission_online', coalesce((select sum(commission) from o where earned and not demo and not is_cash), 0),
    'commission_cash', coalesce((select sum(commission) from o where earned and not demo and is_cash), 0),
    'commission_all', coalesce((select sum(commission) from allo where earned and not demo), 0),
    'net', coalesce((select sum(payout) from o where earned and not demo), 0),
    'demo_sum', coalesce((select sum(subtotal) from o where demo), 0),
    'escrow', coalesce((select sum(net + coalesce(delivery_fee, 0)) from allo where not is_cash and not demo and payment_status in ('paid', 'held')), 0),
    'escrow_orders', (select count(*) from allo where not is_cash and not demo and payment_status in ('paid', 'held')),
    'released', coalesce((select sum(gross) from led), 0),
    'released_orders', (select count(*) from led),
    'refund_pending', coalesce((select sum(net + coalesce(delivery_fee, 0)) from allo where not demo and payment_status = 'refund_pending'), 0),
    'refund_pending_orders', (select count(*) from allo where not demo and payment_status = 'refund_pending'),
    'disputes_open', (select count(*) from allo where not demo and dispute_status = 'open'),
    'online_unpaid_orders', (select count(*) from allo where not is_cash and not demo and payment_status = 'pending' and status <> 'bekor_qilindi'),
    'cash_pending', coalesce((select sum(net + coalesce(delivery_fee, 0)) from cp), 0),
    'cash_pending_orders', (select count(*) from cp),
    'cash_paid', coalesce((select sum(net + coalesce(delivery_fee, 0)) from cpaid), 0),
    'cash_paid_orders', (select count(*) from cpaid),
    'seller_earned', coalesce((select sum(amount) from led), 0),
    'payouts_paid', coalesce((select sum(paid_amount) from led), 0)
                  + coalesce((select sum(amount) from public.seller_payouts where status = 'tolandi' and not ledger_allocated), 0),
    'payouts_requested', coalesce((select sum(amount) from public.seller_payouts where status = 'kutilmoqda'), 0),
    'seminar_revenue', coalesce((select sum(price) from sem), 0),
    'seminar_paid_count', (select count(*) from sem),
    'seminar_commission', coalesce((select sum(commission) from sem), 0),
    'commission_pct', v_pct,
    'exclude_test', coalesce(p_exclude_test, false),
    'by_method', coalesce((select jsonb_agg(jsonb_build_object('method', m, 'count', c, 'sum', s, 'cancelled', cc, 'demo', dc) order by c desc)
      from (select coalesce(nullif(payment_method, ''), 'boshqa') m, count(*)::int c,
                   coalesce(sum(subtotal) filter (where earned and not demo), 0) s,
                   count(*) filter (where status = 'bekor_qilindi')::int cc, count(*) filter (where demo)::int dc
              from o group by 1) q), '[]'::jsonb)
  ) into v;
  v := v || jsonb_build_object('seller_payable', greatest(0, coalesce((select sum(amount - paid_amount) from public.seller_payout_ledger where status = 'kutilmoqda'), 0)));
  return v;
end $$;
revoke all on function public.admin_money(timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.admin_money(timestamptz, timestamptz, boolean) to authenticated;

notify pgrst, 'reload schema';
