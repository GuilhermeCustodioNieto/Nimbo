# Nimbo — Deploy (Vercel + Supabase)

O deploy depende de contas suas no Supabase e na Vercel. Nenhuma credencial é versionada.

## 1. Supabase (produção)

1. Crie um projeto em <https://supabase.com/dashboard> (plano Free). Anote a senha do banco.
2. Vincule e aplique as migrations a partir do repositório:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-do-projeto>
   npx supabase db push
   ```
   Isso cria tabelas, RLS, funções e o bucket privado `attachments` com as políticas de Storage.
3. **Authentication → URL Configuration**
   - Site URL: `https://<seu-dominio>`
   - Redirect URLs: `https://<seu-dominio>/auth/confirm`
4. **Authentication → Providers → Email**: mantenha *Confirm email* ligado. Em *Password requirements*, use no mínimo 8 caracteres, com letras e dígitos.
5. **Authentication → Email Templates**: nos templates *Confirm signup* e *Reset password*, use o fluxo `token_hash` (recomendado para SSR):
   - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/vault`
   - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`
6. **SMTP próprio (recomendado):** o SMTP embutido do plano Free envia poucos e-mails por hora. Configure um provedor (por exemplo, Resend, com plano gratuito) em *Project Settings → Auth → SMTP*.
7. Copie a **Project URL** e a **Publishable key** em *Project Settings → API*. **Não** use a `service_role`/secret key no app.

## 2. Vercel

1. Importe o repositório em <https://vercel.com/new> (framework: Next.js, plano Hobby).
2. Configure as variáveis de ambiente (Production e Preview):

   | Variável | Valor |
   |----------|-------|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL do Supabase |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
   | `NEXT_PUBLIC_SITE_URL` | `https://<seu-dominio>` |

3. Faça o deploy. O build roda `next build`; o `proxy.ts` protege as rotas.
4. Domínio próprio (opcional): *Settings → Domains*. Depois, atualize a Site URL e as Redirect URLs no Supabase.

## 3. Verificação pós-deploy

- [ ] Cadastro envia e-mail de confirmação e o link abre `/vault`.
- [ ] Login, logout e recuperação de senha funcionam.
- [ ] Criar nota, editar, recarregar: o conteúdo persiste.
- [ ] Anexar uma imagem e vê-la no modo leitura.
- [ ] Exportar o vault em `.zip`.
- [ ] Os cabeçalhos de segurança estão presentes (`curl -I https://<seu-dominio>/login`: CSP, nosniff, frame-ancestors).
- [ ] Rodar os testes E2E contra a produção com uma conta de teste: `E2E_BASE_URL=https://<seu-dominio> npm run test:e2e` (os testes criam contas; com confirmação de e-mail ligada, use um ambiente de preview com confirmação desligada).

## 4. Limites dos planos gratuitos (consultados em 11/2026)

| Serviço | Limite | Mitigação |
|---------|--------|-----------|
| Supabase Free | 500 MB de banco, 1 GB de Storage, 5 GB de egress/mês, 50 mil MAU, 2 projetos | Anexos são o principal consumo: monitore em *Usage* |
| Supabase Free | **Pausa após 7 dias sem atividade** | Use o app regularmente ou ative o workflow `keepalive` (abaixo) |
| Supabase Free | SMTP embutido com limite baixo | SMTP próprio |
| Vercel Hobby | Uso não comercial; cota de invocações e banda | O CRUD vai direto ao Supabase, então o consumo de funções é mínimo |

### Keep-alive opcional

O workflow `.github/workflows/keepalive.yml` faz uma requisição leve a cada 3 dias. Para ativá-lo,
crie os secrets `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` no repositório do GitHub. Sem os secrets,
ele não faz nada.

## 5. Rollback

- **App:** na Vercel, *Deployments → Promote* em um deploy anterior.
- **Banco:** as migrations são aditivas. Para reverter, crie uma nova migration de correção; nunca edite migrations já aplicadas em produção. Faça backup antes de mudanças destrutivas (o plano Free não tem PITR).
