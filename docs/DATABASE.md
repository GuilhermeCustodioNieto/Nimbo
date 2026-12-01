# Nimbo — Banco de dados

PostgreSQL 17 (Supabase). Todo o esquema fica em `supabase/migrations/`; este documento explica o modelo e as decisões.
Os tipos TypeScript são gerados com `npm run db:types` (`supabase gen types`).

## 1. Diagrama

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1"
  auth_users ||--|| user_settings : "1:1"
  auth_users ||--o{ folders : owns
  auth_users ||--o{ notes : owns
  folders ||--o{ folders : "parent_id"
  folders ||--o{ notes : "folder_id"
  notes ||--o{ note_links : "source_note_id"
  notes ||--o{ note_tags : ""
  tags ||--o{ note_tags : ""
  notes ||--o{ attachments : "note_id (opcional)"
```

## 2. Tabelas

Todas as tabelas privadas têm `user_id uuid not null default auth.uid()`, com FK para `auth.users`
e `on delete cascade` (excluir a conta apaga tudo).

### profiles
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | = `auth.users.id` |
| display_name | text | 1–80 caracteres |
| avatar_url | text | opcional |
| created_at / updated_at | timestamptz | `updated_at` mantido por trigger |

Criado automaticamente por um trigger em `auth.users` (`handle_new_user`, `security definer`, `search_path = ''`), junto com `user_settings`.

### folders
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid | |
| parent_id | uuid null | raiz = null |
| name | text | 1–255 caracteres, sem `/ \ : * ? " < > \|`, sem espaço nas pontas |
| name_key | text gerada | `lower(name)` |
| created_at / updated_at | timestamptz | |

- `unique (id, user_id)` permite a **FK composta** `(parent_id, user_id) → folders(id, user_id)`: o banco impede que a pasta-pai pertença a outro usuário.
- `unique nulls not distinct (user_id, parent_id, name_key)`: não há duas pastas com o mesmo nome no mesmo nível (inclusive na raiz).
- `on delete cascade` no pai: excluir uma pasta exclui as subpastas e as notas (a UI pede confirmação mostrando a contagem).
- Trigger `folders_prevent_cycle`: impede mover uma pasta para dentro dela mesma ou de uma descendente.

### notes
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid | |
| folder_id | uuid null | FK composta `(folder_id, user_id)`, `on delete cascade` |
| title | text | mesmas regras de nome de pasta |
| title_key | text gerada | `lower(title)`; usada na resolução de wikilinks |
| content | text | Markdown bruto, inclusive o frontmatter. Máximo de 2 MB |
| properties | jsonb | Cache do frontmatter parseado (para filtros). **Derivado** do `content` |
| version | integer | Concorrência otimista; incrementada a cada alteração de conteúdo |
| search | tsvector gerada | título (peso A) + conteúdo (peso B), `simple` + `unaccent` |
| created_at / updated_at | timestamptz | |

- `unique nulls not distinct (user_id, folder_id, title_key)`: equivale ao nome de arquivo único por pasta.
- **`metadata`: JSONB ou normalizado?** O frontmatter já vive no `content` (fonte da verdade, portátil). `properties jsonb` é apenas um cache consultável com índice GIN. Tags são normalizadas (`tags`/`note_tags`) porque são navegadas, contadas e renomeadas. Propriedades arbitrárias não justificam um modelo EAV.

### tags / note_tags
- `tags(id, user_id, name, name_key)` com `unique (user_id, name_key)`. Tags hierárquicas (`Programacao/Backend`) são guardadas pelo nome completo; a hierarquia é derivada pelo prefixo.
- `note_tags(note_id, tag_id, user_id)`, PK `(note_id, tag_id)`, com FKs compostas incluindo `user_id`.
- Tags órfãs são removidas por `save_note`.

### note_links
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | bigint identity | |
| user_id | uuid | |
| source_note_id | uuid | FK composta, cascade |
| target_key | text | título normalizado do alvo (`lower(trim(nome))`, sem `.md`) |
| target_heading | text null | `[[Nota#Título]]` |
| alias | text null | `[[Nota\|texto]]` |
| is_embed | boolean | `![[...]]` |
| position | integer | ordem no documento |

**Links não resolvidos:** não precisam de uma tabela separada. Como a ligação é feita por `target_key`, e não por
`target_note_id`, um link aponta para "um nome". Ele está resolvido quando existe uma nota com `title_key = target_key`.
Consequências:
- Criar a nota "X" resolve na hora todos os `[[X]]` pendentes, sem precisar de reprocessamento.
- Renomear uma nota faz os links antigos virarem pendentes (comportamento padrão do Obsidian com a atualização automática desligada). No P1, a reescrita automática dos links ao renomear será feita pela RPC `rename_note`.
- Backlinks: `note_links where target_key = nota.title_key`. Índice `(user_id, target_key)`.
- Ambiguidade (mesmo título em pastas diferentes): resolve para a nota na pasta mais rasa; empate → `created_at` mais antigo.

### user_settings
`user_id PK`, `theme text check (theme in ('nimbo-dark','midnight','crimson','nimbo-light'))`,
`editor jsonb`, `interface jsonb`, `keybindings jsonb`, `updated_at`. Os JSONBs são validados com Zod no cliente;
são preferências sem integridade relacional, então um esquema rígido não compensa.

### attachments
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid | |
| note_id | uuid null | FK composta; `on delete set null (note_id)` — o anexo pertence ao vault, como no Obsidian |
| file_name | text | único por usuário (sem diferenciar maiúsculas), para `![[arquivo.png]]` resolver de forma determinística |
| storage_path | text unique | `{user_id}/{id}/{file_name}` |
| mime_type | text | lista permitida (igual à do bucket) |
| size_bytes | bigint | 1 byte – 10 MB |
| created_at | timestamptz | |

## 3. Funções (RPC)

Todas são `security invoker` (o RLS se aplica), com `search_path = ''`.

| Função | Descrição |
|--------|-----------|
| `save_note(p_note_id, p_content, p_expected_version, p_properties, p_links, p_tags)` | Atualiza o conteúdo se `version = p_expected_version`; substitui links e tags de forma atômica; retorna `{status: 'saved'\|'conflict', version, updated_at}` |
| `search_notes(p_query, p_folder_id, p_tag, p_limit)` | Busca full-text com ranking e `ts_headline`; filtra por pasta (recursiva) e tag |
| `get_backlinks(p_note_id)` | Notas que apontam para a nota atual, com contexto |
| `get_outgoing_links(p_note_id)` | Links de saída com o id resolvido (ou null) |
| `tag_counts()` | Tags com contagem de notas |

## 4. Índices

- `folders (user_id, parent_id)` · `notes (user_id, folder_id)` · `notes (user_id, updated_at desc)`
- `notes using gin (search)` · `notes using gin (title gin_trgm_ops)` · `notes using gin (properties jsonb_path_ops)`
- `note_links (user_id, target_key)` · `note_links (source_note_id)` · `note_tags (tag_id)` · `attachments (note_id)`

## 5. RLS

Em todas as tabelas: `enable row level security`, policies `select/insert/update/delete` para o papel
`authenticated` com `user_id = (select auth.uid())`, tanto em `using` quanto em `with check`. Usar `select`
envolvendo `auth.uid()` faz o valor ser calculado uma vez por query, e não uma vez por linha.
O papel `anon` não tem nenhum privilégio nas tabelas.

Storage: bucket `attachments` privado, com limite de 10 MB e lista de MIME types permitidos. As policies de
`storage.objects` exigem `bucket_id = 'attachments'` e `(storage.foldername(name))[1] = (select auth.uid())::text`.

As FKs compostas com `user_id` garantem, além do RLS, que nenhuma referência cruze a fronteira entre usuários
(por exemplo, uma nota apontando para a pasta de outro usuário).

## 6. Testes

`supabase/tests/*.sql` (pgTAP, via `npm run test:db`): cria dois usuários e verifica que o usuário B não
consegue ler, inserir, alterar nem excluir dados de A, inclusive via RPC e Storage; valida constraints,
prevenção de ciclos e o conflito de versão.
