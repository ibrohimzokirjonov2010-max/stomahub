-- 0080: Admin panel — holatlar va hisoblar bir xil manbadan. NOT APPLIED automatically.
-- Idempotent (faqat CREATE OR REPLACE). Ma’lumotlar o‘zgartirilmaydi: mavjud qatorlar
-- o‘qishda to‘g‘ri talqin qilinadi, triggerlar esa faqat bundan keyingi o‘zgarishlarda ishlaydi.
--
-- 1. admin_review_seller / admin_review_organizer: kutilayotgan ariza (seller_applications) bo‘lsa,
--    tasdiqlash/rad etish admin_review_application orqali o‘tadi — ariza va profil birga yangilanadi.
--    Bloklashda kutilayotgan ariza ham yopiladi. (Avval Sotuvchilar’dan tasdiqlansa ariza
--    Tasdiqlashlar’da "Kutilmoqda" bo‘lib qolardi.)
-- 2. admin_pending_counts: bloklangan profil "kutilmoqda" sanalmaydi (Sotuvchilar tabi bilan bir xil).
-- 3. Hujjatlar soni: profil.seller_docs bo‘sh bo‘lsa — oxirgi arizadagi hujjatlar.
-- 4. Naqd buyurtma yetkazildi = naqd pul olindi: trigger 'held' holatini ham 'paid' qiladi;
--    admin_money yetkazilgan naqd buyurtmani "kutilmoqda" deb sanamaydi. Onlayn oqim o‘zgarmaydi.
-- 5. admin_dashboard: to‘lov usullari (by_method) qaytariladi.
-- 6. Kechikkan buyurtma: holati 48 soatdan beri o‘zgarmagan (yangi/tasdiqlandi/tayyorlanmoqda).
-- 7. Foydalanuvchilar: "Barchasi" = admin_users_total (adminlarsiz); rol — haqiqiy rol
--    (admin / sotuvchi / tashkilotchi), aks holda shifokor/talaba.
-- 8. Moderatsiya: muallif profil ismi, to‘liq ismi, e’lon sellerInfo yoki email’dan.
-- 9. admin_reports: yetkazilgan buyurtmalar va test-profillar bir marta hisoblanadi.

