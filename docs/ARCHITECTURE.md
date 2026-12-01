# Nimbo — Arquitetura

## 1. Visão geral

```
┌──────────────────────── Navegador ────────────────────────┐
│ Next.js (App Router, React 19)                            │
│  ├─ UI: Tailwind v4 + shadcn/ui + Lucide                  │
│  ├─ Editor: CodeMirror 6 (Live Preview / Source)          │
│  ├─ Estado servidor: TanStack Query (cache + mutations)   │
│  ├─ Estado UI: Zustand (abas, sidebar, painéis)           │
│  ├─ Rascunhos: IndexedDB (idb) — só recuperação           │
│  └─ features/*/service.ts ──┐                             │
└─────────────────────────────┼─────────────────────────────┘
                              │ supabase-js (JWT do usuário)
           ┌──────────────────┼──────────────────────────┐
           ▼                  ▼                          ▼
   Supabase Auth      PostgREST + RLS + RPC       Supabase Storage
                      (PostgreSQL 15+)            (bucket privado)
           ▲
┌──────────┴── Vercel (Next.js server) ──────────────────────┐
│ proxy.ts → refresca sessão e protege rotas                 │
│ Server Components → shell inicial, checagem de sessão      │
│ Server Actions → fluxos de auth (login, cadastro, reset)   │
│ Route Handler → /auth/confirm (troca de código/OTP)        │
└────────────────────────────────────────────────────────────┘
```

## 2. Decisão central: dados acessados direto do cliente, protegidos por RLS

O CRUD de notas, pastas, tags e anexos vai **direto do navegador ao Supabase**, usando o JWT do usuário.
O banco garante o isolamento via Row Level Security. As regras que envolvem várias tabelas ficam em
funções SQL (RPC) transacionais.

**Por quê:**

- **Latência:** o autosave fala direto com o Supabase. Não há um salto extra navegador → Vercel → Supabase.
- **Cota gratuita:** cada autosave seria uma invocação de função na Vercel Hobby. Indo direto, o consumo de funções fica perto de zero.
- **Segurança equivalente ou melhor:** RLS é aplicada pelo Postgres independentemente do caminho. Uma API intermediária não acrescentaria proteção, só mais superfície para erros de autorização.
- **Server Actions são endpoints públicos:** usá-las para CRUD exigiria revalidar a sessão em cada uma. O RLS já resolve isso.

**Onde o servidor Next.js é usado:** autenticação (cookies HttpOnly via `@supabase/ssr`), proteção de rotas
no `proxy.ts` (Next 16 renomeou `middleware.ts` para `proxy.ts`), renderização inicial e futuras operações
que precisem de segredo (nenhuma no MVP — a `service_role` key **nunca** é usada pelo app).

## 3. Camadas

| Camada | Local | Responsabilidade |
|--------|-------|------------------|
| UI | `src/components`, `src/app` | Apresentação, interação, acessibilidade. Sem regra de negócio. |
| Hooks de dados | `src/features/*/hooks.ts` | TanStack Query: cache, invalidação, otimismo. |
| Serviços | `src/features/*/service.ts` | Funções puras que recebem um `SupabaseClient` e executam queries/RPC. Validam entrada com Zod. Testáveis isoladamente. |
| Domínio | `src/lib/markdown`, `src/features/*/domain.ts` | Parsing de wikilinks, tags, frontmatter, caminhos, ordenação. Funções puras, 100% testadas. |
| Banco | `supabase/migrations` | Esquema, constraints, RLS, triggers e RPC transacionais. Última linha de defesa. |

## 4. Fluxos principais

### 4.1 Autosave e conflitos

1. Cada edição atualiza o buffer local e grava um **rascunho** no IndexedDB: `{noteId, content, baseVersion, updatedAt}`.
2. Debounce de 800 ms (com no máximo 5 s sem salvar durante digitação contínua) dispara `save_note(id, content, expected_version)`.
3. A RPC faz `UPDATE ... WHERE id = $1 AND version = $expected`, incrementa `version`, re-sincroniza links e tags e devolve a nova versão.
   - **Sucesso:** apaga o rascunho e mostra "Salvo".
   - **Conflito (0 linhas atualizadas):** mostra "Conflito" e abre um diálogo com três opções: *manter a minha versão* (sobrescreve conscientemente, usando a versão remota como base), *usar a versão do servidor* ou *salvar a minha como cópia*. Um diff lado a lado fica no roadmap P1. **Nunca há sobrescrita silenciosa.**
   - **Falha de rede:** retry com backoff exponencial (1 s → 30 s), status "Offline — alterações guardadas localmente". O app escuta o evento `online` para tentar de novo.
