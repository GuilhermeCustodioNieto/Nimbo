-- Nimbo — esquema inicial
-- Ver docs/DATABASE.md para o racional de cada decisão.

-- ─────────────────────────────────────────────────────────────
-- Extensões e utilitários
-- ─────────────────────────────────────────────────────────────
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- unaccent não é IMMUTABLE; o wrapper com dicionário explícito pode ser usado em colunas geradas.
create or replace function public.f_unaccent(text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

-- Nome válido de pasta/nota: 1–255 chars, sem espaços nas pontas, sem caracteres
-- proibidos em sistemas de arquivos ou que quebram wikilinks.
create or replace function public.is_valid_item_name(p_name text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select p_name is not null
     and char_length(p_name) between 1 and 255
     and p_name = btrim(p_name)
     and p_name not in ('.', '..')
     and p_name !~ '[[:cntrl:]]'
     and char_length(translate(p_name, '\/:*?"<>|#^[]', '')) = char_length(p_name)
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ─────────────────────────────────────────────────────────────
-- profiles / user_settings
-- ─────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'nimbo-dark'
    check (theme in ('nimbo-dark', 'midnight', 'crimson', 'nimbo-light')),
  editor jsonb not null default '{}'::jsonb check (jsonb_typeof(editor) = 'object'),
  interface jsonb not null default '{}'::jsonb check (jsonb_typeof(interface) = 'object'),
  keybindings jsonb not null default '{}'::jsonb check (jsonb_typeof(keybindings) = 'object'),
  updated_at timestamptz not null default now()
);

create trigger user_settings_updated_at before update on public.user_settings
  for each row execute function public.set_updated_at();

-- Cria perfil e preferências ao cadastrar. SECURITY DEFINER é necessário porque roda
-- no contexto do Auth (sem auth.uid()); search_path vazio evita sequestro de objetos.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 80), '')
  );
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────
-- folders
-- ─────────────────────────────────────────────────────────────
create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid,
  name text not null check (public.is_valid_item_name(name)),
  name_key text generated always as (lower(name)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint folders_id_user_unique unique (id, user_id),
  constraint folders_parent_fk foreign key (parent_id, user_id)
    references public.folders (id, user_id) on delete cascade,
  constraint folders_name_unique unique nulls not distinct (user_id, parent_id, name_key)
);

create index folders_user_parent_idx on public.folders (user_id, parent_id);

create trigger folders_updated_at before update on public.folders
  for each row execute function public.set_updated_at();

create or replace function public.folders_prevent_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;
  if new.parent_id = new.id or exists (
    with recursive ancestors as (
      select f.id, f.parent_id from public.folders f where f.id = new.parent_id
      union all
      select f.id, f.parent_id from public.folders f join ancestors a on f.id = a.parent_id
    )
    select 1 from ancestors where id = new.id
  ) then
    raise exception 'A pasta não pode ser movida para dentro de si mesma'
      using errcode = '23514', constraint = 'folders_no_cycle';
  end if;
  return new;
end $$;

create trigger folders_no_cycle before insert or update of parent_id on public.folders
  for each row execute function public.folders_prevent_cycle();

-- ─────────────────────────────────────────────────────────────
-- notes
-- ─────────────────────────────────────────────────────────────
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  folder_id uuid,
  title text not null check (public.is_valid_item_name(title)),
  title_key text generated always as (lower(title)) stored,
  content text not null default '' check (octet_length(content) <= 2097152),
  properties jsonb not null default '{}'::jsonb check (jsonb_typeof(properties) = 'object'),
  version integer not null default 1,
  search tsvector generated always as (
    setweight(to_tsvector('simple', public.f_unaccent(title)), 'A') ||
    setweight(to_tsvector('simple', public.f_unaccent(left(content, 200000))), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notes_id_user_unique unique (id, user_id),
  constraint notes_folder_fk foreign key (folder_id, user_id)
    references public.folders (id, user_id) on delete cascade,
  constraint notes_title_unique unique nulls not distinct (user_id, folder_id, title_key)
);

create index notes_user_folder_idx on public.notes (user_id, folder_id);
create index notes_user_updated_idx on public.notes (user_id, updated_at desc);
create index notes_user_title_key_idx on public.notes (user_id, title_key);
create index notes_search_idx on public.notes using gin (search);
create index notes_title_trgm_idx on public.notes using gin (title extensions.gin_trgm_ops);
create index notes_properties_idx on public.notes using gin (properties jsonb_path_ops);

-- version é controlada pelo banco: começa em 1 e sobe a cada mudança de conteúdo.
create or replace function public.notes_manage_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  elsif new.content is distinct from old.content then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end $$;

create trigger notes_version before insert or update on public.notes
  for each row execute function public.notes_manage_version();

create trigger notes_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- tags / note_tags
-- ─────────────────────────────────────────────────────────────
create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200 and name ~ '^[^[:space:]#,]+$'),
  name_key text generated always as (lower(name)) stored,
  created_at timestamptz not null default now(),
  constraint tags_id_user_unique unique (id, user_id),
  constraint tags_name_unique unique (user_id, name_key)
);

