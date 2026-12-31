-- Satış: abonelik sistemi — 10 kovana kadar süresiz ücretsiz, 10 kovan üzeri 30 gün ücretsiz deneme.
-- ÖNİZLEME DALINDA HAZIRLANDI (satis-abonelik-aktif) — canlı veritabanına UYGULANMADI. Uygulamadan önce Yüksel onayı gerekir.
--
-- Kurallar (Yüksel, 31 Aralık 2026):
--   * Kullanıcının kendi arılıklarındaki toplam (silinmemiş) kovan ≤ 10 → süresiz ücretsiz, deneme saati yok.
--   * Kovan sayısı ilk kez 10'u aşınca 30 günlük ücretsiz deneme sunucuda başlar (deneme_baslangic, bir kez yazılır).
--   * Deneme bittikten sonra aktif ücretli paket (yazilim/donanim, durum aktif, bitiş boş ya da gelecekte) yoksa:
--     veriler ve kayıt girişi açık kalır; YALNIZ 10'un üzerine yeni kovan eklemek engellenir. Mevcut kovanlar gizlenmez/silinmez.
--   * Ekip üyeleri arılık sahibinin planına tabidir (kontrol arılığın owner_id'sine göre yapılır).
-- Yıkıcı işlem yok; mevcut veri değiştirilmez. Fiyat sütunu yok.

-- 0) Tek ayar noktası -----------------------------------------------------------
create or replace function public.sa_abonelik_ayar()
returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'ucretsiz_kovan', 10,
    'deneme_gun', 30,
    -- Deneme sonrası davranış (Yüksel önizlemeden sonra değiştirebilir):
    --   'yalniz_yeni_kovan_engelle' = veri/kayıt açık, yalnız 10 üzeri yeni kovan engellenir
    --   'engelleme_yok'             = hiçbir şey engellenmez (yalnız hatırlatma)
    'deneme_sonrasi', 'yalniz_yeni_kovan_engelle'
  );
$$;
revoke all on function public.sa_abonelik_ayar() from public, anon;
grant execute on function public.sa_abonelik_ayar() to authenticated;

-- 1) Deneme başlangıcı ---------------------------------------------------------
alter table public.kullanici_paketleri add column if not exists deneme_baslangic timestamptz;
comment on column public.kullanici_paketleri.deneme_baslangic is '10 kovan üzeri 30 günlük ücretsiz denemenin sunucu başlangıcı. Bir kez yazılır.';

-- 2) Yardımcılar (yalnız iç kullanım) ------------------------------------------
-- Sahibin kendi arılıklarındaki silinmemiş kovan sayısı (ekip olarak katıldığı arılıklar sayılmaz).
create or replace function public.sa_sahip_kovan_sayisi(sahip uuid)
returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int
  from public.hives h
  join public.apiaries a on a.id = h.apiary_id
  where a.owner_id = sahip
    and coalesce(a.deleted, false) = false
    and coalesce(h.deleted, false) = false;
$$;
revoke all on function public.sa_sahip_kovan_sayisi(uuid) from public, anon, authenticated;

create or replace function public.sa_ucretli_aktif(sahip uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.kullanici_paketleri p
    where p.user_id = sahip
      and p.paket in ('yazilim', 'donanim')
      and p.durum = 'aktif'
      and (p.bitis is null or p.bitis > now())
  );
$$;
revoke all on function public.sa_ucretli_aktif(uuid) from public, anon, authenticated;

-- Denemeyi bir kez başlatır (idempotent). Kovan sayısı 10'u aşmamışsa başlatmaz.
create or replace function public.sa_deneme_baslat(sahip uuid, eklenen int default 0)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  bas timestamptz;
  lim int := coalesce((public.sa_abonelik_ayar()->>'ucretsiz_kovan')::int, 10);
begin
  if sahip is null then return null; end if;
  select p.deneme_baslangic into bas from public.kullanici_paketleri p where p.user_id = sahip;
  if bas is not null then return bas; end if;
  -- eklenen: eklenmekte olan yeni kovan sayısı (tetikleyicide 1; satır henüz yazılmadı).
  if public.sa_sahip_kovan_sayisi(sahip) + coalesce(eklenen, 0) <= lim then return null; end if;
  if not exists (select 1 from auth.users u where u.id = sahip) then return null; end if;
  insert into public.kullanici_paketleri (user_id, paket, durum, deneme_baslangic)
  values (sahip, 'deneme', 'aktif', now())
  on conflict (user_id) do update
    set deneme_baslangic = coalesce(public.kullanici_paketleri.deneme_baslangic, now())
  returning deneme_baslangic into bas;
  return bas;