4. Ao abrir uma nota, se existir um rascunho mais novo que o servidor e com `baseVersion` igual à versão atual, ele é aplicado automaticamente. Se a versão divergir, aparece a opção de restaurar o rascunho, que passa pelo mesmo fluxo de conflito.
5. `beforeunload` avisa se houver alterações não confirmadas.

### 4.2 Links e tags

O parsing roda no cliente (`src/lib/markdown`), ignorando blocos e trechos de código. Na mesma RPC
`save_note`, a lista de links (`target_key` normalizado, alias e heading) e de tags é gravada de forma
atômica. Os links guardam a **chave do alvo** (título normalizado), e não o id: a resolução acontece na
consulta, então criar ou renomear uma nota resolve automaticamente os links pendentes. Detalhes em `DATABASE.md`.

### 4.2.1 Criação otimista
Notas e pastas recebem um id gerado no cliente e aparecem na hora. Operações dependentes aguardam o INSERT (ver TD-15).

### 4.3 Busca

A RPC `search_notes(query, filtros)` usa um `tsvector` (config `simple` + `unaccent` imutável, adequado
para conteúdo em português e inglês), `websearch_to_tsquery`, ranking por `ts_rank` com peso maior para o
título, `ts_headline` para destacar trechos e `pg_trgm` para correspondência aproximada em títulos.
Filtros: pasta (incluindo subpastas), tag e propriedade. O Quick Switcher usa a lista de títulos já em cache
no cliente, com busca fuzzy local, sem ir ao servidor.

### 4.4 Renderização de Markdown

- **Edição:** CodeMirror 6 com `@codemirror/lang-markdown` (GFM) e highlight de código via `@codemirror/language-data` (carregado sob demanda).
- **Live Preview:** um `ViewPlugin` próprio que oculta a sintaxe fora da linha do cursor e troca checklists, imagens, separadores e links por widgets. A sintaxe reaparece quando o cursor entra no trecho.
- **Leitura/preview:** `unified` → `remark-parse` → `remark-gfm` → `remark-math` → plugins próprios (callouts, wikilinks/embeds, tags, `==destaque==`) → `remark-rehype` → `rehype-raw` → `rehype-sanitize` (allowlist) → `rehype-katex` → `rehype-highlight` → React (`hast-util-to-jsx-runtime`). A sanitização acontece **antes** do KaTeX e do highlight; os plugins posteriores geram apenas HTML confiável.
- **Mermaid:** `import()` dinâmico só quando há um bloco `mermaid`, com `securityLevel: 'strict'`.

### 4.5 Anexos

Upload direto do cliente para o bucket privado `attachments`, no caminho `{user_id}/{uuid}/{nome-ascii}` (o nome real fica em `attachments.file_name`).
O bucket restringe tamanho e MIME types; as políticas de `storage.objects` só permitem acesso ao prefixo
`{auth.uid()}`. Os metadados vão para a tabela `attachments`. A nota referencia o anexo com
`![[nome.png]]` (estilo Obsidian) ou `![](nome.png)`, e a exibição usa URL assinada de curta duração com cache.

### 4.6 Importação e exportação

Tudo acontece no cliente, com `fflate` (zip leve e mantido):

- **Exportar:** gera a árvore `pasta/subpasta/Título.md` + `attachments/`, preservando frontmatter, wikilinks e tags.
- **Importar:** lê `.md` e `.zip`, recria a hierarquia de pastas, envia os anexos e insere as notas em lotes via RPC `import_notes`.

## 5. Estrutura de pastas

```
nimbo/
├── docs/                    # documentação (este arquivo, DATABASE, ROADMAP...)
├── public/
├── src/
│   ├── app/
│   │   ├── (auth)/          # login, cadastro, recuperar senha
│   │   ├── (app)/vault/     # app autenticado
│   │   ├── auth/confirm/    # route handler de confirmação
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ui/              # shadcn/ui (primitivos)
│   │   ├── editor/  explorer/  navigation/  notes/  settings/
│   ├── features/            # auth, notes, folders, tags, search, links, attachments, settings, portability
│   │   └── <feature>/{service.ts, hooks.ts, domain.ts, schemas.ts}
│   ├── lib/
│   │   ├── supabase/        # client.ts, server.ts, proxy.ts
│   │   ├── markdown/        # parsers e pipeline de renderização
│   │   └── utils/
│   ├── styles/themes.css    # tokens dos temas
│   └── types/database.ts    # gerado pelo `supabase gen types`
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   └── tests/               # testes pgTAP de RLS
├── tests/e2e/               # Playwright
└── .env.example        # (o proxy fica em src/proxy.ts)
```

