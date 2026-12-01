-- Isolamento entre usuários, constraints e RPC. Rode com: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(37);

-- Usuários de teste
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.dev', '{"display_name":"Ana"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.dev', '{}', 'authenticated', 'authenticated');

select is((select count(*)::int from profiles where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')), 2, 'trigger cria perfis');
select is((select display_name from profiles where id = '11111111-1111-1111-1111-111111111111'), 'Ana', 'nome vem do metadata');
select is((select theme from user_settings where user_id = '22222222-2222-2222-2222-222222222222'), 'nimbo-dark', 'tema padrão');

-- ── Usuário A ───────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

insert into folders (id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Estudos');
insert into folders (id, name, parent_id) values ('aaaaaaaa-0000-0000-0000-000000000002', 'UFABC', 'aaaaaaaa-0000-0000-0000-000000000001');

select lives_ok(
  $$ select create_note('Alvo', 'aaaaaaaa-0000-0000-0000-000000000002', 'conteúdo secreto de A', '{}', '[]', '{}') $$,
  'A cria nota'
);
select lives_ok(
  $$ select create_note('Fonte', null, 'veja [[alvo]] #UFABC', '{}', '[{"target":"Alvo"}]', '{UFABC}') $$,
  'A cria nota com link e tag'
);

select is((select count(*)::int from notes), 2, 'A vê as próprias notas');
select is((select version from notes where title = 'Alvo'), 1, 'versão inicial = 1');
select is((select count(*)::int from note_tags), 1, 'tag vinculada');
select is((select count(*)::int from get_backlinks((select id from notes where title = 'Alvo'))), 1, 'backlink resolvido por título (case-insensitive)');
select is(
  (select resolved_title from get_outgoing_links((select id from notes where title = 'Fonte'))),
  'Alvo', 'link de saída resolvido'
);

-- Concorrência otimista
select is(
  (select save_note((select id from notes where title = 'Alvo'), 'v2', 1) ->> 'status'),
  'saved', 'save com versão correta'
);
select is((select version from notes where title = 'Alvo'), 2, 'versão incrementada');
select is(
  (select save_note((select id from notes where title = 'Alvo'), 'sobrescrita', 1) ->> 'status'),
  'conflict', 'save com versão antiga gera conflito'
);
select is((select content from notes where title = 'Alvo'), 'v2', 'conflito não sobrescreve');

-- Busca
select is((select count(*)::int from search_notes('fonte')), 1, 'busca por título');
select is((select count(*)::int from search_notes('ALV')), 2, 'busca por prefixo, sem caixa, em título e conteúdo');
select is((select title from search_notes('ALV') limit 1), 'Alvo', 'match no título tem rank maior');
select is((select count(*)::int from search_notes('', null, 'ufabc')), 1, 'busca por tag');
select is((select count(*)::int from search_notes('', 'aaaaaaaa-0000-0000-0000-000000000001')), 1, 'busca por pasta é recursiva');

-- Constraints
select throws_ok(
  $$ insert into notes (title, folder_id) values ('alvo', 'aaaaaaaa-0000-0000-0000-000000000002') $$,
  '23505', null, 'título duplicado na mesma pasta (sem caixa)'
);
select lives_ok($$ insert into notes (title) values ('Alvo') $$, 'mesmo título em outra pasta é permitido');
select throws_ok($$ insert into folders (name) values ('a/b') $$, '23514', null, 'nome com / é rejeitado');
select throws_ok($$ insert into folders (name) values ('estudos') $$, '23505', null, 'pasta duplicada na raiz');
select throws_ok(
  $$ update folders set parent_id = 'aaaaaaaa-0000-0000-0000-000000000002' where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  '23514', null, 'ciclo de pastas é impedido'
);

-- ── Usuário B ───────────────────────────────────────────────
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select is((select count(*)::int from notes), 0, 'B não vê notas de A');
select is((select count(*)::int from folders), 0, 'B não vê pastas de A');
select is((select count(*)::int from tags), 0, 'B não vê tags de A');
select is((select count(*)::int from note_links), 0, 'B não vê links de A');
select is((select count(*)::int from profiles), 1, 'B vê só o próprio perfil');
select is((select count(*)::int from search_notes('secreto')), 0, 'busca de B não retorna notas de A');

update notes set content = 'hackeado' where title = 'Alvo';
delete from notes;
delete from folders;

select throws_ok(
  $$ insert into notes (title, folder_id) values ('Invasão', 'aaaaaaaa-0000-0000-0000-000000000001') $$,
  '23503', null, 'B não consegue criar nota na pasta de A (FK composta)'
);
select throws_ok(
  $$ insert into notes (title, user_id) values ('Falsa', '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'B não consegue inserir com user_id de A (RLS)'
);
select throws_ok(
  $$ select save_note((select id from notes limit 1), 'x', 1) $$,
  'P0002', null, 'save_note em nota inexistente para B'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('attachments', '11111111-1111-1111-1111-111111111111/x/a.png', '22222222-2222-2222-2222-222222222222') $$,
  '42501', null, 'B não grava no prefixo de A no Storage'
);

-- ── Verificação final como A ────────────────────────────────
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select content from notes where title = 'Alvo' and folder_id is not null), 'v2', 'update de B não teve efeito');
select is((select count(*)::int from notes), 3, 'delete de B não teve efeito');

-- ── anon ────────────────────────────────────────────────────
reset role;
set local role anon;
select throws_ok($$ select * from notes $$, '42501', null, 'anon não acessa tabelas');

select * from finish();
rollback;
