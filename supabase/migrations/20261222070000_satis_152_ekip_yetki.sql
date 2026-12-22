-- #152 Ekip rol yetki matrisi (Sahip / Arıcı=Yardımcı / Bakıcı=İzleyici)
-- ÖNİZLEME DALINDA HAZIRLANDI — canlı veritabanına UYGULANMADI. Uygulamadan önce Yüksel onayı gerekir.
--
-- Sorun: canlıdaki public.sa_set_member_role yalnız eski rol adlarını ('yardimci','izleyici') kabul ediyor,
-- oysa Ayarlar › Ekip ve Hesap ekranları istemciden 'arici' / 'bakici' gönderiyordu → «Geçersiz rol».
-- İstemci bu dalda eski adları gönderecek şekilde düzeltildi (bulut.js); bu migration sunucu tarafını da
-- her iki ad kümesini kabul edecek biçimde sağlamlaştırır (eski/önbellekteki istemciler için).
-- Rol adları değişmez: tetikleyici sa_rol_esle yardimci→arici, izleyici→bakici eşlemesini yapmaya devam eder.
-- Veri değişikliği yok, RLS politikası değişikliği yok.

create or replace function public.sa_set_member_role(aid uuid, uid uuid, new_role text) returns boolean
language plpgsql security definer set search_path = public as $$
declare hedef text;
begin
  if not public.sa_is_owner(aid) then raise exception 'Yalnız arılık sahibi rol değiştirebilir'; end if;
  if new_role in ('yardimci', 'uye', 'arici') then hedef := 'arici';
  elsif new_role in ('izleyici', 'bakici') then hedef := 'bakici';
  else raise exception 'Geçersiz rol'; end if;
  update public.apiary_members set role = hedef where apiary_id = aid and user_id = uid and role <> 'owner';
  return found;
end $$;
revoke all on function public.sa_set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.sa_set_member_role(uuid, uuid, text) to authenticated;

-- Rol yetki matrisi (salt okunur; arayüzdeki tablo ile aynı kurallar)
--   Sahip : her şey (ekip/davet yönetimi, silme, sahiplik devri dahil)
--   Arıcı : kayıt girer; görev atama, arılık/kovan düzenleme, mali veri → Sahip ayarına bağlı (varsayılan açık); silme ve ekip yönetimi yok
--   Bakıcı: görür; besleme kaydı ekler; kendisine atanan görevi günceller; arılık/kovan düzenleme ve mali veri → Sahip ayarına bağlı
--           (düzenleme varsayılan açık, mali varsayılan kapalı); görev atama, silme ve ekip yönetimi yok
create or replace function public.sa_rol_matrisi(aid uuid) returns table (rol text, yetki text, durum text)
language sql stable security definer set search_path = public as $$
  with r(rol) as (values ('owner'), ('arici'), ('bakici')),
  y(yetki) as (values ('gorur'), ('kayit_girer'), ('gozlem_besleme'), ('atanan_gorev'), ('gorev_atar'), ('duzenler'), ('mali_gorur'), ('siler'), ('ekip_yonetir'))
  select r.rol, y.yetki,
    case
      when r.rol = 'owner' then 'evet'
      when y.yetki in ('gorur', 'atanan_gorev') then 'evet'
      when y.yetki = 'kayit_girer' then case when r.rol = 'arici' then 'evet' else 'hayir' end
      when y.yetki = 'gozlem_besleme' then 'evet'
      when y.yetki = 'gorev_atar' then case when r.rol = 'arici' then 'ayarlanabilir' else 'hayir' end
      when y.yetki in ('duzenler', 'mali_gorur') then 'ayarlanabilir'
      else 'hayir'
    end
  from r cross join y
  where public.sa_is_member(aid) or public.sa_is_admin();
$$;
revoke all on function public.sa_rol_matrisi(uuid) from public, anon;
grant execute on function public.sa_rol_matrisi(uuid) to authenticated;