## 6. Stack e versões (verificadas em 30/11/2026)

| Pacote | Versão | Uso |
|--------|--------|-----|
| Node.js | 26.x (local) | Runtime de desenvolvimento |
| next | 16.4 | Framework (App Router, Turbopack, `proxy.ts`) |
| react / react-dom | 19.3 | UI |
| typescript | 5.x (a do `create-next-app`) | Modo strict + `noUncheckedIndexedAccess` |
| tailwindcss | 4.3 | Estilos (configuração CSS-first) |
| shadcn (CLI) | 4.x | Primitivos acessíveis (Radix) copiados para `components/ui` |
| lucide-react | 1.x | Ícones |
| @supabase/supabase-js / @supabase/ssr | 2.120 / 0.12 | Cliente e sessão via cookies |
| codemirror + @codemirror/* | 6.x | Editor |
| @tanstack/react-query | 5.x | Cache de dados do servidor |
| zustand | 5.x | Estado de UI |
| zod | 4.x | Validação |
| unified / remark / rehype | 11 / 4–11 / 6–10 | Pipeline de Markdown |
| katex · mermaid | 0.19 · 12 | Matemática · diagramas (lazy) |
| yaml | 2.x | Frontmatter |
| fflate · idb | 0.8 · 8 | Zip · IndexedDB |
| cmdk · sonner | 1.x · 2.x | Paleta de comandos · toasts |
| vitest · @testing-library/react · @playwright/test | 5 · 16 · 1.65 | Testes |
| supabase CLI (via npx) | 3.x | Supabase local (Docker), migrations, tipos, testes de RLS |

A justificativa de cada dependência está em `TECHNICAL_DECISIONS.md`.

## 7. Hospedagem e limites gratuitos

| Serviço | Plano | Limites relevantes | Impacto no Nimbo |
|---------|-------|--------------------|------------------|
| Supabase | Free | 500 MB de banco · 1 GB de Storage · 5 GB de egress/mês · 50 mil MAU · 2 projetos ativos · **pausa após 7 dias sem atividade** · SMTP embutido com limite baixo de e-mails por hora | 500 MB comportam dezenas de milhares de notas de texto. O gargalo é o Storage (1 GB) com anexos. A pausa por inatividade é mitigada com uso regular ou um ping agendado (GitHub Actions). Para produção, configurar SMTP próprio (ex.: Resend free). |
| Vercel | Hobby | ~1 milhão de invocações/mês · banda limitada · uso **não comercial** · conta pausada se exceder | Como o CRUD vai direto ao Supabase, o consumo de funções é baixo. Se o produto virar comercial, migrar para Pro ou para Cloudflare. |
| Cloudflare Pages/Workers | Free | 100 mil requisições/dia nos Workers | Viável via adaptador OpenNext, mas com mais atrito com o Next 16. Fica como alternativa documentada. |

Os números foram consultados nas páginas oficiais de preços em novembro de 2026. Reverifique antes do deploy.

## 8. Riscos técnicos

| Risco | Prob. | Impacto | Mitigação |
|-------|-------|---------|-----------|
| Live Preview no CodeMirror é complexo (decorações, cursor, widgets) | Alta | Alto | Construir incrementalmente: começar com ocultação de marcadores e só então adicionar widgets. O Source Mode é sempre o fallback. Testes do plugin com `EditorState`. |
| Conflitos de edição entre dispositivos | Média | Alto | Versionamento otimista + rascunho local + diálogo de resolução. Testes E2E com duas abas. |
| XSS via Markdown, HTML embutido, links `javascript:` ou SVG | Média | Crítico | `rehype-sanitize` com schema restrito, protocolos permitidos, SVG enviado servido como download, Mermaid em modo strict, CSP. |
| Erro em políticas RLS vazando dados | Baixa | Crítico | RLS em todas as tabelas, testes pgTAP com dois usuários, teste E2E de isolamento, revisão das policies a cada migration. |
| Pausa do Supabase Free e limite de e-mails | Alta | Médio | Ping agendado; SMTP próprio; documentado em `DEPLOY`. |
| Bundle grande (CodeMirror, KaTeX, Mermaid) | Média | Médio | `dynamic import` por recurso, linguagens sob demanda, análise do bundle. |
| Árvore com milhares de itens | Baixa | Médio | Carregar só metadados; virtualização se passar de ~2 mil itens visíveis. |
| Breaking changes em versões muito recentes (Next 16, Tailwind 4, Zod 4) | Média | Baixo | Versões fixadas no lockfile; seguir a documentação oficial atual. |
