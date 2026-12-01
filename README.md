# Nimbo

Gerenciamento de conhecimento pessoal no navegador, inspirado no Obsidian: notas em Markdown, pastas,
wikilinks, backlinks, tags, busca e temas. Não exige instalação nem extensão, e os dados ficam na
nuvem (Supabase) em Markdown puro, exportável a qualquer momento.

## Funcionalidades

- **Contas:** cadastro, login, logout, recuperação de senha, rotas protegidas e isolamento total entre usuários (RLS).
- **Vault:** pastas e subpastas; criar, renomear, duplicar, mover (arrastar e soltar ou "Mover para…") e excluir; ordenação; abas.
- **Editor:** CodeMirror 6 com três modos: **Live Preview**, **Código-fonte** e **Leitura**. Atalhos: `Ctrl+B/I/K/E`, `Ctrl+Enter` (tarefa), `Ctrl+F` (buscar na nota), `Ctrl+S`.
- **Markdown:** CommonMark, GFM (tabelas, tarefas, tachado), callouts `> [!tip]`, `==destaque==`, KaTeX, Mermaid, syntax highlighting e HTML sanitizado.
- **Conhecimento:** `[[wikilinks]]` com autocompletar, backlinks, links de saída, sumário, `#tags` (inclusive hierárquicas), frontmatter YAML, busca full-text com destaque, Quick Switcher (`Ctrl+O`), paleta de comandos (`Ctrl+P`) e nota do dia (`Ctrl+Shift+D`).
- **Salvamento:** autosave com debounce, indicador de estado, rascunho local (IndexedDB), modo offline com nova tentativa automática e **detecção de conflitos** (nada é sobrescrito sem confirmação).
- **Anexos:** imagens, PDFs, áudio e vídeo (até 10 MB) por botão, colar ou arrastar; embeds `![[imagem.png]]`.
- **Portabilidade:** exportar nota (`.md`) ou o vault inteiro (`.zip` no formato do Obsidian); importar `.md`, pastas ou `.zip`.
- **Temas:** Nimbo Dark, Midnight, Crimson e Nimbo Light, salvos na conta. Interface responsiva (desktop, tablet e celular).

## Stack

Next.js 16 · React 19 · TypeScript (strict) · Tailwind CSS 4 · Radix/shadcn · CodeMirror 6 · TanStack Query ·
Zustand · Zod · unified/remark/rehype · Supabase (PostgreSQL, Auth, Storage) · Vitest · Testing Library · Playwright.

As decisões de arquitetura estão em [`docs/`](docs/CLAUDE.md).

## Desenvolvimento local

Requisitos: Node.js 20.9 ou superior e Docker (para o Supabase local).

```bash
npm install
npm run db:start          # sobe Postgres, Auth, Storage e Mailpit locais e aplica as migrations
cp .env.example .env.local
# Preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY com a saída de:
npx supabase status -o env
npm run dev               # http://localhost:3000
```

E-mails locais (confirmação e recuperação de senha) chegam no Mailpit: <http://127.0.0.1:54324>.

## Scripts

| Comando | Descrição |
|---------|-----------|
| `npm run dev` / `build` / `start` | Desenvolvimento, build e servidor de produção |
| `npm run lint` · `typecheck` · `format` | Qualidade de código |
| `npm test` | Testes unitários e de componentes (Vitest) |
| `npm run test:db` | Testes de RLS e regras do banco (pgTAP) |
| `npm run test:e2e` | Testes ponta a ponta (Playwright; requer `db:start`) |
| `npm run db:start` · `db:stop` · `db:reset` | Supabase local |
| `npm run db:types` | Regenera `src/types/database.ts` a partir do banco local |

Os testes E2E usam a porta `3100` por padrão (`E2E_PORT` muda a porta; `E2E_BASE_URL` aponta para um servidor existente).

## Deploy

Veja [docs/DEPLOY.md](docs/DEPLOY.md) (Vercel + Supabase, ambos no plano gratuito).

## Licença

Uso pessoal. Defina uma licença antes de publicar o código.