create table public.note_tags (
  note_id uuid not null,
  tag_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (note_id, tag_id),
  constraint note_tags_note_fk foreign key (note_id, user_id)
    references public.notes (id, user_id) on delete cascade,
  constraint note_tags_tag_fk foreign key (tag_id, user_id)
    references public.tags (id, user_id) on delete cascade
);

create index note_tags_tag_idx on public.note_tags (tag_id);

-- ─────────────────────────────────────────────────────────────
-- note_links
-- ─────────────────────────────────────────────────────────────
create table public.note_links (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_note_id uuid not null,
  target_key text not null check (char_length(target_key) between 1 and 255),
  target_heading text check (target_heading is null or char_length(target_heading) <= 255),
  alias text check (alias is null or char_length(alias) <= 255),
  is_embed boolean not null default false,
  position integer not null default 0,
  constraint note_links_source_fk foreign key (source_note_id, user_id)
    references public.notes (id, user_id) on delete cascade
);

create index note_links_target_idx on public.note_links (user_id, target_key);
create index note_links_source_idx on public.note_links (source_note_id);

-- ─────────────────────────────────────────────────────────────
-- attachments
-- ─────────────────────────────────────────────────────────────
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid,
  file_name text not null check (public.is_valid_item_name(file_name)),
  file_name_key text generated always as (lower(file_name)) stored,
  storage_path text not null unique,
  mime_type text not null check (mime_type in (
    'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif',
    'application/pdf', 'text/plain', 'text/markdown',
    'audio/mpeg', 'audio/wav', 'video/mp4', 'video/webm'
  )),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  constraint attachments_path_owner check (storage_path like user_id::text || '/%'),
  constraint attachments_name_unique unique (user_id, file_name_key),
  constraint attachments_note_fk foreign key (note_id, user_id)
    references public.notes (id, user_id) on delete set null (note_id)
);

create index attachments_note_idx on public.attachments (note_id);

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.folders enable row level security;
alter table public.notes enable row level security;
alter table public.tags enable row level security;
alter table public.note_tags enable row level security;
alter table public.note_links enable row level security;
alter table public.attachments enable row level security;

-- profiles e user_settings: criados pelo trigger; o usuário só lê e altera os próprios.
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy user_settings_select_own on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_settings_update_own on public.user_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Tabelas de conteúdo: CRUD completo restrito ao dono.
do $$
declare
  t text;
