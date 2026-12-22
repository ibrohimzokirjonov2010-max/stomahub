-- 0087 tekshiruvi: bo'sh bazada barcha migratsiyalardan keyin ishga tushiriladi (scripts/check-migrations.sh).
-- Har bir tekshiruv xato bo'lsa, exception chiqaradi.
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-4000-8000-000000000001', 'seller@test.local', '{"name":"Seller"}'),
 ('aaaaaaaa-0000-4000-8000-000000000002', 'buyer@test.local', '{"name":"Buyer"}'),
 ('aaaaaaaa-0000-4000-8000-000000000003', 'org@test.local', '{"name":"Org","role":"organizer"}');
update public.profiles set seller_status = 'approved', role = 'seller' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
update public.profiles set phone = '+998901112233' where id = 'aaaaaaaa-0000-4000-8000-000000000002';
insert into public.seller_products (id, seller_id, name, category, price, stock, status) values
 ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Kompozit', 'Restavratsion materiallar', 100000, 10, 'active'),
 ('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Kreslo', 'Stomatologik jihozlar', 900000, 10, 'active');

do $$
begin
  if public.commission_rate_for('product') <> 0.12 then raise exception 'umumiy mahsulot foizi 12%% emas'; end if;
  if public.commission_rate_for('product', ' stomatologik JIHOZLAR ') <> 0.07 then raise exception 'jihoz foizi 7%% emas'; end if;
  if public.commission_rate_for('seminar') <> 0.09 then raise exception 'seminar foizi 9%% emas'; end if;
end $$;

-- Xaridor rasmiy oqim orqali 2 kategoriyali buyurtma beradi
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000002', true);
select public.buyer_create_order('{"name":"Buyer","phone":"901112233","city":"Toshkent","address":"Test 1","delivery_method":"kuryer","payment_method":"cash","items":[{"product_id":"bbbbbbbb-0000-4000-8000-000000000001","qty":1},{"product_id":"bbbbbbbb-0000-4000-8000-000000000002","qty":1}]}'::jsonb);
commit;

do $$
declare o record;
begin
  select * into o from public.seller_orders where buyer_id = 'aaaaaaaa-0000-4000-8000-000000000002';
  -- 100 000 × 12% + 900 000 × 7% = 75 000
  if o.commission <> 75000 or o.payout <> 925000 then
    raise exception 'aralash buyurtma komissiyasi noto''g''ri: rate=% commission=% payout=%', o.commission_rate, o.commission, o.payout;
  end if;
end $$;

-- Sotuvchi foizni o'zgartira olmaydi
do $$
begin
  begin
    set local role authenticated;
    perform set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000001', true);
    update public.seller_orders set commission_rate = 0;
    raise exception 'XATO: sotuvchi foizni o''zgartira oldi';
  exception when others then
    if sqlerrm like 'XATO:%' then raise; end if;
  end;
  reset role;
end $$;

-- Seminar to'lovi: yangi to'lov 9%, pul tashkilotchida — yechib olinmaydi, qarz hisoblanadi
insert into public.payments (id, organizer_id, customer_id, who, seminar_title, sum, state)
values ('smoke-pay', 'aaaaaaaa-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000002', 'Buyer', 'Endo', 1000000, 'ok');
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000003', true);
do $$
declare w record;
begin
  select * into w from public.organizer_wallet('aaaaaaaa-0000-4000-8000-000000000003');
  if w.available <> 0 or w.hold <> 0 then raise exception 'tashkilotchidagi pul hamyonda yechiladigan bo''lib qoldi'; end if;
  if public.organizer_commission_due('aaaaaaaa-0000-4000-8000-000000000003') <> 90000 then raise exception 'komissiya qarzi 90 000 emas'; end if;
end $$;
commit;

-- user_blobs: eskirgan versiya ustidan yozilmaydi
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000002', true);
do $$
declare r jsonb;
begin
  r := public.save_user_blob('patients', '[{"id":"p1","name":"A"}]', 0);
  if (r->>'version')::int <> 1 then raise exception 'birinchi saqlash: %', r; end if;
  r := public.save_user_blob('patients', '[{"id":"p1","name":"B"}]', 1);
  if (r->>'version')::int <> 2 then raise exception 'ikkinchi saqlash: %', r; end if;
  r := public.save_user_blob('patients', '[{"id":"p1","name":"C"}]', 1);
  if coalesce((r->>'conflict')::boolean, false) is not true or r->'payload'->0->>'name' <> 'B' then
    raise exception 'eskirgan versiya qabul qilindi: %', r;
  end if;
end $$;
commit;

select 'smoke ok' as result;
