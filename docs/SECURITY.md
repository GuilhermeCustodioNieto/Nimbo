# Nimbo — Segurança

## Modelo de ameaças (resumo)

| Ameaça | Controle |
|--------|----------|
| Usuário acessa dados de outro | RLS em todas as tabelas e no Storage; FKs compostas com `user_id`; testes pgTAP e E2E de isolamento |
| XSS via conteúdo da nota (HTML embutido, `javascript:`, SVG, Mermaid, KaTeX) | `rehype-sanitize` com schema restrito antes de qualquer plugin que gere HTML; só `http`, `https`, `mailto` e links internos; Mermaid em `securityLevel: 'strict'`; KaTeX com `trust: false`; CSP |
| Upload malicioso | Bucket privado; tamanho (10 MB) e MIME validados no bucket, na constraint da tabela **e** no cliente (extensão e tipo precisam concordar); SVG/HTML não são aceitos; chave de Storage só com caracteres seguros; URLs assinadas (1 h) |
| SQL Injection | Só PostgREST/RPC parametrizados; nada de SQL dinâmico nas funções; `search_path = ''` |
| Estado de outro usuário em memória | Login e logout fazem recarga completa da página (o App Router mantém rotas antigas ocultas); rascunhos locais e o estado do workspace são apagados no logout |
| Sequestro de sessão | Cookies HttpOnly gerenciados pelo `@supabase/ssr`; `getClaims()` (JWT validado) no servidor, nunca `getSession()` para autorização |
| Vazamento de segredos | Só `NEXT_PUBLIC_SUPABASE_URL` e a chave publishable/anon vão para o cliente. A `service_role` não é usada pelo app e nunca vai para o cliente nem para o repositório. `.env*` no `.gitignore` |
| Exposição de erros | Mensagens genéricas na UI; detalhes só no log do servidor; erros do Postgres mapeados para códigos de domínio |
| Abuso de autenticação | Rate limits do Supabase Auth; confirmação de e-mail; política de senha (mínimo 8 caracteres + verificação de senhas vazadas, se disponível no plano) |
| CSRF em Server Actions | Proteção nativa do Next (checagem de Origin); as actions revalidam a sessão |
| Open redirect após login | O parâmetro `next` só aceita caminhos relativos que começam com `/` (e não com `//`) |

## Decisões

1. **RLS é a fronteira de segurança.** O cliente fala direto com o Supabase. Qualquer verificação feita no frontend é só de UX.
2. **Funções `security definer`** somente quando inevitável (o trigger de criação de perfil), sempre com `search_path = ''` e sem exposição via API.
3. **Sanitização na renderização, não no armazenamento.** O conteúdo é guardado exatamente como foi escrito (portabilidade) e sanitizado sempre que é renderizado.
4. **Cabeçalhos HTTP** (`next.config.ts`): `Content-Security-Policy` sem nonces (script-src `'self' 'unsafe-inline'`, exigido pelo Next sem nonce; img-src próprio + Supabase + `data:`/`blob:` + https para imagens externas; connect-src só para o Supabase; `object-src 'none'`; `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy` restritiva. Melhoria futura: CSP com nonce (exige renderização dinâmica).
5. **Imagens externas nas notas** são permitidas (`https:`), com `referrerpolicy="no-referrer"` e `loading="lazy"`.

6. **Trechos de busca** chegam do servidor com marcadores U+E000/U+E001 (não HTML) e são convertidos em `<mark>` pelo React, sem `innerHTML`.
7. **Mermaid** roda com `securityLevel: 'strict'` (DOMPurify interno); é o único `dangerouslySetInnerHTML` com conteúdo derivado da nota.
8. **Testes de segurança automatizados:** 9 vetores de XSS no pipeline (`pipeline.test.ts`), isolamento por RLS/Storage (`supabase/tests`) e E2E de isolamento entre contas.

## Checklist por PR

- [ ] Toda tabela nova tem RLS e policies para as quatro operações, além de um teste.
- [ ] Nenhum segredo no código; `.env.example` atualizado.
- [ ] Entradas validadas com Zod no serviço.
- [ ] Nenhum `dangerouslySetInnerHTML` com conteúdo não sanitizado.
- [ ] Erros não expõem detalhes internos.