begin
  foreach t in array array['folders', 'notes', 'tags', 'note_tags', 'note_links', 'attachments'] loop
    execute format(
      'create policy %1$s_select_own on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format(
      'create policy %1$s_insert_own on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy %1$s_update_own on public.%1$I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy %1$s_delete_own on public.%1$I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- O papel anon não acessa nada do esquema público.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- ─────────────────────────────────────────────────────────────
-- RPC
-- ─────────────────────────────────────────────────────────────

-- Substitui links e tags de uma nota (chamada por save_note/create_note).
create or replace function public.sync_note_refs(p_note_id uuid, p_links jsonb, p_tags text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tags text[];
begin
  delete from public.note_links where source_note_id = p_note_id;

  insert into public.note_links (user_id, source_note_id, target_key, target_heading, alias, is_embed, position)
  select v_uid,
         p_note_id,
         lower(btrim(l ->> 'target')),
         nullif(btrim(l ->> 'heading'), ''),
         nullif(btrim(l ->> 'alias'), ''),
         coalesce((l ->> 'embed')::boolean, false),
         ord::integer
  from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) with ordinality as t(l, ord)
  where jsonb_typeof(l) = 'object'
    and char_length(btrim(coalesce(l ->> 'target', ''))) between 1 and 255
  order by ord
  limit 5000;

  select coalesce(array_agg(distinct x), '{}')
    into v_tags
  from (
    select btrim(ltrim(tag, '#')) as x from unnest(coalesce(p_tags, '{}')) as tag
  ) s
  where char_length(x) between 1 and 200 and x ~ '^[^[:space:]#,]+$';

  insert into public.tags (user_id, name)
  select distinct on (lower(x)) v_uid, x from unnest(v_tags) as x
  on conflict (user_id, name_key) do nothing;

  delete from public.note_tags where note_id = p_note_id;

  insert into public.note_tags (note_id, tag_id, user_id)
  select p_note_id, tg.id, v_uid
  from public.tags tg
  where tg.user_id = v_uid
    and tg.name_key in (select lower(x) from unnest(v_tags) as x)
  on conflict do nothing;

  delete from public.tags tg
  where tg.user_id = v_uid
    and not exists (select 1 from public.note_tags nt where nt.tag_id = tg.id);
end $$;

-- Salva o conteúdo com concorrência otimista. Nunca sobrescreve uma versão mais nova.
create or replace function public.save_note(
  p_note_id uuid,
  p_content text,
  p_expected_version integer,
  p_properties jsonb default '{}'::jsonb,
  p_links jsonb default '[]'::jsonb,
  p_tags text[] default '{}'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_version integer;
  v_updated_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  update public.notes
     set content = p_content,
         properties = case when jsonb_typeof(p_properties) = 'object' then p_properties else '{}'::jsonb end
   where id = p_note_id
     and version = p_expected_version
  returning version, updated_at into v_version, v_updated_at;

  if not found then
    select n.version, n.updated_at into v_version, v_updated_at
      from public.notes n where n.id = p_note_id;
    if not found then
      raise exception 'note not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object('status', 'conflict', 'version', v_version, 'updated_at', v_updated_at);
  end if;

  perform public.sync_note_refs(p_note_id, p_links, p_tags);
  return jsonb_build_object('status', 'saved', 'version', v_version, 'updated_at', v_updated_at);
end $$;

-- Cria uma nota já com conteúdo (templates, importação, duplicação).
create or replace function public.create_note(
  p_title text,
  p_folder_id uuid default null,
  p_content text default '',
  p_properties jsonb default '{}'::jsonb,
  p_links jsonb default '[]'::jsonb,
  p_tags text[] default '{}'
)
returns public.notes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_note public.notes;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  insert into public.notes (title, folder_id, content, properties)
  values (
    p_title,
    p_folder_id,
    coalesce(p_content, ''),
    case when jsonb_typeof(p_properties) = 'object' then p_properties else '{}'::jsonb end
  )
  returning * into v_note;

  perform public.sync_note_refs(v_note.id, p_links, p_tags);
  return v_note;
end $$;

-- Profundidade de uma pasta (raiz = 0). Usada para desempatar a resolução de links.
create or replace function public.folder_depth(p_folder_id uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  with recursive chain as (
    select f.id, f.parent_id, 1 as depth from public.folders f where f.id = p_folder_id
    union all
    select f.id, f.parent_id, c.depth + 1 from public.folders f join chain c on f.id = c.parent_id
  )
  select coalesce(max(depth), 0) from chain
$$;

-- Busca full-text com prefixo, filtros por pasta (recursiva) e tag.
-- Os trechos destacados usam os caracteres U+E000/U+E001 como marcadores; o cliente os converte
-- em <mark> sem interpretar HTML (evita XSS).
create or replace function public.search_notes(
  p_query text,
  p_folder_id uuid default null,
  p_tag text default null,
  p_limit integer default 50
)
returns table (
  id uuid,
  title text,
  folder_id uuid,
  updated_at timestamptz,
  rank real,
  snippet text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_query text := btrim(coalesce(p_query, ''));
  v_tsquery tsquery;
  v_like text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if v_query <> '' then
    select to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' & '))
      into v_tsquery
    from regexp_split_to_table(lower(public.f_unaccent(v_query)), '[^[:alnum:]_]+') as w
    where w <> '';
    v_like := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with recursive scope as (
    select f.id from public.folders f where f.id = p_folder_id and f.user_id = v_uid
    union all
    select f.id from public.folders f join scope s on f.parent_id = s.id
  )
  select n.id,
         n.title,
         n.folder_id,
         n.updated_at,
         case when v_tsquery is null then 0::real else ts_rank(n.search, v_tsquery) end
           + case when v_like is not null and n.title ilike v_like then 1::real else 0::real end as rank,
         case when v_tsquery is null then left(n.content, 160)
              else ts_headline('simple', left(n.content, 20000), v_tsquery,
                     'StartSel=' || chr(57344) || ', StopSel=' || chr(57345)
                     || ', MaxWords=28, MinWords=8, MaxFragments=2, FragmentDelimiter=" … "')
         end as snippet
  from public.notes n
  where n.user_id = v_uid
    and (v_query = '' or (v_tsquery is not null and n.search @@ v_tsquery) or n.title ilike v_like)
    and (p_folder_id is null or n.folder_id in (select s.id from scope s))
    and (p_tag is null or exists (
          select 1 from public.note_tags nt join public.tags t on t.id = nt.tag_id
          where nt.note_id = n.id
            and (t.name_key = lower(p_tag) or t.name_key like lower(p_tag) || '/%')))
  order by rank desc, n.updated_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

-- Notas que apontam para a nota informada.
create or replace function public.get_backlinks(p_note_id uuid)
returns table (note_id uuid, title text, folder_id uuid, link_count bigint, snippet text)
language sql
stable
security invoker
set search_path = ''
as $$
  select src.id,
         src.title,
         src.folder_id,
         count(*) as link_count,
         substr(src.content,
                greatest(1, strpos(lower(src.content), '[[' || target.title_key) - 60),
                200) as snippet
  from public.notes target
  join public.note_links l on l.user_id = target.user_id and l.target_key = target.title_key
  join public.notes src on src.id = l.source_note_id
  where target.id = p_note_id
    and src.id <> target.id
  group by src.id, src.title, src.folder_id, src.content, target.title_key
  order by src.title
$$;

-- Links de saída com o id resolvido (null = link pendente). Ambiguidade: pasta mais rasa, depois a mais antiga.
create or replace function public.get_outgoing_links(p_note_id uuid)
returns table (target_key text, target_heading text, alias text, is_embed boolean, resolved_note_id uuid, resolved_title text)
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct on (l.target_key, l.target_heading, l.is_embed)
         l.target_key, l.target_heading, l.alias, l.is_embed, n.id, n.title
  from public.note_links l
  left join public.notes n on n.user_id = l.user_id and n.title_key = l.target_key
  where l.source_note_id = p_note_id
  order by l.target_key, l.target_heading, l.is_embed,
           public.folder_depth(n.folder_id), n.created_at
$$;

create or replace function public.tag_counts()
returns table (name text, note_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.name, count(nt.note_id)
  from public.tags t
  join public.note_tags nt on nt.tag_id = t.id
  where t.user_id = (select auth.uid())
  group by t.name
  order by lower(t.name)
$$;

-- Funções: só usuários autenticados executam; funções internas não são expostas.
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.save_note(uuid, text, integer, jsonb, jsonb, text[]),
  public.create_note(text, uuid, text, jsonb, jsonb, text[]),
  public.sync_note_refs(uuid, jsonb, text[]),
  public.search_notes(text, uuid, text, integer),
  public.get_backlinks(uuid),
  public.get_outgoing_links(uuid),
  public.tag_counts(),
  public.folder_depth(uuid),
  public.f_unaccent(text),
  public.is_valid_item_name(text)
to authenticated;
revoke execute on function public.handle_new_user() from authenticated;

-- ─────────────────────────────────────────────────────────────
-- Storage
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments', 'attachments', false, 10485760,
  array[
    'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif',
    'application/pdf', 'text/plain', 'text/markdown',
    'audio/mpeg', 'audio/wav', 'video/mp4', 'video/webm'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy attachments_objects_select_own on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attachments_objects_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attachments_objects_update_own on storage.objects for update to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attachments_objects_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
