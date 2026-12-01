# Nimbo — Roadmap

Entregas pequenas e verificáveis; cada uma termina com lint, typecheck, testes e build passando.
Complexidade: **P** (pequena, menos de meio dia) · **M** (1–2 dias) · **G** (3+ dias).
Status: ✅ concluído · 🟡 parcial · ⬜ pendente · ⚠️ bloqueado (depende do usuário)

_Última atualização: 01/12/2026._

## Estado atual

| Suíte | Resultado |
|-------|-----------|
| Unitários + componentes (Vitest/RTL) | 120 testes ✅ |
| Banco: RLS, constraints, RPC (pgTAP) | 37 testes ✅ |
| E2E (Playwright) — 12 fluxos obrigatórios + conflito, tema e anexos | 12 specs ✅ |
| `lint` · `typecheck` · `build` | ✅ |

## Fases

### Fase 1 — Planejamento ✅
| # | Entrega | Compl. | Status |
|---|---------|--------|--------|
| 1.1 | Requisitos, arquitetura, banco, segurança, decisões e roadmap | M | ✅ |

### Fase 2 — Ambiente ✅
| 2.1 | Next 16 + TS strict + Tailwind 4 + ESLint + Prettier | P | ✅ |
| 2.2 | Vitest + RTL + Playwright | P | ✅ |
| 2.3 | Supabase CLI, `.env.example`, README, CI (GitHub Actions) | P | ✅ |

### Fase 3 — Fundação visual ✅
| 3.1 | Tokens + 4 temas (CSS variables) + tipografia + logo | M | ✅ |
| 3.2 | Primitivos (botão, input, diálogo, menus, tooltip, toasts, confirmação) | P | ✅ |
| 3.3 | Shell: ribbon, sidebar redimensionável, abas, painel direito, gaveta mobile | M | ✅ |

### Fase 4 — Banco e autenticação ✅
| 4.1 | Migrations: esquema, RLS, Storage, RPC | G | ✅ |
| 4.2 | Testes pgTAP de isolamento e constraints | M | ✅ |
| 4.3 | Clientes Supabase + `proxy.ts` | P | ✅ |
| 4.4 | Login, cadastro, recuperação/redefinição, logout (com recarga completa) | M | ✅ |

### Fase 5 — Sistema de arquivos lógico ✅
| 5.1 | Domínio (árvore, caminhos, ordenação, validação de nomes) | M | ✅ |
| 5.2 | Explorador acessível (teclado, F2, Delete), menu de contexto, renomear inline | G | ✅ |
| 5.3 | Arrastar e soltar + "Mover para…" | M | ✅ |
| 5.4 | Duplicar e excluir (com confirmação e contagem) | P | ✅ |
| 5.5 | Criação otimista de notas e pastas | P | ✅ |

### Fase 6 — Editor ✅
| 6.1 | CodeMirror (Source Mode), tema por tokens, atalhos, busca na nota | M | ✅ |
| 6.2 | Autosave + versão + rascunho IndexedDB + indicador + offline | G | ✅ |
| 6.3 | Diálogo de conflito (cópia / manter minha / usar servidor) | M | ✅ |
| 6.4 | Modo leitura: sanitização, KaTeX, highlight, callouts, Mermaid, `==destaque==` | M | ✅ |
| 6.5 | Live Preview: títulos, ênfase, links, wikilinks, tags, tarefas, listas, citações, callouts, hr, imagens | G | ✅ |
| 6.6 | Abas | M | ✅ |
| 6.7 | Live Preview de tabelas e matemática como widgets (hoje aparecem como fonte) | M | ⬜ |

### Fase 7 — Conhecimento 🟡
| 7.1 | Parser de wikilinks/tags/frontmatter gravado no save | M | ✅ |
| 7.2 | Busca (destaque, filtro por pasta e tag) | M | ✅ |
| 7.3 | Quick Switcher + Command Palette | M | ✅ |
| 7.4 | Backlinks, links de saída e sumário | M | ✅ |
| 7.5 | Navegação por tags | P | ✅ |
| 7.6 | Autocompletar `[[`; clicar no link abre ou cria a nota | M | ✅ |
| 7.7 | Daily Notes | P | ✅ |
| 7.8 | Templates | M | ⬜ |
| 7.9 | Filtros por propriedade (frontmatter) na busca | P | ⬜ |
| 7.10 | Reescrever links ao renomear uma nota | M | ⬜ |
| 7.11 | Graph View (canvas + d3-force, sob demanda) | G | ⬜ |
| 7.12 | Atalhos configuráveis | M | ⬜ |

### Fase 8 — Anexos e portabilidade ✅
| 8.1 | Upload (botão, colar, arrastar), embeds `![[x]]`, URLs assinadas | M | ✅ |
| 8.2 | Exportar nota (.md) e vault (.zip, layout do Obsidian, com anexos) | M | ✅ |
| 8.3 | Importar .md, pasta e .zip (ignora `.obsidian/`) | M | ✅ |
| 8.4 | Exportar uma única pasta pela interface (a função já existe) | P | ⬜ |
| 8.5 | Gerenciador de anexos (listar e excluir órfãos) | M | ⬜ |

### Fase 9 — Qualidade 🟡
| 9.1 | E2E dos fluxos obrigatórios | G | ✅ |
| 9.2 | Cabeçalhos de segurança (CSP etc.) e revisão de sanitização | M | ✅ |
| 9.3 | Auditoria de performance (Lighthouse, análise de bundle) | M | ⬜ |

### Fase 10 — Deploy ⚠️
| 10.1 | Projeto Supabase de produção + migrations + URLs de auth + SMTP | P | ⚠️ requer sua conta |
| 10.2 | Deploy na Vercel + variáveis + verificação | P | ⚠️ requer sua conta |
| 10.3 | Guia de implantação (`docs/DEPLOY.md`) | P | ✅ |

## Critérios de aceitação do MVP

| Critério | Status |
|----------|--------|
| Criar conta, entrar e sair | ✅ (E2E) |
| Criar pastas/subpastas, criar e editar notas em Markdown | ✅ (E2E) |
| Ver Markdown renderizado | ✅ (E2E) |
| Salvar automaticamente e recarregar sem perder conteúdo | ✅ (E2E) |
| Pesquisar notas | ✅ (E2E) |
| Anexar arquivos | ✅ (E2E) |
| Trocar o tema | ✅ (E2E) |
| Exportar e importar notas | ✅ (E2E) |
| Dados isolados entre usuários | ✅ (pgTAP + E2E) |
| Funcionar pelo navegador | ✅ |
| Deploy de produção funcional | ⚠️ depende das suas contas (veja `DEPLOY.md`) |
| Testes principais passando | ✅ |
