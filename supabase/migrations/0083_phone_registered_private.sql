-- 0083: public.phone_registered(p_phone) (0019) anonim chaqiruvchiga "bu raqam ro‘yxatdan o‘tganmi"
-- degan javobni berardi — istalgan raqamni tekshirib, kim ro‘yxatdan o‘tganini aniqlash mumkin edi.
-- Ruxsat anon va authenticated dan olib tashlanadi (faqat service_role). Ro‘yxatdan o‘tish formasi bu RPC xatosini e’tiborsiz
-- qoldiradi (src/pages/Auth.jsx) va band raqamni auth.signUp xatosidan aniqlaydi — oqim buzilmaydi.
-- Idempotent: qayta ishga tushirish xavfsiz.
do $$
begin
  if to_regprocedure('public.phone_registered(text)') is not null then
    revoke execute on function public.phone_registered(text) from anon;
    revoke execute on function public.phone_registered(text) from authenticated;
    revoke execute on function public.phone_registered(text) from public;
  end if;
end $$;
