# Nimbo — Decisões técnicas

Formato: contexto → decisão → consequências. Novas decisões entram no fim da lista.

### TD-01 — CRUD direto do cliente para o Supabase, protegido por RLS
**Contexto:** o autosave gera muitas escritas; a Vercel Hobby limita invocações de funções; o RLS já isola os dados.
**Decisão:** os serviços em `features/*/service.ts` usam o cliente Supabase do navegador. O servidor Next cuida só de auth, proxy e renderização inicial.
**Consequências:** menor latência e custo. O RLS precisa estar correto e testado. As regras entre várias tabelas vão para RPC SQL.

### TD-02 — Concorrência otimista com `version`
**Decisão:** `save_note` só grava se `version` for igual à esperada; caso contrário, devolve `conflict`, e a UI pede a decisão do usuário.
**Alternativas descartadas:** last-write-wins (perde dados) e CRDT/Yjs (complexo demais para o MVP; fica para a colaboração no P2).

### TD-03 — Links ligados por `target_key` (nome), não por id
**Decisão:** a resolução acontece na consulta. Não há tabela de links não resolvidos.
**Consequência:** criar uma nota resolve links pendentes sem reprocessamento. Renomear exige reescrever os links (P1).

### TD-04 — Frontmatter no `content`; `properties` é um cache
**Decisão:** o Markdown é a fonte da verdade (portabilidade total). `properties jsonb` é derivado no salvamento e só serve para filtros.

### TD-05 — Busca com Postgres FTS (`simple` + `unaccent`) + `pg_trgm`
**Contexto:** as notas misturam português e inglês. O stemming em português prejudica termos em inglês e técnicos.
**Decisão:** config `simple` sem acentos, prefixo com `:*` e trigram para títulos. Sem serviço externo de busca.

### TD-06 — TanStack Query + Zustand
**Decisão:** o Query cuida do cache do servidor (árvore, notas, backlinks), com invalidação e otimismo. O Zustand guarda o estado efêmero de UI (abas, painéis).
**Por que não só Context/useState:** a invalidação entre o explorador, as abas e a busca ficaria ad hoc e cheia de bugs.

### TD-07 — Live Preview próprio sobre CodeMirror 6
**Contexto:** não há biblioteca madura e mantida de Live Preview estilo Obsidian. Editores WYSIWYG (TipTap, Milkdown) não preservam o Markdown byte a byte.
**Decisão:** CodeMirror 6 + `lang-markdown` + um ViewPlugin de decorações próprio. O texto no editor é sempre o Markdown real.

### TD-08 — Pipeline unified/remark/rehype para o modo leitura
**Decisão:** `remark-gfm`, `remark-math`, plugins próprios (wikilinks, callouts, embeds, tags), `rehype-sanitize` → `rehype-katex` → `rehype-highlight` (lowlight, mais leve que Shiki, com linguagens comuns).
**Mermaid** é carregado via `import()` sob demanda.

### TD-09 — fflate para ZIP
Mais leve e mais rápido que JSZip, mantido e sem dependências. Importação e exportação rodam no cliente (sem invocações de servidor).

### TD-10 — Hospedagem: Vercel Hobby + Supabase Free
Vercel é o alvo nativo do Next 16 (zero configuração). Cloudflare exigiria o OpenNext e tem mais atrito. Limitações: Hobby é para uso não comercial, e o Supabase pausa após 7 dias sem atividade (mitigado com ping agendado).

### TD-11 — Supabase local via Docker para desenvolvimento e testes
`npx supabase start` sobe Postgres, Auth e Storage locais. As migrations e os testes de RLS rodam sem tocar no projeto de produção. Os e-mails de desenvolvimento aparecem no Mailpit (porta 54324).

### TD-13 — Cache Components ligado (padrão do Next 16)
O `create-next-app` 16.4 habilita `cacheComponents` e `partialPrefetching`. As páginas de auth são estáticas; o vault é um shell estático
que carrega o app no cliente (`dynamic(..., { ssr: false })`), porque depende de IndexedDB, localStorage e CodeMirror. A leitura da
query string no login usa `useSyncExternalStore`, sem Suspense, para evitar um formulário vazio antes da hidratação.

### TD-14 — Recarga completa após login e logout
**Contexto:** o App Router do Next 16 mantém rotas visitadas ocultas na memória (React Activity). Após o logout, o DOM do vault
(com as notas) e o formulário de login (com a senha digitada) continuavam carregados, ainda que invisíveis.
**Decisão:** as Server Actions de auth devolvem `redirectTo`, e o cliente navega com `window.location.replace`.
**Consequência:** a sessão anterior é totalmente descartada, o que importa em computadores compartilhados. Custa uma recarga.

### TD-15 — Criação otimista de notas e pastas
O id é gerado no cliente (`crypto.randomUUID`), e o item aparece e abre na hora. Operações dependentes (primeiro save,
renomear, mover, criar dentro da pasta) aguardam o INSERT pendente. Se o servidor recusar, o item some do cache e a aba é fechada.
A RPC `create_note` aceita `p_id` (migration `20261201000001`).

### TD-16 — Primitivos de UI no estilo shadcn, escritos à mão
Os componentes em `components/ui` seguem o padrão do shadcn/ui (Radix + CVA + `cn`), mas foram escritos diretamente sobre os
tokens do Nimbo, em vez de gerados pela CLI. Isso evita sobrescrever o `globals.css` e duplicar tokens. Novos primitivos devem seguir o mesmo padrão.

### TD-17 — SVG não é aceito como anexo
SVG pode conter scripts. Mesmo servido de outro domínio (Storage), abrir a URL assinada executaria código. O MVP só aceita
formatos rasterizados, PDF, texto, áudio e vídeo. A lista fica no bucket, na constraint da tabela e no cliente.

### TD-12 — Sem Google Drive
O `.env.local` herdado tem credenciais do Google. Elas não são usadas: a especificação exclui o Drive. O usuário pode removê-las quando quiser.
