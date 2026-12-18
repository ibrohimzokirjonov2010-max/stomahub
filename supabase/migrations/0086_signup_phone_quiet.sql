-- 0086: ro‘yxatdan o‘tishda telefon raqam oshkor bo‘lmasin.
-- 0083 phone_registered RPC ni yopgan edi, lekin band raqam bilan auth.signUp hali ham
-- "Database error saving new user" qaytarardi (profiles_phone_uidx) — bu ham "raqam band" degan javob edi.
-- Endi handle_new_user band raqamni yozmaydi va hisob odatdagidek yaratiladi.

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_role text := coalesce(new.raw_user_meta_data->>'role', 'customer');
  v_tg text := coalesce(new.raw_user_meta_data->>'telegram_id', '');
  v_phone text := nullif(new.raw_user_meta_data->>'phone', '');
begin
  -- 0086: raqam boshqa hisobda band bo‘lsa, ro‘yxatdan o‘tish xato bermaydi (aks holda anonim odam
  -- istalgan raqam ro‘yxatdan o‘tganini signUp xatosidan bilib olardi). Yangi hisob raqamsiz yaratiladi;
  -- raqamning asl egasi o‘zgarmaydi.
  if v_phone is not null and exists (select 1 from public.profiles p where p.phone = v_phone and p.id <> new.id) then
    v_phone := null;
  end if;
  if v_role not in ('customer', 'organizer') then
    v_role := 'customer';
  end if;
  insert into public.profiles (id, role, name, phone, telegram_id, email, specialty)
  values (
    new.id,
    v_role,
    coalesce(new.raw_user_meta_data->>'name', ''),
    v_phone,
    case when v_tg ~ '^[0-9]+$' then v_tg::bigint else null end,
    new.email,
    nullif(new.raw_user_meta_data->>'specialty', '')
  )
  on conflict (id) do update set
    name = coalesce(nullif(excluded.name, ''), public.profiles.name),
    phone = coalesce(excluded.phone, public.profiles.phone),
    telegram_id = coalesce(excluded.telegram_id, public.profiles.telegram_id),
    email = coalesce(excluded.email, public.profiles.email),
    specialty = coalesce(excluded.specialty, public.profiles.specialty),
    updated_at = now();
  return new;
end $function$;
