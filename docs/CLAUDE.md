# Nimbo — Guia para o Claude Code

Nimbo é um app web de PKM inspirado no Obsidian: notas em Markdown, pastas, wikilinks, busca e temas, 100% no navegador, com dados no Supabase.

## Documentação

| Arquivo | Conteúdo |
|---------|----------|
| [REQUIREMENTS.md](REQUIREMENTS.md) | Escopo P0/P1/P2, critérios de aceitação, premissas |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Camadas, fluxos (autosave, links, busca, render), estrutura de pastas, stack, limites gratuitos, riscos |
| [DATABASE.md](DATABASE.md) | Modelo relacional, RLS, RPC, índices |
| [SECURITY.md](SECURITY.md) | Ameaças, controles, checklist por PR |
| [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) | Decisões técnicas (TD-xx) |
| [ROADMAP.md](ROADMAP.md) | Fases, entregas, status |

## Stack

Next.js 16 (App Router, `proxy.ts`) · React 19 · TypeScript strict · Tailwind 4 · shadcn/ui · Lucide ·
CodeMirror 6 · TanStack Query · Zustand · Zod · Supabase (Postgres, Auth, Storage) · Vitest · RTL · Playwright.

## Regras do projeto

- O CRUD vai **direto do cliente ao Supabase**, protegido por RLS (TD-01). Regras que tocam várias tabelas viram RPC SQL em `supabase/migrations`.
- Toda tabela nova precisa de RLS + policies + teste em `supabase/tests`.
- Nunca usar a `service_role` key no app. Nunca commitar `.env*` (exceto `.env.example`).
- O conteúdo da nota é Markdown puro e é a fonte da verdade. Nada de formato proprietário.
- Salvar notas sempre via `save_note` com `expected_version`. Nunca sobrescrever conteúdo silenciosamente.
- Renderizar Markdown só pelo pipeline em `src/lib/markdown` (sanitizado). Nada de `dangerouslySetInnerHTML` com HTML não sanitizado.
- Regras de negócio ficam em `features/*/service.ts` e `domain.ts`, não em componentes.
- Textos da UI em pt-BR.
- Ao concluir uma entrega: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` e atualizar o `ROADMAP.md`.

## Comandos

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run lint` / `npm run typecheck` / `npm run format` | Qualidade |
| `npm test` | Testes unitários e de componentes (Vitest) |
| `npm run test:e2e` | Playwright (requer Supabase local + app rodando) |
| `npm run db:start` / `db:stop` / `db:reset` | Supabase local (Docker) |
| `npm run test:db` | Testes pgTAP de RLS |
| `npm run db:types` | Gera `src/types/database.ts` |
