-- Cerno cloud sync schema: local-first optional accounts (Postgres + Storage + strict RLS).
-- Two public tables (`sync_docs`, `studies`) + one private Storage bucket (`studies`)
-- + atomic account deletion guard (`delete_my_account`).

-- 0. Harden default privileges in `public` (nothing auto-exposed to anon or public).
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;
alter default privileges for role postgres
  revoke execute on functions from public;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 1. Mutable state per scope (at most 9 rows per user: prefs, ex, and 7 workbook bands).
create table public.sync_docs (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  scope      text        not null,
  rev        integer     not null default 1,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),

  primary key (user_id, scope),

  constraint sync_docs_scope check (scope in (
    'prefs', 'ex',
    'wb:600-800', 'wb:800-1000', 'wb:1000-1200', 'wb:1200-1400',
    'wb:1400-1600', 'wb:1600-1800', 'wb:1800-2000'
  )),
  constraint sync_docs_shape check (jsonb_typeof(data) = 'object'),
  constraint sync_docs_size  check (
    octet_length(data::text) <= case scope
      when 'prefs' then 4096
      when 'ex'    then 65536
      else 32768
    end
  )
);

create function private.sync_docs_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.updated_at > pg_catalog.clock_timestamp() - interval '2 seconds' then
    raise sqlstate 'PT429' using message = 'sync_too_fast';
  end if;
  new.rev := old.rev + 1;
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end $$;

create trigger sync_docs_before_update
  before update on public.sync_docs
  for each row execute function private.sync_docs_before_update();

-- 2. Study history + active Storage blob index (append/delete-only, latest 30 rows per user).
create table public.studies (
  user_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  built_at      timestamptz not null,
  source        text        not null,
  player        text        not null,
  folio_version smallint    not null,
  summary       jsonb       not null,

  -- Slot of the gzipped SavedStudy blob in Storage (0 = active study; null = history only).
  -- Supporting multiple saved studies later only requires widening this CHECK (e.g. between 0 and 4).
  blob_slot     smallint,
  blob_bytes    integer,
  blob_sha256   text,

  created_at    timestamptz not null default now(),

  primary key (user_id, built_at),

  constraint studies_clock   check (built_at <= created_at + interval '24 hours'),
  constraint studies_source  check (source in ('chesscom', 'lichess', 'pgn')),
  constraint studies_player  check (char_length(player) between 1 and 80),
  constraint studies_version check (folio_version > 0),
  constraint studies_slot    check (blob_slot = 0),
  constraint studies_blob    check (
    (blob_slot is null and blob_bytes is null and blob_sha256 is null)
    or (
      blob_slot is not null
      and blob_bytes between 1 and 1048576
      and blob_sha256 ~ '^[0-9a-f]{64}$'
    )
  ),
  constraint studies_summary check (
    jsonb_typeof(summary) = 'object'
    and octet_length(summary::text) <= 24576
  )
);

create function private.studies_keep_latest() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.studies s
   where s.user_id = new.user_id
     and s.built_at <= (
       select x.built_at from public.studies x
        where x.user_id = new.user_id
        order by x.built_at desc
        offset 30 limit 1
     );
  return null;
end $$;

create trigger studies_keep_latest
  after insert on public.studies
  for each row execute function private.studies_keep_latest();

-- 3. Strict RLS + column-level grants (clients cannot spoof user_id, rev, or created_at).
alter table public.sync_docs enable row level security;
alter table public.studies   enable row level security;

create policy "own docs" on public.sync_docs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "own studies" on public.studies
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.sync_docs, public.studies
  from public, anon, authenticated, service_role;

grant select, insert (scope, data), update (data)
  on public.sync_docs to authenticated;

grant select, insert (built_at, source, player, folio_version, summary, blob_slot, blob_bytes, blob_sha256), delete
  on public.studies to authenticated;

-- 4. Private Storage bucket (max 1 MiB gzip; uploads restricted to `<uid>/<blob_slot>.json.gz` of an own row).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studies', 'studies', false, 1048576, array['application/gzip'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "own study files" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'studies'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'studies'
    and exists (
      select 1 from public.studies s
       where s.user_id = (select auth.uid())
         and s.blob_slot is not null
         and objects.name = s.user_id::text || '/' || s.blob_slot::text || '.json.gz'
    )
  );

-- 5. Account deletion guard (refuses with HTTP 409 while any Storage file remains for this user).
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise sqlstate 'PT401' using message = 'not_signed_in';
  end if;
  if exists (
    select 1 from storage.objects o
     where o.bucket_id = 'studies'
       and (storage.foldername(o.name))[1] = uid::text
  ) then
    raise sqlstate 'PT409' using message = 'storage_not_empty';
  end if;
  delete from auth.users where id = uid;
end $$;

revoke all on function public.delete_my_account()
  from public, anon, authenticated, service_role;
grant execute on function public.delete_my_account()
  to authenticated;
