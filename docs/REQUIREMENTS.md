# Nimbo — Requisitos

Nimbo é um aplicativo web de gerenciamento de conhecimento pessoal (PKM) inspirado no Obsidian:
notas em Markdown, pastas, links entre notas, busca e temas, tudo pelo navegador e salvo na nuvem.

**Caso de uso principal:** usar o vault em computadores corporativos sem permissão de instalação,
sem extensão de navegador, sem sincronização paga e sem depender de arquivos locais.

## Princípios

1. 100% web. Nada a instalar.
2. Markdown é o formato de escrita **e** de armazenamento. O conteúdo da nota é a fonte da verdade (inclusive o frontmatter).
3. O servidor (PostgreSQL) é a fonte da verdade. O cache local serve apenas para recuperação.
4. Portabilidade: exportar o vault deve gerar arquivos `.md` + anexos que abrem no Obsidian.
5. Segurança no banco (RLS), não só no frontend.
6. Priorizar serviços gratuitos e respeitar os limites deles (ver `ARCHITECTURE.md §7`).
7. Simplicidade: nenhuma abstração antes de ser necessária.

## Prioridades

### P0 — MVP

| Área | Requisitos |
|------|------------|
| Autenticação | Cadastro, login, logout, recuperação de senha, rotas protegidas, sessão persistente |
| Notas | Criar, editar, excluir, renomear, duplicar, visualizar; autosave; datas de criação/atualização; indicador de salvamento |
| Pastas | Criar pasta/subpasta, renomear, excluir (com confirmação), mover notas e pastas, expandir/recolher, ordenar (nome, criação, atualização) |
| Editor | CodeMirror 6; Live Preview e Source Mode; títulos, ênfase, tachado, listas, checklists, links, imagens, citações, código, tabelas, separadores; atalhos; busca na nota; histórico (undo/redo) |
| Leitura | Modo leitura renderizado: CommonMark + GFM, syntax highlighting, callouts, KaTeX, Mermaid (carregado sob demanda), HTML sanitizado |
| Busca | Por título, conteúdo, tag e pasta; termos destacados; resultados em menos de 300 ms para vaults de ~5 mil notas |
| Interface | Sidebar, explorador de arquivos, área de edição, barra superior, abas de notas abertas, configurações, menu do usuário |
| Persistência | Autosave com debounce, retry, detecção de conflito (sem sobrescrita silenciosa), rascunho local para recuperação, tratamento de offline |
| Anexos | Upload de imagens e PDFs, com limites de tamanho e tipo; inserção na nota |
| Temas | Nimbo Dark (padrão), Midnight, Crimson, Nimbo Light; persistidos por usuário |
| Portabilidade | Exportar nota (`.md`), pasta e vault (`.zip`); importar `.md`, vários arquivos e `.zip` |
| Responsivo | Desktop como foco; tablet e celular funcionais (sidebar em gaveta, editor em tela cheia) |

### P1 — Após estabilizar o MVP

Wikilinks (`[[Nota]]`, `[[Nota|alias]]`, `[[Nota#Título]]`) com autocompletar · Backlinks e links de saída ·
Tags inline e no frontmatter, com painel de tags · Propriedades (YAML frontmatter) usadas em busca e filtros ·
Quick Switcher (Ctrl+O) · Command Palette (Ctrl+P) · Templates · Daily Notes · Graph View · Atalhos configuráveis ·
Lixeira (restaurar itens excluídos).

> Os wikilinks e as tags são *parseados* desde o MVP (o modelo de dados já os suporta).
> A UX completa (painéis, autocompletar) entra no P1.

### P2 — Futuro (não priorizar)

Plugins · colaboração em tempo real · canvas · publicação pública · app nativo · integrações · IA ·
compartilhamento · sincronização com outros serviços · tema Custom (editor de cores).

## Requisitos não funcionais

- **Desempenho:** carga inicial do app autenticado em até 2,5 s (LCP) numa conexão 4G; troca de nota em até 150 ms com cache; editor fluido com notas de até 1 MB.
- **Carregamento seletivo:** a árvore de arquivos carrega só metadados (sem `content`). O conteúdo de uma nota só é buscado quando ela é aberta.
- **Acessibilidade:** contraste AA, navegação por teclado, foco visível, `prefers-reduced-motion`, rótulos ARIA na árvore (`role="tree"`).
- **Segurança:** ver `SECURITY.md`.
- **Qualidade:** TypeScript strict, ESLint, Prettier, Vitest, React Testing Library, Playwright.

## Critérios de aceitação do MVP

Um usuário consegue: criar conta · entrar e sair · criar pastas e subpastas · criar e editar notas em Markdown ·
ver o Markdown renderizado · ter as alterações salvas automaticamente · recarregar a página sem perder conteúdo ·
pesquisar · anexar arquivos · trocar o tema · exportar e importar notas. Além disso: os dados ficam isolados entre usuários
(verificado por testes de RLS), o app funciona no navegador, o deploy de produção está no ar e os testes principais passam.

## Premissas

- Um vault por usuário no MVP. O esquema usa `user_id` como escopo; ter vários vaults é uma extensão futura (adicionar `vault_id`).
- O título da nota corresponde ao "nome do arquivo". Ele é único (sem diferenciar maiúsculas) dentro da mesma pasta, como no sistema de arquivos.
- Wikilinks são resolvidos pelo título, sem diferenciar maiúsculas. Se houver ambiguidade, vence a nota com o caminho mais curto (mesma regra do Obsidian).
- Idioma da interface: português (pt-BR). Os textos ficam centralizados para facilitar uma futura i18n.
- O `.env.local` atual contém credenciais do Google (Drive/Picker), sobra de uma ideia anterior. A especificação exclui o Google Drive, então essas variáveis não serão usadas.
