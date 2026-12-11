-- Run this in Supabase SQL Editor.
-- MVP username/password mapping uses a synthetic internal email alias.
-- Disable Email confirmations in Authentication > Providers > Email.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled',
  data jsonb not null default '{}'::jsonb,
  is_published boolean not null default false,
  ai_generated boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migration for existing installations:
alter table public.projects add column if not exists ai_generated boolean not null default false;

create index if not exists projects_published_idx on public.projects (is_published, updated_at desc);

alter table public.profiles enable row level security;
alter table public.projects enable row level security;

create policy "Profiles are publicly readable"
on public.profiles for select using (true);

create policy "Users can create their profile"
on public.profiles for insert with check (auth.uid() = id);

create policy "Users can update their profile"
on public.profiles for update using (auth.uid() = id);

create policy "Owners can read their projects and everyone can read published projects"
on public.projects for select
using (auth.uid() = owner_id or is_published = true);

create policy "Owners can insert projects"
on public.projects for insert
with check (auth.uid() = owner_id);

create policy "Owners can update projects"
on public.projects for update
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

create policy "Owners can delete projects"
on public.projects for delete
using (auth.uid() = owner_id);

-- Create a profile automatically from auth metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Storage buckets for public game thumbnails and asset files.
-- The legacy "mavora-assets" bucket is kept for backwards compatibility.
insert into storage.buckets (id, name, public)
values ('goldbox-assets', 'goldbox-assets', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('mavora-assets', 'mavora-assets', true)
on conflict (id) do nothing;

create policy "Public can view GoldBox assets"
on storage.objects for select
using (bucket_id = 'goldbox-assets');

create policy "Authenticated users can upload GoldBox assets"
on storage.objects for insert
to authenticated
with check (bucket_id = 'goldbox-assets' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can update their own GoldBox assets"
on storage.objects for update
to authenticated
using (bucket_id = 'goldbox-assets' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'goldbox-assets' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can delete their own GoldBox assets"
on storage.objects for delete
to authenticated
using (bucket_id = 'goldbox-assets' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Public can view MAVORA assets"
on storage.objects for select
using (bucket_id = 'mavora-assets');

create policy "Authenticated users can upload MAVORA assets"
on storage.objects for insert
to authenticated
with check (bucket_id = 'mavora-assets' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can update their own MAVORA assets"
on storage.objects for update
to authenticated
using (bucket_id = 'mavora-assets' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'mavora-assets' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can delete their own MAVORA assets"
on storage.objects for delete
to authenticated
using (bucket_id = 'mavora-assets' and (storage.foldername(name))[1] = auth.uid()::text);