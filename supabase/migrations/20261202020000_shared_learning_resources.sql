alter table public.learning_resources
  add column if not exists grade_level text not null default 'ทุกระดับ',
  add column if not exists view_count integer not null default 0,
  add column if not exists like_count integer not null default 0;

-- Allow approved teachers and supervisors to view, share, edit, and delete their own resources
create policy "approved staff view own learning resources"
on public.learning_resources for select to authenticated
using (
  created_by = auth.uid()
  and public.current_role() in ('teacher', 'supervisor')
);

create policy "approved staff insert own learning resources"
on public.learning_resources for insert to authenticated
with check (
  created_by = auth.uid()
  and public.current_role() in ('teacher', 'supervisor')
  and is_locked = false
);

create policy "approved staff update own learning resources"
on public.learning_resources for update to authenticated
using (
  created_by = auth.uid()
  and public.current_role() in ('teacher', 'supervisor')
)
with check (
  created_by = auth.uid()
  and public.current_role() in ('teacher', 'supervisor')
);

create policy "approved staff delete own learning resources"
on public.learning_resources for delete to authenticated
using (
  created_by = auth.uid()
  and public.current_role() in ('teacher', 'supervisor')
);

drop function if exists public.get_public_learning_resources();

create or replace function public.get_public_learning_resources()
returns table (
  id uuid,
  title text,
  description text,
  category text,
  public_url text,
  thumbnail_url text,
  is_locked boolean,
  sort_order integer,
  created_at timestamptz,
  grade_level text,
  publisher_name text,
  publisher_role text,
  publisher_school text,
  view_count integer,
  like_count integer
)
language sql
stable
security definer set search_path = public
as $$
  select
    r.id,
    r.title,
    r.description,
    r.category,
    case when r.is_locked then null else r.google_drive_url end,
    r.thumbnail_url,
    r.is_locked,
    r.sort_order,
    r.created_at,
    r.grade_level,
    coalesce(p.full_name, 'ผู้ดูแลระบบ') as publisher_name,
    coalesce(p.role::text, 'admin') as publisher_role,
    s.name as publisher_school,
    r.view_count,
    r.like_count
  from public.learning_resources r
  left join public.profiles p on p.id = r.created_by
  left join public.schools s on s.id = p.school_id
  where r.is_published
  order by r.sort_order, r.created_at desc;
$$;

create or replace function public.record_resource_view(p_resource_id uuid)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  next_count integer;
begin
  update public.learning_resources
  set view_count = view_count + 1
  where id = p_resource_id
    and is_published = true
    and is_locked = false
  returning view_count into next_count;
  return coalesce(next_count, 0);
end;
$$;

create or replace function public.toggle_resource_like(p_resource_id uuid, p_delta integer)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  safe_delta integer;
  next_count integer;
begin
  safe_delta := case when p_delta >= 0 then 1 else -1 end;
  update public.learning_resources
  set like_count = greatest(0, like_count + safe_delta)
  where id = p_resource_id
    and is_published = true
  returning like_count into next_count;
  return coalesce(next_count, 0);
end;
$$;

grant execute on function public.get_public_learning_resources() to anon, authenticated;
grant execute on function public.record_resource_view(uuid) to anon, authenticated;
grant execute on function public.toggle_resource_like(uuid, integer) to anon, authenticated;
