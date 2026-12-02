alter table public.app_settings
  add column if not exists pwa_short_name text not null default 'อ่านคล่อง';