-- 1 ------------------------------------------------------------------------------------------
create or replace function public.admin_review_seller(p_id uuid, p_action text, p_reason text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.profiles%rowtype; v_app uuid;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  select * into r from public.profiles where id = p_id for update;
  if r.id is null then raise exception 'Sotuvchi topilmadi'; end if;
  if p_action not in ('approve', 'reject', 'block') then raise exception 'Noma''lum amal: %', p_action; end if;

  if p_action in ('approve', 'reject') then
    select id into v_app from public.seller_applications
     where user_id = p_id and kind = 'seller' and status = 'pending'
     order by created_at desc limit 1;
    if v_app is not null then
      -- ariza + profil + bildirishnoma bitta joyda
      perform public.admin_review_application(v_app, p_action = 'approve', p_reason);
      return jsonb_build_object('ok', true, 'id', p_id, 'action', p_action, 'application_id', v_app);
    end if;
  end if;

  if p_action = 'approve' then
    update public.profiles set role = 'seller', seller_status = 'approved', verified = true, blocked = false,
      seller_reject_reason = '',
      seller_docs = case when coalesce(jsonb_array_length(seller_docs), 0) > 0 then seller_docs
                         else coalesce((select a.docs from public.seller_applications a
                                         where a.user_id = p_id and a.kind = 'seller'
                                         order by a.created_at desc limit 1), seller_docs) end,
      updated_at = now()
    where id = p_id;
  elsif p_action = 'reject' then
    update public.profiles set seller_status = 'rejected', verified = false,
      seller_reject_reason = left(coalesce(p_reason, ''), 500), updated_at = now()
    where id = p_id;
  else
    update public.profiles set seller_status = 'blocked', blocked = true, verified = false,
      seller_reject_reason = left(coalesce(p_reason, ''), 500), updated_at = now()
    where id = p_id;
    update public.seller_applications set status = 'rejected',
      reject_reason = left(coalesce(nullif(trim(p_reason), ''), 'Bloklangan'), 500),
      reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where user_id = p_id and kind = 'seller' and status = 'pending';
  end if;
  return jsonb_build_object('ok', true, 'id', p_id, 'action', p_action);
end $$;
revoke all on function public.admin_review_seller(uuid, text, text) from public, anon;
grant execute on function public.admin_review_seller(uuid, text, text) to authenticated;

create or replace function public.admin_review_organizer(p_id uuid, p_action text, p_reason text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_app uuid;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  if p_action not in ('approve','reject','block') then raise exception 'Noto‘g‘ri amal'; end if;
  if p_action = 'reject' and length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Rad etish sababini yozing'; end if;
  if p_action in ('approve', 'reject') then
    select id into v_app from public.seller_applications
     where user_id = p_id and kind = 'organizer' and status = 'pending'
     order by created_at desc limit 1;
    if v_app is not null then
      perform public.admin_review_application(v_app, p_action = 'approve', p_reason);
      update public.profiles set verified = (p_action = 'approve'), updated_at = now() where id = p_id;
      return jsonb_build_object('ok', true, 'action', p_action, 'application_id', v_app);
    end if;
  end if;
  update public.profiles set
    org_status = case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'blocked' end,
    verified = (p_action = 'approve'),
    blocked = (p_action = 'block'),
    block_reason = case when p_action = 'block' then trim(p_reason) else block_reason end,
    blocked_at = case when p_action = 'block' then now() else blocked_at end,
    blocked_by = case when p_action = 'block' then auth.uid() else blocked_by end,
    updated_at = now()
  where id = p_id and role = 'organizer';
  if not found then raise exception 'Tashkilotchi topilmadi'; end if;
  if p_action = 'block' then
    update public.seller_applications set status = 'rejected',
      reject_reason = left(coalesce(nullif(trim(p_reason), ''), 'Bloklangan'), 500),
      reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where user_id = p_id and kind = 'organizer' and status = 'pending';
  end if;
  return jsonb_build_object('ok', true, 'action', p_action);
end $$;
grant execute on function public.admin_review_organizer(uuid, text, text) to authenticated;

-- 2 ------------------------------------------------------------------------------------------
create or replace function public.admin_pending_counts()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_s bigint; v_o bigint; v_a bigint; v_p bigint; v_d bigint;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  -- Sotuvchilar/Tashkilotchilar ro‘yxatidagi "Kutilmoqda" bilan bir xil: bloklangan — "Bloklangan" tabida
  select count(*) into v_s from public.profiles
   where coalesce(role,'') <> 'admin' and seller_status = 'pending' and not coalesce(blocked, false);
  select count(*) into v_o from public.profiles
   where coalesce(role,'') <> 'admin' and org_status = 'pending' and not coalesce(blocked, false);
  select count(*) into v_a from public.seller_campaigns where status = 'moderatsiyada';
  select count(*) into v_p from public.seller_products where status = 'review';
  select count(*) into v_d from public.profiles where license_status = 'pending';
  return jsonb_build_object('sellers', v_s, 'organizers', v_o, 'ads', v_a, 'products', v_p,
    'doctors', v_d, 'users', 0, 'seminars', 0, 'total', v_s + v_o + v_a + v_p + v_d);
end $$;
grant execute on function public.admin_pending_counts() to authenticated;

-- 3 ------------------------------------------------------------------------------------------
-- Profil hujjatlari bo‘sh bo‘lsa — sotuvchining oxirgi arizasidagi hujjatlar.
create or replace function public.admin_seller_docs(p_id uuid, p_docs jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when jsonb_typeof(p_docs) = 'array' and jsonb_array_length(p_docs) > 0 then p_docs
              else coalesce((select a.docs from public.seller_applications a
                              where a.user_id = p_id and a.kind = 'seller'
                              order by a.created_at desc limit 1), '[]'::jsonb) end;
$$;
revoke all on function public.admin_seller_docs(uuid, jsonb) from public, anon, authenticated;

create or replace function public.admin_sellers_list(p_tab text default 'all', p_q text default '', p_page int default 1, p_page_size int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := least(50, greatest(1, coalesce(p_page_size, 10)));
  v_q text := lower(trim(coalesce(p_q, '')));
  v jsonb;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  with s as (
    select p.*,
           case when p.role = 'admin' then 'approved'
                when coalesce(p.blocked, false) then 'blocked'
                when coalesce(p.seller_status, 'none') in ('none', '') then 'registered'
                when p.seller_status in ('approved', 'pending', 'registered', 'rejected', 'blocked') then p.seller_status
                else 'registered' end as st,
           coalesce(nullif(p.name, ''), nullif(p.full_name, ''), split_part(p.email, '@', 1)) as d_name
      from public.profiles p
     where coalesce(p.seller_status, 'none') not in ('none', '') or p.role = 'seller'
        or exists (select 1 from public.seller_products sp where sp.seller_id = p.id)
  ), f as (
    select * from s where (p_tab = 'all' or st = p_tab)
      and (v_q = '' or lower(d_name) like '%'||v_q||'%' or lower(coalesce(shop_name, '')) like '%'||v_q||'%'
           or lower(coalesce(email, '')) like '%'||v_q||'%'
           or lower(coalesce(city, '')) like '%'||v_q||'%' or coalesce(phone, '') like '%'||v_q||'%')
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'counts', (select jsonb_build_object('all', count(*),
        'approved', count(*) filter (where st = 'approved'), 'pending', count(*) filter (where st = 'pending'),
        'registered', count(*) filter (where st = 'registered'), 'rejected', count(*) filter (where st = 'rejected'),
        'blocked', count(*) filter (where st = 'blocked')) from s),
    'page', v_page, 'page_size', v_size,
    'rows', coalesce((select jsonb_agg(row_to_json(x)::jsonb) from (
        select f.id, f.d_name as name, f.email, f.shop_name, f.avatar, f.city, f.st as seller_status, f.seller_applied_at, f.created_at,
               f.role = 'admin' as official, public.admin_mask_phone(f.phone) as phone,
               jsonb_array_length(public.admin_seller_docs(f.id, f.seller_docs)) as docs_count,
               (select count(*) from public.seller_products sp where sp.seller_id = f.id) as products_count,
               (select count(*) from public.seller_products sp where sp.seller_id = f.id and sp.status = 'active') as products_active
          from f order by (f.role = 'admin') desc, coalesce(f.seller_applied_at, f.created_at) desc
         limit v_size offset (v_page - 1) * v_size) x), '[]'::jsonb)) into v;
  return v;
end $$;
grant execute on function public.admin_sellers_list(text, text, int, int) to authenticated;

create or replace function public.admin_seller_application(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.profiles%rowtype; v_docs jsonb;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  select * into r from public.profiles where id = p_id;
  if r.id is null then raise exception 'Sotuvchi topilmadi'; end if;
  v_docs := public.admin_seller_docs(r.id, r.seller_docs);
  return jsonb_build_object(
    'id', r.id, 'name', coalesce(nullif(r.name, ''), nullif(r.full_name, ''), split_part(r.email, '@', 1)),
    'phone', r.phone, 'email', r.email, 'shop_name', r.shop_name, 'shop_type', nullif(r.shop_type, ''),
    'address', coalesce(nullif(r.shop_address, ''), nullif(r.clinic, ''), ''),
    'shop_address', r.shop_address, 'org_type', r.org_type, 'stir', r.stir, 'extra', r.seller_extra,
    'shop_description', r.shop_description, 'categories', to_jsonb(r.shop_categories), 'docs', v_docs,
    'docs_count', jsonb_array_length(v_docs),
    'seller_status', case when r.role = 'admin' then 'approved'
                          when coalesce(r.seller_status, 'none') in ('none', '') then 'registered' else r.seller_status end,
    'official', r.role = 'admin', 'blocked', coalesce(r.blocked, false),
    'verified', r.verified, 'created_at', r.created_at,
    'applied_at', coalesce(r.seller_applied_at, r.created_at),
    'products_count', (select count(*) from public.seller_products sp where sp.seller_id = r.id),
    'products_active', (select count(*) from public.seller_products sp where sp.seller_id = r.id and sp.status = 'active'),
    'orders_count', (select count(*) from public.seller_orders o where o.seller_id = r.id),
    'orders_delivered', (select count(*) from public.seller_orders o where o.seller_id = r.id and o.status = 'yetkazildi')
  );
end $$;
revoke all on function public.admin_seller_application(uuid) from public, anon;
grant execute on function public.admin_seller_application(uuid) to authenticated;

-- 4 ------------------------------------------------------------------------------------------
-- Naqd buyurtmalar 0015/0029 dan beri 'held' bilan yaratiladi; 0042 trigger faqat 'pending' ni
-- 'paid' qilardi. Endi naqd + yetkazildi => 'paid' (pending yoki held bo‘lsa). Onlayn — o‘zgarmagan.
create or replace function public.seller_orders_pay_flow()
returns trigger language plpgsql set search_path = public as $$
declare v_cash boolean := coalesce(new.payment_method, 'cash') in ('cash', 'naqd');
begin
  if new.status is not distinct from old.status then return new; end if;

  if new.status = 'yetkazildi' then
    new.delivered_at := coalesce(new.delivered_at, now());
    if v_cash and coalesce(new.payment_status, 'pending') in ('pending', 'held') then
      new.payment_status := 'paid';   -- naqd: yetkazilganda pul olingan
    end if;
  elsif new.status = 'bekor_qilindi' then
    if v_cash then
      if new.payment_status = 'pending' then new.payment_status := 'failed'; end if;
    elsif new.payment_status in ('held', 'paid') then
      new.payment_status := 'refund_pending';   -- pul xaridorga qaytarilishi kerak
      new.escrow_refund_reason := coalesce(nullif(new.escrow_refund_reason, ''), nullif(new.cancel_reason, ''), 'Buyurtma bekor qilindi');
    elsif new.payment_status = 'pending' then
      new.payment_status := 'failed';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists seller_orders_b_pay_flow on public.seller_orders;
create trigger seller_orders_b_pay_flow
  before update of status on public.seller_orders
  for each row execute function public.seller_orders_pay_flow();

-- admin_money: 0050 bilan bir xil, faqat naqd: yetkazilgan (qaytarilmagan) = to‘langan.
create or replace function public.admin_money(p_from timestamptz, p_to timestamptz, p_exclude_test boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_from timestamptz := coalesce(p_from, date_trunc('month', now()));
  v_to timestamptz := coalesce(p_to, now());
  v_pct numeric := coalesce((select commission_pct from public.admin_settings where id = 'main'), 12);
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
  sem as (
    select r.id, coalesce(t.price, 0) as price
      from public.registrations r
      left join public.tickets t on t.id = r.ticket_id
        or (r.ticket_id is null and t.seminar_id = r.seminar_id and t.name = r.ticket)
     where r.pay = 'paid' and r.created_at between v_from and v_to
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
    'seminar_commission', round(coalesce((select sum(price) from sem), 0) * v_pct / 100),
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

-- 5 ------------------------------------------------------------------------------------------
create or replace function public.admin_dashboard(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b jsonb := public.admin_dashboard_base(p_from, p_to); m jsonb := public.admin_money(p_from, p_to);
begin
  return b || jsonb_build_object(
    'turnover', m->'turnover', 'commission', m->'commission', 'net', m->'net',
    'escrow', m->'escrow', 'cash_pending', m->'cash_pending', 'orders_count', m->'orders_count',
    'users_count', public.admin_users_total(), 'pending', public.admin_pending_counts(),
    'seminar_revenue', m->'seminar_revenue', 'seminar_commission', m->'seminar_commission',
    'commission_pct', m->'commission_pct', 'by_method', m->'by_method',
    -- Foydalanuvchilar sahifasidagi kabi admin akkauntlari sanalmaydi
    'new_users', coalesce(b->'new_users', '{}'::jsonb) || jsonb_build_object('total', coalesce((
      select count(*) from public.profiles
       where created_at >= p_from and created_at <= p_to and coalesce(role, '') <> 'admin'), 0)));
end $$;
revoke all on function public.admin_dashboard(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_dashboard(timestamptz, timestamptz) to authenticated;

-- 6 ------------------------------------------------------------------------------------------
-- Kechikkan: yakunlanmagan, jo‘natilmagan (yangi/tasdiqlandi/tayyorlanmoqda) va oxirgi holat
-- o‘zgarishidan (status_history oxirgi yozuvi, bo‘lmasa yaratilgan vaqt) 48 soatdan ko‘p o‘tgan.
create or replace function public.order_status_since(o public.seller_orders)
returns timestamptz language sql stable as $$
  select coalesce(
    case when jsonb_typeof(o.status_history) = 'array' and jsonb_array_length(o.status_history) > 0
              and (o.status_history -> -1 ->> 'at') ~ '^\d{4}-\d{2}-\d{2}'
         then (o.status_history -> -1 ->> 'at')::timestamptz end,
    o.created_at);
$$;

create or replace function public.admin_orders_list(p_tab text default 'all', p_q text default '', p_page int default 1, p_page_size int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := least(50, greatest(1, coalesce(p_page_size, 10)));
  v_q text := lower(trim(coalesce(p_q, '')));
  v jsonb;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  with s as (
    select o.*, coalesce(nullif(sp.shop_name, ''), sp.name) as shop_name,
           public.order_status_since(o) as status_since,
           (o.status in ('yangi', 'tasdiqlandi', 'tayyorlanmoqda')
            and public.order_status_since(o) < now() - interval '48 hours') as stale
      from public.seller_orders o join public.profiles sp on sp.id = o.seller_id
  ), f as (
    select * from s
     where (p_tab = 'all'
            or (p_tab = 'kutilmoqda' and status in ('yangi', 'tasdiqlandi', 'tayyorlanmoqda'))
            or (p_tab = 'yuborilgan' and status = 'yetkazilmoqda')
            or (p_tab = 'yetkazilgan' and status = 'yetkazildi')
            or (p_tab = 'bekor' and status = 'bekor_qilindi')
            or (p_tab = 'kechikkan' and stale))
       and (v_q = '' or lower(code) like '%'||v_q||'%' or lower(coalesce(customer_name, '')) like '%'||v_q||'%'
            or lower(coalesce(shop_name, '')) like '%'||v_q||'%' or coalesce(customer_phone, '') like '%'||v_q||'%')
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'counts', (select jsonb_build_object('all', count(*),
        'kutilmoqda', count(*) filter (where status in ('yangi', 'tasdiqlandi', 'tayyorlanmoqda')),
        'yuborilgan', count(*) filter (where status = 'yetkazilmoqda'),
        'yetkazilgan', count(*) filter (where status = 'yetkazildi'),
        'bekor', count(*) filter (where status = 'bekor_qilindi'),
        'kechikkan', count(*) filter (where stale)) from s),
    'page', v_page, 'page_size', v_size,
    'rows', coalesce((select jsonb_agg(row_to_json(x)::jsonb) from (
        select f.id, f.code, f.status, f.subtotal, f.commission, f.payout, f.payment_method, f.payment_status, f.created_at,
               f.customer_name, public.admin_mask_phone(f.customer_phone) as customer_phone,
               f.address, f.shop_name, coalesce(public.order_region(f.city), '') as city, f.stale, f.status_since,
               (select jsonb_build_object('name', i.name, 'image_url', i.image_url, 'qty', i.qty)
                  from public.seller_order_items i where i.order_id = f.id order by i.id limit 1) as first_item,
               (select count(*) from public.seller_order_items i where i.order_id = f.id)::int as items_count
          from f order by f.created_at desc limit v_size offset (v_page - 1) * v_size) x), '[]'::jsonb),
    'regions', coalesce((select jsonb_agg(jsonb_build_object('city', city, 'count', cnt) order by cnt desc) from (
        select coalesce(public.order_region(o.city), 'Noma’lum') as city, count(*)::int as cnt
          from public.seller_orders o group by 1 order by 2 desc limit 12) r), '[]'::jsonb)
  ) into v;
  return v;
end $$;
grant execute on function public.admin_orders_list(text, text, int, int) to authenticated;

-- 7 ------------------------------------------------------------------------------------------
-- Rol: admin -> faqat admin; aks holda biznes rollari (sotuvchi/tashkilotchi/klinika);
-- ular bo‘lmasa — profil turi (shifokor/talaba/boshqa). Sotuvchi endi "Shifokor" sanalmaydi.
create or replace function public.admin_user_roles(p public.profiles)
returns text[] language sql stable security definer set search_path = public as $$
  select case when p.role = 'admin' then array['admin']
    else coalesce(nullif(array_remove(array[
      case when p.role = 'seller' or coalesce(p.seller_status, 'none') not in ('none', '')
                or exists (select 1 from public.seller_products sp where sp.seller_id = p.id) then 'seller' end,
      case when p.role = 'organizer' or coalesce(p.org_status, 'none') not in ('none', '')
                or exists (select 1 from public.seminars sm where sm.organizer_id = p.id) then 'organizer' end,
      case when p.role = 'clinic' or coalesce(p.user_type, '') in ('klinika', 'clinic') then 'clinic' end
    ], null), '{}'::text[]),
    array[case coalesce(p.user_type, '') when 'talaba' then 'talaba' when 'boshqa' then 'boshqa' else 'shifokor' end])
  end;
$$;
revoke all on function public.admin_user_roles(public.profiles) from public, anon, authenticated;

-- "Barchasi" = admin_users_total() bilan bir xil (adminlarsiz). Adminlar "Admin" tabida.
create or replace function public.admin_users_list(p_tab text default 'all', p_q text default '', p_page int default 1, p_page_size int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := least(50, greatest(1, coalesce(p_page_size, 10)));
  v_q text := lower(trim(coalesce(p_q, '')));
  v jsonb;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  with base as (
    select p.*, public.admin_user_roles(p) as roles, public.profile_is_test(p.id) as is_test_acc,
           coalesce(p.role, 'customer') = 'admin' as is_admin_acc,
           lo.customer_name as o_name, lo.customer_phone as o_phone, lo.city as o_city
      from public.profiles p
      left join lateral (select o.customer_name, o.customer_phone, o.city from public.seller_orders o
                          where o.buyer_id = p.id order by o.created_at desc limit 1) lo on true
  ), s as (
    select b.*,
           coalesce(nullif(b.name, ''), nullif(b.full_name, ''), nullif(b.o_name, ''), nullif(split_part(b.email, '@', 1), ''), '—') as d_name,
           coalesce(nullif(b.phone, ''), nullif(b.o_phone, '')) as d_phone,
           coalesce(nullif(b.city, ''), public.order_region(b.o_city)) as d_city
      from base b
  ), f as (
    select * from s
     where ((coalesce(p_tab, 'all') = 'all' and not is_admin_acc) or (p_tab = 'test' and is_test_acc) or p_tab = any(roles))
       and (v_q = '' or lower(d_name) like '%'||v_q||'%' or lower(coalesce(email, '')) like '%'||v_q||'%'
            or lower(coalesce(d_city, '')) like '%'||v_q||'%' or coalesce(d_phone, '') like '%'||v_q||'%')
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'counts', (select jsonb_build_object('all', count(*) filter (where not is_admin_acc),
        'shifokor', count(*) filter (where 'shifokor' = any(roles)), 'talaba', count(*) filter (where 'talaba' = any(roles)),
        'boshqa', count(*) filter (where 'boshqa' = any(roles)),
        'seller', count(*) filter (where 'seller' = any(roles)), 'organizer', count(*) filter (where 'organizer' = any(roles)),
        'clinic', count(*) filter (where 'clinic' = any(roles)), 'admin', count(*) filter (where is_admin_acc),
        'test', count(*) filter (where is_test_acc)) from s),
    'page', v_page, 'page_size', v_size,
    'rows', coalesce((select jsonb_agg(row_to_json(x)::jsonb) from (
        select f.id, f.d_name as name, f.email, f.avatar, f.user_type, f.role, f.roles, f.d_city as city, f.specialty, f.created_at,
               f.d_phone as phone, f.blocked, f.block_reason, f.blocked_at, f.is_test_acc as is_test
          from f order by f.created_at desc limit v_size offset (v_page - 1) * v_size) x), '[]'::jsonb)) into v;
  return v;
end $$;
grant execute on function public.admin_users_list(text, text, int, int) to authenticated;

-- 8 ------------------------------------------------------------------------------------------
-- 0046 bilan bir xil, muallif: profil ismi -> to‘liq ismi -> e’lon sellerInfo / author / ... -> email.
-- Hech narsa bo‘lmasa null (admin panel "Muallif noma’lum" deb ko‘rsatadi).
-- 0052 dan keyin bu funksiya admin_content_list_base nomi bilan chaqiriladi (postlardan boshqa turlar).
create or replace function public.admin_content_list_base(p_kind text, p_q text default '', p_page int default 1, p_page_size int default 20)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_size int := least(50, greatest(1, coalesce(p_page_size, 20)));
  v_off int := (greatest(1, coalesce(p_page, 1)) - 1) * v_size;
  v_q text := lower(trim(coalesce(p_q, '')));
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  if p_kind = 'seminar' then
    return jsonb_build_object(
      'total', (select count(*) from public.seminars s where v_q = '' or lower(s.title) like '%'||v_q||'%'),
      'rows', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('kind', 'seminar', 'id', s.id, 'title', s.title,
               'owner', coalesce(nullif(os.org_name, ''), nullif(p.name, ''), nullif(p.full_name, ''),
                                 nullif(split_part(p.email, '@', 1), '')),
               'owner_avatar', nullif(p.avatar, ''),
               'hidden', s.hidden, 'status', s.status, 'published', s.published, 'at', s.created_at) x
          from public.seminars s
          left join public.profiles p on p.id = s.organizer_id
          left join public.organizer_settings os on os.organizer_id = s.organizer_id
         where v_q = '' or lower(s.title) like '%'||v_q||'%'
         order by s.created_at desc limit v_size offset v_off) q), '[]'::jsonb));
  end if;
  if p_kind not in ('ad', 'surplus', 'post', 'master', 'book', 'course', 'job', 'channel') then
    raise exception 'Bu bo‘lim moderatsiya qilinmaydi';
  end if;
  return jsonb_build_object(
    'total', (select count(*) from public.catalog_items c where c.kind = p_kind
               and (v_q = '' or lower(c.payload::text) like '%'||v_q||'%')),
    'rows', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('kind', c.kind, 'id', c.id,
             'title', coalesce(c.payload->>'title', c.payload->>'name', c.payload->>'t', c.id::text),
             'owner', coalesce(nullif(p.name, ''), nullif(p.full_name, ''),
                               nullif(nullif(public.admin_content_owner_text(c.payload->'sellerInfo'), 'Sotuvchi'), ''),
                               public.admin_content_owner_text(c.payload->'author'),
                               public.admin_content_owner_text(c.payload->'doctor'),
                               public.admin_content_owner_text(c.payload->'company'),
                               public.admin_content_owner_text(c.payload->'clinic'),
                               public.admin_content_owner_text(c.payload->'seller'),
                               public.admin_content_owner_text(c.payload->'owner'),
                               nullif(split_part(p.email, '@', 1), ''),
                               public.admin_content_owner_text(c.payload->'sellerInfo')),
             'owner_avatar', coalesce(nullif(p.avatar, ''), c.payload->'author'->>'avatar', c.payload->'sellerInfo'->>'avatar',
                                      c.payload->'seller'->>'avatar'),
             'hidden', c.hidden, 'at', c.updated_at) x
        from public.catalog_items c left join public.profiles p on p.id = c.owner_id
       where c.kind = p_kind and (v_q = '' or lower(c.payload::text) like '%'||v_q||'%')
       order by c.sort_at desc nulls last limit v_size offset v_off) q), '[]'::jsonb));
end $$;
revoke execute on function public.admin_content_list_base(text, text, int, int) from public, anon;

-- 9 ------------------------------------------------------------------------------------------
-- 0053 bilan bir xil natija. Yetkazilgan buyurtmalar (order_is_demo/order_is_test) va
-- profile_is_test endi bir marta hisoblanadi (avval har bo‘lim uchun qayta-qayta).
create or replace function public.admin_reports(p_from timestamptz default null, p_to timestamptz default null, p_exclude_test boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_from timestamptz := coalesce(p_from, date_trunc('month', now()));
  v_to timestamptz := coalesce(p_to, now());
  v_ex boolean := coalesce(p_exclude_test, false);
  m jsonb; v jsonb;
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  m := public.admin_money(v_from, v_to, v_ex);
  with dl as materialized (
    select o.id, o.seller_id, o.subtotal, o.created_at
      from public.seller_orders o
     where o.created_at between v_from and v_to and o.status = 'yetkazildi'
       and coalesce(o.payment_status, '') not in ('refunded', 'refund_pending', 'failed')
       and not public.order_is_demo(o)
       and not (v_ex and public.order_is_test(o))
  ), tp as materialized (
    select p.id, p.name, p.full_name, p.email, p.role, p.created_at, public.profile_is_test(p.id) as is_test
      from public.profiles p
  )
  select jsonb_build_object(
    'turnover', m->'turnover', 'commission', m->'commission', 'commission_pct', m->'commission_pct',
    'turnover_in_progress', m->'turnover_in_progress',
    'orders', m->'orders_count', 'orders_delivered', m->'orders_delivered',
    'orders_in_progress', m->'orders_in_progress', 'orders_cancelled', m->'orders_cancelled',
    'users_new', (select count(*) from tp where tp.created_at between v_from and v_to and tp.role <> 'admin'
                    and not (v_ex and tp.is_test)),
    'sellers_new', (select count(*) from tp where tp.created_at between v_from and v_to and tp.role = 'seller'
                    and not (v_ex and tp.is_test)),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d, 'sum', s, 'orders', n) order by d) from (
        select extract(day from dl.created_at at time zone 'Asia/Tashkent')::int d, sum(dl.subtotal) s, count(*)::int n
          from dl group by 1) x), '[]'::jsonb),
    'top_sellers', coalesce((
      select jsonb_agg(jsonb_build_object('shop', shop, 'sum', s, 'orders', n) order by s desc) from (
        select coalesce(nullif(p.shop_name, ''), nullif(p.name, ''), p.email) shop, sum(dl.subtotal) s, count(*)::int n
          from dl join public.profiles p on p.id = dl.seller_id
         group by 1 order by 2 desc limit 10) t), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('name', category, 'sum', s, 'orders', n) order by s desc) from (
        select coalesce(nullif(pr.category, ''), 'Boshqa') category, sum(i.total) s, count(distinct i.order_id)::int n
          from public.seller_order_items i
          join dl on dl.id = i.order_id
          left join public.seller_products pr on pr.id = i.product_id
         group by 1 order by 2 desc limit 10) c), '[]'::jsonb),
    'test_accounts', coalesce((
      select jsonb_agg(jsonb_build_object('id', tp.id, 'name', public.display_name(tp.name, tp.full_name, tp.email),
                                          'email', tp.email, 'role', tp.role) order by tp.created_at)
        from tp where tp.is_test), '[]'::jsonb),
    'duplicates', coalesce((
      select jsonb_agg(jsonb_build_object('name', k, 'count', n, 'emails', emails) order by k) from (
        select lower(public.display_name(tp.name, tp.full_name, null)) k, count(*)::int n, jsonb_agg(tp.email) emails
          from tp where public.display_name(tp.name, tp.full_name, null) <> ''
         group by 1 having count(*) > 1) d), '[]'::jsonb)
  ) into v;
  return v;
end $$;
revoke all on function public.admin_reports(timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.admin_reports(timestamptz, timestamptz, boolean) to authenticated;

-- Arizachilar profil holati (admin). profiles RLS admin'ga boshqalarning qatorini REST orqali bermaydi,
-- shuning uchun Tasdiqlashlar navbati haqiqiy holatni shu funksiyadan oladi.
create or replace function public.admin_applicant_status(p_ids uuid[])
returns table (user_id uuid, seller_status text, org_status text, blocked boolean)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_admin() then raise exception 'Faqat admin'; end if;
  return query select p.id, p.seller_status::text, p.org_status::text, coalesce(p.blocked, false)
    from public.profiles p where p.id = any(p_ids);
end $$;
revoke all on function public.admin_applicant_status(uuid[]) from public, anon;
grant execute on function public.admin_applicant_status(uuid[]) to authenticated;
