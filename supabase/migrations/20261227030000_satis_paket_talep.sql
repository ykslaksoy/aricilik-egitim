-- Satış: paketler (Deneme / Yazılım / Yazılım + Donanım) ve ön talep / manuel aktivasyon
-- ÖNİZLEME DALINDA HAZIRLANDI (satis-paket-yasal) — canlı veritabanına UYGULANMADI. Uygulamadan önce Yüksel onayı gerekir.
--
-- Model: şirket kurulana kadar uygulama içi ödeme yok. Kullanıcı «Ücretsiz Deneme» ile başlar,
-- paketler.html üzerinden ön talep gönderir; yönetici talebi değerlendirip paketi elle etkinleştirir (sa_paket_ata).
-- Fiyat tutulmaz (fiyat sütunu yok); fiyatlar ön talep üzerine paylaşılır.
-- Mevcut kullanıcılar etkilenmez: paket satırı olmayan kullanıcı «Deneme» sayılır, hiçbir özellik kilitlenmez.
-- Yıkıcı işlem yok (drop / truncate / delete yok).

-- 1) Kullanıcı paketleri -------------------------------------------------------
create table if not exists public.kullanici_paketleri (
  user_id uuid primary key references auth.users(id) on delete cascade,
  paket text not null check (paket in ('deneme', 'yazilim', 'donanim')),
  durum text not null default 'aktif' check (durum in ('aktif', 'suresi_doldu', 'iptal')),
  baslangic timestamptz not null default now(),
  bitis timestamptz,
  notlar text,
  guncellendi timestamptz not null default now()
);
comment on table public.kullanici_paketleri is 'Kullanıcı bazlı paket (deneme/yazilim/donanim). Satır yoksa kullanıcı Deneme sayılır. Yalnız yönetici yazar.';

alter table public.kullanici_paketleri enable row level security;
revoke all on public.kullanici_paketleri from anon, authenticated;
grant select on public.kullanici_paketleri to authenticated;
grant select, insert, update, delete on public.kullanici_paketleri to service_role;

create policy kullanici_paketleri_kendi_oku on public.kullanici_paketleri
  for select to authenticated using (user_id = auth.uid());

create policy kullanici_paketleri_admin on public.kullanici_paketleri
  for all to authenticated using (public.sa_is_admin()) with check (public.sa_is_admin());

-- 2) Ön talepler ---------------------------------------------------------------
create table if not exists public.paket_talepleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  ad_soyad text not null,
  iletisim text not null,
  paket text not null check (paket in ('yazilim', 'donanim')),
  kovan_sayisi int,
  notlar text,
  durum text not null default 'yeni' check (durum in ('yeni', 'iletisimde', 'onaylandi', 'reddedildi')),
  olusturuldu timestamptz not null default now()
);
comment on table public.paket_talepleri is 'Paket ön talepleri (manuel aktivasyon). paketler.html formu ekler; yönetici değerlendirir.';

alter table public.paket_talepleri enable row level security;
revoke all on public.paket_talepleri from anon, authenticated;
grant insert on public.paket_talepleri to anon, authenticated;
grant select on public.paket_talepleri to authenticated;
grant select, insert, update, delete on public.paket_talepleri to service_role;

-- Ekleme: giriş yapmamış ya da yapmış herkes; yalnız kendi adına (user_id boş ya da kendisi), durum 'yeni', uzunluk sınırları.
create policy paket_talepleri_ekle on public.paket_talepleri
  for insert to anon, authenticated
  with check (
    (user_id is null or user_id = auth.uid())
    and durum = 'yeni'
    and char_length(btrim(ad_soyad)) between 2 and 120
    and char_length(btrim(iletisim)) between 5 and 160
    and paket in ('yazilim', 'donanim')
    and (kovan_sayisi is null or kovan_sayisi between 0 and 100000)
    and (notlar is null or char_length(notlar) <= 1000)
  );

create policy paket_talepleri_kendi_oku on public.paket_talepleri
  for select to authenticated using (user_id is not null and user_id = auth.uid());

create policy paket_talepleri_admin_oku on public.paket_talepleri
  for select to authenticated using (public.sa_is_admin());

create policy paket_talepleri_admin_guncelle on public.paket_talepleri
  for update to authenticated using (public.sa_is_admin()) with check (public.sa_is_admin());

create policy paket_talepleri_admin_sil on public.paket_talepleri
  for delete to authenticated using (public.sa_is_admin());

create index if not exists paket_talepleri_durum_idx on public.paket_talepleri (durum, olusturuldu desc);
create index if not exists paket_talepleri_user_idx on public.paket_talepleri (user_id);

-- 3) Yönetici manuel aktivasyon ------------------------------------------------
create or replace function public.sa_paket_ata(hedef_uid uuid, yeni_paket text, bitis_tarih timestamptz default null, aciklama text default null)
returns public.kullanici_paketleri
language plpgsql security definer set search_path = public as $$
declare sonuc public.kullanici_paketleri;
begin
  if not public.sa_is_admin() then raise exception 'Yalnız yönetici paket atayabilir' using errcode = '42501'; end if;
  if hedef_uid is null or not exists (select 1 from auth.users u where u.id = hedef_uid) then
    raise exception 'Kullanıcı bulunamadı';
  end if;
  if yeni_paket is null or yeni_paket not in ('deneme', 'yazilim', 'donanim') then raise exception 'Geçersiz paket'; end if;
  if aciklama is not null and char_length(aciklama) > 1000 then raise exception 'Açıklama çok uzun'; end if;

  insert into public.kullanici_paketleri (user_id, paket, durum, baslangic, bitis, notlar, guncellendi)
  values (hedef_uid, yeni_paket, 'aktif', now(), bitis_tarih, aciklama, now())
  on conflict (user_id) do update set
    paket = excluded.paket,
    durum = 'aktif',
    baslangic = case when public.kullanici_paketleri.paket = excluded.paket then public.kullanici_paketleri.baslangic else now() end,
    bitis = excluded.bitis,
    notlar = coalesce(excluded.notlar, public.kullanici_paketleri.notlar),
    guncellendi = now()
  returning * into sonuc;
  return sonuc;
end $$;
revoke all on function public.sa_paket_ata(uuid, text, timestamptz, text) from public, anon;
grant execute on function public.sa_paket_ata(uuid, text, timestamptz, text) to authenticated;