end $$;
revoke all on function public.sa_deneme_baslat(uuid, int) from public, anon, authenticated;

-- Bir sahibin plan özeti (iç kullanım).
create or replace function public.sa_paket_ozet(sahip uuid, baslat boolean default true)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ayar jsonb := public.sa_abonelik_ayar();
  lim int := coalesce((ayar->>'ucretsiz_kovan')::int, 10);
  gun int := coalesce((ayar->>'deneme_gun')::int, 30);
  davranis text := coalesce(ayar->>'deneme_sonrasi', 'yalniz_yeni_kovan_engelle');
  sayi int;
  p public.kullanici_paketleri;
  bas timestamptz;
  bitis_d timestamptz;
  ucretli boolean;
  asama text;
  ekleyebilir boolean;
  kalan int;
begin
  sayi := public.sa_sahip_kovan_sayisi(sahip);
  if baslat and sayi > lim then bas := public.sa_deneme_baslat(sahip, 0); end if;
  select * into p from public.kullanici_paketleri k where k.user_id = sahip;
  bas := p.deneme_baslangic;
  ucretli := public.sa_ucretli_aktif(sahip);
  bitis_d := case when bas is null then null else bas + make_interval(days => gun) end;
  kalan := case when bitis_d is null then null else greatest(0, ceil(extract(epoch from (bitis_d - now())) / 86400.0)::int) end;

  if ucretli then asama := 'paket';
  elsif sayi <= lim then asama := 'ucretsiz';
  elsif bas is null or now() < bitis_d then asama := 'deneme';
  else asama := 'deneme_bitti';
  end if;

  ekleyebilir := true;
  if davranis = 'yalniz_yeni_kovan_engelle' and asama = 'deneme_bitti' and sayi >= lim then ekleyebilir := false; end if;

  return jsonb_build_object(
    'sahip_id', sahip,
    'plan', coalesce(p.paket, 'deneme'),
    'durum', coalesce(p.durum, 'aktif'),
    'paket_bitis', p.bitis,
    'ucretli_aktif', ucretli,
    'kovan_sayisi', sayi,
    'ucretsiz_limit', lim,
    'deneme_gun', gun,
    'deneme_baslangic', bas,
    'deneme_bitis', bitis_d,
    'kalan_gun', case when asama = 'deneme' then coalesce(kalan, gun) else kalan end,
    'asama', asama,
    'deneme_sonrasi', davranis,
    'kovan_ekleyebilir', ekleyebilir
  );
end $$;
revoke all on function public.sa_paket_ozet(uuid, boolean) from public, anon, authenticated;

-- 3) Oturumdaki kullanıcı için durum ---------------------------------------------
-- Kendi planı + ekip üyesi olduğu arılıkların sahiplerinin planları (yerel arılık no ile eşlemek için sahip_local_id).
create or replace function public.sa_paket_durum()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  sonuc jsonb;
  ekipler jsonb;
begin
  if uid is null then raise exception 'Giriş gerekli' using errcode = '42501'; end if;
  sonuc := public.sa_paket_ozet(uid, true);
  select coalesce(jsonb_agg(jsonb_build_object(
           'apiary_id', a.id,
           'sahip_local_id', a.local_id,
           'rol', m.role
         ) || (public.sa_paket_ozet(a.owner_id, true) - 'sahip_id')), '[]'::jsonb)
    into ekipler
  from public.apiary_members m
  join public.apiaries a on a.id = m.apiary_id
  where m.user_id = uid and a.owner_id <> uid and coalesce(a.deleted, false) = false;
  return sonuc || jsonb_build_object('kaynak', 'sunucu', 'ekipler', ekipler);
end $$;
revoke all on function public.sa_paket_durum() from public, anon;
grant execute on function public.sa_paket_durum() to authenticated;

-- 4) Sunucu tarafı koruma: yalnız YENİ kovan satırı eklenirken -----------------------
create or replace function public.sa_hives_abonelik_kontrol()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  sahip uuid;
  ayar jsonb := public.sa_abonelik_ayar();
  lim int := coalesce((ayar->>'ucretsiz_kovan')::int, 10);
  gun int := coalesce((ayar->>'deneme_gun')::int, 30);
  davranis text := coalesce(ayar->>'deneme_sonrasi', 'yalniz_yeni_kovan_engelle');
  mevcut int;
  bas timestamptz;
