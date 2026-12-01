-- 1) create_note aceita um id gerado no cliente (criação otimista: a nota abre na hora).
-- 2) search_notes não inclui o frontmatter YAML nos trechos destacados.

drop function if exists public.create_note(text, uuid, text, jsonb, jsonb, text[]);

create or replace function public.create_note(
  p_title text,
  p_folder_id uuid default null,
  p_content text default '',
  p_properties jsonb default '{}'::jsonb,
  p_links jsonb default '[]'::jsonb,
  p_tags text[] default '{}',
  p_id uuid default null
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

  insert into public.notes (id, title, folder_id, content, properties)
  values (
    coalesce(p_id, gen_random_uuid()),
    p_title,
    p_folder_id,
    coalesce(p_content, ''),
    case when jsonb_typeof(p_properties) = 'object' then p_properties else '{}'::jsonb end
  )
  returning * into v_note;

  perform public.sync_note_refs(v_note.id, p_links, p_tags);
  return v_note;
end $$;

revoke execute on function public.create_note(text, uuid, text, jsonb, jsonb, text[], uuid) from public, anon;
grant execute on function public.create_note(text, uuid, text, jsonb, jsonb, text[], uuid) to authenticated;

-- Corpo da nota sem o frontmatter (para trechos de busca).
create or replace function public.note_body(p_content text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select regexp_replace(p_content, '^---[ \t]*\r?\n.*?\r?\n(---|\.\.\.)[ \t]*(\r?\n|$)', '', 's')
$$;

revoke execute on function public.note_body(text) from public, anon;
grant execute on function public.note_body(text) to authenticated;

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
         case when v_tsquery is null then left(public.note_body(n.content), 160)
              else ts_headline('simple', left(public.note_body(n.content), 20000), v_tsquery,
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
