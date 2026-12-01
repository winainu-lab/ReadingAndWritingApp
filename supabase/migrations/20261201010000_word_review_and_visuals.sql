alter table public.words
  add column if not exists review_status text not null default 'pending'
    check (review_status in ('pending', 'approved', 'needs_fix')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists emoji text,
  add column if not exists image_path text;

update public.words
set review_status = case
  when coalesce(source_note, '') ilike '%รอครูตรวจทาน%' then 'pending'
  else 'approved'
end
where review_status = 'pending';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'word-images',
  'word-images',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "word images are public"
on storage.objects for select
to public
using (bucket_id = 'word-images');

create policy "content managers upload word images"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'word-images'
  and public.current_role() in ('admin', 'supervisor')
);

create policy "content managers update word images"
on storage.objects for update
to authenticated
using (
  bucket_id = 'word-images'
  and public.current_role() in ('admin', 'supervisor')
)
with check (
  bucket_id = 'word-images'
  and public.current_role() in ('admin', 'supervisor')
);

create policy "content managers delete word images"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'word-images'
  and public.current_role() in ('admin', 'supervisor')
);