begin
  -- Silinmiş olarak gelen satır yeni kovan değildir.
  if coalesce(new.deleted, false) then return new; end if;
  -- Aynı anahtar zaten varsa bu bir upsert güncellemesidir (çevrimdışı kuyruk dahil): asla engelleme.
  if exists (select 1 from public.hives h where h.key = new.key) then return new; end if;
  -- Sunucu içi işlemler (service_role, migration) ve yönetici muaf.
  if auth.uid() is null then return new; end if;
  if public.sa_is_admin() then return new; end if;

  select a.owner_id into sahip from public.apiaries a where a.id = new.apiary_id;
  if sahip is null then return new; end if;

  perform pg_advisory_xact_lock(hashtextextended('sa_abonelik:' || sahip::text, 0));

  select count(*) into mevcut
  from public.hives h join public.apiaries a on a.id = h.apiary_id
  where a.owner_id = sahip and coalesce(a.deleted, false) = false and coalesce(h.deleted, false) = false;

  -- Eklemeden sonra da 10 veya altındaysa her zaman serbest.
  if mevcut + 1 <= lim then return new; end if;

  -- 10 üzeri: deneme başlamadıysa şimdi başlar (izin verilir).
  bas := public.sa_deneme_baslat(sahip, 1);

  if davranis <> 'yalniz_yeni_kovan_engelle' then return new; end if;
  if public.sa_ucretli_aktif(sahip) then return new; end if;
  if bas is null or now() < bas + make_interval(days => gun) then return new; end if;

  raise exception 'ABONELIK_KOVAN_LIMIT: 10 kovan üzeri ücretsiz deneme süresi doldu. Yeni kovan eklemek için paket gerekir (Paketler ve Aktivasyon).'
    using errcode = '42501';
end $$;
revoke all on function public.sa_hives_abonelik_kontrol() from public, anon, authenticated;

drop trigger if exists sa_hives_abonelik on public.hives;
create trigger sa_hives_abonelik before insert on public.hives
  for each row execute function public.sa_hives_abonelik_kontrol();

-- 5) Yönetici: talepler ve kullanıcı paketleri --------------------------------------
create or replace function public.sa_admin_paket_listesi()
returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare
  talepler jsonb;
  paketler jsonb;
begin
  if not public.sa_is_admin() then raise exception 'Yalnız yönetici' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.olusturuldu desc), '[]'::jsonb) into talepler
  from (
    select r.id, r.user_id, u.email, r.ad_soyad, r.iletisim, r.paket, r.kovan_sayisi, r.notlar, r.durum, r.olusturuldu
    from public.paket_talepleri r left join auth.users u on u.id = r.user_id
    order by r.olusturuldu desc limit 500
  ) t;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.guncellendi desc nulls last), '[]'::jsonb) into paketler
  from (
    select u.id as user_id, u.email, k.paket, k.durum, k.baslangic, k.bitis, k.notlar, k.deneme_baslangic, k.guncellendi,
           public.sa_sahip_kovan_sayisi(u.id) as kovan_sayisi
    from auth.users u left join public.kullanici_paketleri k on k.user_id = u.id
    order by k.guncellendi desc nulls last, u.created_at desc limit 1000
  ) x;
  return jsonb_build_object('talepler', talepler, 'paketler', paketler, 'ayar', public.sa_abonelik_ayar());
end $$;
revoke all on function public.sa_admin_paket_listesi() from public, anon;
grant execute on function public.sa_admin_paket_listesi() to authenticated;

create or replace function public.sa_admin_talep_durum(talep_id uuid, yeni_durum text)
returns public.paket_talepleri
language plpgsql security definer set search_path = public as $$
declare sonuc public.paket_talepleri;
begin
  if not public.sa_is_admin() then raise exception 'Yalnız yönetici' using errcode = '42501'; end if;
  if yeni_durum is null or yeni_durum not in ('yeni', 'iletisimde', 'onaylandi', 'reddedildi') then raise exception 'Geçersiz durum'; end if;
  update public.paket_talepleri set durum = yeni_durum where id = talep_id returning * into sonuc;
  if sonuc.id is null then raise exception 'Talep bulunamadı'; end if;
  return sonuc;
end $$;
revoke all on function public.sa_admin_talep_durum(uuid, text) from public, anon;
grant execute on function public.sa_admin_talep_durum(uuid, text) to authenticated;
