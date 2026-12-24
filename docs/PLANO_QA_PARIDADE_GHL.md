# Plano de QA ao Vivo, Paridade Visual/Funcional 100% GoHighLevel v2 e Refinamento de Producao

> **Projeto:** CRM Alto Nivel (`Diegaosx/crm-alto-nivel`)
> **Dominio de Producao:** `https://crm.hubagy.com` (Railway: `https://crm-alto-nivel-production.up.railway.app`)
> **Imagem Docker (GHCR):** `ghcr.io/diegaosx/crm-alto-nivel:latest` (build via GitHub Actions `.github/workflows/docker-publish.yml`)
> **Integracao de Sites/Funis/Templates:** `https://turbo-static.hubagy.com` (`Diegaosx/Turbo-Static` - intocavel no que ja existe)
> **Referencia Auditada ao Vivo:** GoHighLevel v2 (`https://app.gohighlevel.com/`, Sub-Account `Diegao` + Agency View)
> **Idiomas Obrigatorios:** `pt-BR`, `es`, `en`
> **Unica Exclusao Autorizada:** Chat oficial de suporte da GoHighLevel

---

## 1. Diagnostico da Auditoria ao Vivo (Producao vs GoHighLevel)

Apos publicar o CRM via imagem Docker no Railway e inspecionar todos os modulos lado a lado contra a conta autenticada do GoHighLevel, os 12 sprints iniciais (`S01` a `S12`) entregaram a espinha dorsal funcional completa, porem a auditoria ao vivo identificou **8 frentes concretas de refinamento, paridade visual, correcao de rotas, internacionalizacao e robustez de producao**:

### Achados Criticos (P0)
1. **Abas de Sub-Navegacao Duplicadas (10 modulos):** `Calendars`, `Opportunities`, `Payments`, `Automation`, `AI Agents`, `Marketing`, `Sites`, `Reputation`, `Reporting` e `App Marketplace` renderizam uma segunda barra interna de abas em formato "pill" duplicando as abas ja presentes no `GhlHeader` (frequentemente em ingles no corpo enquanto o topo esta em portugues). No GoHighLevel, o header superior e a fonte unica de abas.
2. **Header Redundante em Telas de Aba Unica:** `Painel | Painel`, `Ask AI | Ask AI`, `AI Studio | AI Studio` e `Armazenamento de Midia | Armazenamento de Midia` repetem o nome do modulo como aba sublinhada. No GoHighLevel, telas de visao unica exibem o header superior limpo (sem barra secundaria redundante).
3. **Acentuacao Ausente em `pt-BR` e Mistura de Ingles:** Quase toda a interface em `pt-BR` esta sem acentos (`Calendarios`, `Configuracoes`, `Acoes`, `Automacao`, `Reputacao`, `Relatorios`, `Armazenamento de Midia`, `Orcamentos`, `Transacoes`, `Integracoes`, `Previsao`, `Analises`, `Prospeccao`, `Ola`, `Negocio`, `Saude`, `Servicos`, `Creditos`) e mistura textos em ingles (`Open/Won/Lost`, `Draft/Sent/Paid`, `Phone`, `Active Workflows`, `Number / Title`, `Due`, `1 record(s)`, `Search files...`, `All types`, `Onboarding Checklist`, `Invites Sent`, `Reviews Received`, `Average Rating`, `Sentiment Breakdown`, `Impressions`, `Clicks`, `Spend`, `Business Profile`, `Connect Stripe to get started`).
4. **Quebra de Rota por Prefixo (`CrmModulePlaceholder`):** Rotas de entrada ou aliases comuns (`/ai-studio`, `/ai-agents/get-started`, `/memberships/client-portal`, `/memberships/client-portal/dashboard`) caem no card generico `SHELL GLOBAL PRONTO` em vez de abrir o modulo real.
5. **Botoes com Sinal `+` Duplicado:** `+ + Novo Contato`, `+ + Nova`, `+ + Criar Workflow`, `+ + Novo Funil`.
6. **Largura Restrita de Container (`max-w-*`):** Os modulos ficam estreitos no centro da tela em monitores 1920px, deixando grandes margens brancas vazias. No GoHighLevel, Kanban, Contatos, Calendario, Conversas (3 colunas) e Workflow Builder ocupam largura total (`w-full`).

### Achados de Paridade Visual e Profundidade Funcional (P1)
7. **Shell Lateral e Cabecalho:** No GoHighLevel, o botao verde de recolher sidebar fica na **borda inferior direita** (ao lado de Configuracoes), o Location Switcher exibe `Nome + Cidade, UF` (nao o ID bruto `loc_3ee86b993ed3cb...`), e o header superior tem espacamento e badges limpos.
8. **Dashboard vs GHL:** No GoHighLevel, cada widget de oportunidade exibe subtitulo `(Status change)`, dropdown interno de selecao de pipeline (`All pipelines` / `Marketing Pipeline`), icone de filtro/engrenagem no canto superior direito, grafico de barras horizontal com eixo monetario (`$0 $1K $2K...`) + rodape `Total revenue`, e Funil com colunas `Cumulative` e `Next step conversion`.
9. **Conversations (3 Colunas):** O seletor de canais do composer exibe barra de rolagem horizontal cortando `Comentario Interno`; as pills de filtro (`Nao lidas`, `Recentes`, `Favoritas`) truncam com `...`.
10. **Ask AI Onboarding (`/ask-ai`):** Resposta livre no chat durante a etapa 2 devolve mensagem generica sobre "3 passos rapidos acima" mesmo antes dos ativos serem provisionados; deve ser sensivel a etapa atual do onboarding e integrada ao `llm-gateway`.
11. **Marketing > Social Planner:** Atualmente reduzido a um campo de texto e 1 card; precisa atingir nivel GHL (conectores de redes sociais, visualizacao Calendario/Lista/Fila/Aprovacoes, upload CSV em massa, composer completo).
12. **Sites + Turbo-Static Bridge:** Adicionar atalho "Criar a partir de Template" (Template Library do Turbo-Static) em Funis, Websites, Lojas, Webinars, Formularios, Pesquisas e Quizzes, e validar ponta a ponta o SSO iframe embed + webhooks HMAC-SHA256 com `https://turbo-static.hubagy.com`.

### Achados de Escala e Producao (P2)
13. **Persistencia PostgreSQL para S04–S12:** Enquanto `repository.ts` e `crm-store.ts` usam `pgDriver`, os stores `crm-s04-store.ts` a `crm-s12-store.ts` ainda gravam arquivos JSON em `env.DATA_DIR`. Devem ser unificados em persistencia PostgreSQL (`crm_module_snapshots` / tabelas dedicadas com migracao automatica e fallback seguro para testes/local) para garantir ACID, backups e multi-replica.
14. **Deploy Continuo Automatico GHCR -> Railway:** Garantir validacao E2E pos-build e automacao limpa de redeploy da imagem `ghcr.io/diegaosx/crm-alto-nivel:latest` + alinhamento de variaveis para `https://crm.hubagy.com`.

---

## 2. Roadmap Sequencial de QA, Paridade e Refinamento (`QA-01` a `QA-08`)

Cada etapa abaixo e atomica, independente, verificavel por `npm run lint && npm test && npm run build`, e executada em ordem estrita (`QA-01` -> `QA-08`) via rotina dedicada do Cowork 24/7.

### `QA-01` — Shell Global, Navegacao Unica, Largura Full-Width, Rotas/Aliases e Botoes
- Remover a barra interna duplicada de abas em todos os modulos que ja utilizam as abas do `GhlHeader` (`Calendars`, `Opportunities`, `Payments`, `Automation`, `AI Agents`, `Marketing`, `Sites`, `Reputation`, `Reporting`, `App Marketplace`), garantindo sincronizacao 100% bidirecional entre URL, header e view ativa.
- Remover sub-nav redundante em telas de visao unica (`Dashboard`, `Ask AI`, `AI Studio`, `Media Storage`), preservando acesso a `Visao do Sistema` (Kore-Base) no menu de perfil ou submenu discreto sem duplicar `Painel | Painel`.
- Ajustar `GhlSidebar.tsx` e `GhlHeader.tsx` para paridade pixel-level com GoHighLevel:
  - Botao verde de colapsar sidebar na borda inferior direita (altura de `Configuracoes`).
  - Location Switcher exibindo `Nome da Sub-conta` + `Cidade, Estado` (ou dominio amigavel) em vez do ID bruto `loc_...`.
  - Alinhamento e espacamento refinados nos icones do canto superior direito (sem sobreposicao de badge).
- Remover wrappers estreitos (`max-w-* mx-auto`) no container principal de modulos para uso total da viewport desktop (`w-full`).
- Corrigir roteamento em `GhlShellLayout.tsx` (`syncFromPathname`) adicionando aliases e match por prefixo (`/ai-studio` -> `/vibe`, `/ai-agents/*`, `/memberships/client-portal*`, etc.) para que nenhuma rota valida caia em `CrmModulePlaceholder`.
- Remover todos os sinais `+` duplicados em botoes (`+ + Novo Contato`, `+ + Nova`, `+ + Criar Workflow`, `+ + Novo Funil`).

### `QA-02` — Padronizacao 100% i18n (`pt-BR` com Acentuacao Nativa, `es` e `en`) — Zero Mistura de Idiomas
- Revisar e corrigir **100% das strings em `pt-BR`** em `packages/shared/src/*.ts` e `apps/admin/src/**/*.tsx` restaurando acentuacao correta (`á, à, â, ã, é, ê, í, ó, ô, õ, ú, ç`) em menus, abas, titulos, botoes, tooltips, badges, status e mensagens de erro/sucesso.
- Revisar e corrigir **100% das strings em `es`** (acentos e `ñ`, `¿`, `¡` naturais) e **`en`** (terminologia fiel ao GoHighLevel v2).
- Eliminar todos os textos hardcoded em ingles vazando dentro das telas em `pt-BR` e `es` (`Dashboard`, `Conversations`, `Calendars`, `Contacts`, `Opportunities`, `Payments`, `Automation`, `AI Studio`, `AI Agents`, `Marketing`, `Sites`, `Memberships`, `Media Storage`, `Reputation`, `Reporting`, `Marketplace`, `Settings` e `Agency View`).
- Adicionar teste automatizado de regressao i18n verificando paridade de chaves entre `pt-BR`, `es` e `en` e ausencia de strings-chave sem acentuacao em `pt-BR`.

### `QA-03` — Paridade GoHighLevel: Onboarding Ask AI (`/ask-ai`) e Dashboard Multi-Painel (`/dashboard`)
- **Ask AI Onboarding:**
  - Tornar o chat contextual a etapa atual do onboarding (nao exibir mensagem sobre "3 passos rapidos acima" enquanto as 4 perguntas nao foram concluidas), suportando integracao com `llm-gateway` quando houver chave LLM configurada e respostas inteligentes guiadas em modo fallback.
  - Garantir fluxo completo testado: 4 perguntas + botao `Alterar` em cada resposta + tela animada de criacao dos 63 ativos (17 categorias) + modal `Ver o que adicionamos` + evolucao da carteira (`$2 -> $17 -> $42 -> $92`) + 3 Quick Wins + persistencia de estado.
- **Dashboard (`/dashboard`):**
  - Reestruturar os widgets principais para fidelidade visual 100% GHL:
    - Subtitulo `(Alteracao de status)` / `(Status change)` em cada card de oportunidade.
    - Dropdown seletor de pipeline interno ao card (`Todos os pipelines`, `Pipeline de Vendas`, `Pipeline de Marketing`) + icone de filtro/configuracao no canto superior direito do card.
    - `Valor das Oportunidades` com grafico de barras horizontais, eixo numerico (`$0`, `$1K`, `$2K`...) e rodape `Receita total`.
    - `Funil` com colunas `Cumulativo` e `Conversao proxima etapa`.
    - Toolbar superior identica ao GHL (`Dashboard v`, `+ Novo`, `Filtros rapidos` abaixo; direita: Atualizar, Nota adesiva, `Ultimos 30 dias v`, `Resumo do painel`, `Editar painel`, Enviar, menu `...`).
  - Validar modo de edicao, catalogo de widgets, notas adesivas, multiplos dashboards, temas e resumo IA com testes unitarios e de API.

### `QA-04` — QA e Paridade Profunda: Conversas, Calendarios, Contatos (Ficha 360) e Oportunidades
- **Conversations:**
  - Layout full-height edge-to-edge de 3 colunas sem scrollbar horizontal no composer (canais `SMS`, `WhatsApp`, `E-mail`, `Live Chat`, `Instagram DM`, `Messenger`, `Comentario Interno` organizados de forma limpa e responsiva).
  - Corrigir pills de filtro na coluna esquerda para nunca truncarem com `...`.
  - Validar e enriquecer acoes de thread (atribuir responsavel, estrelar, marcar lida/nao lida, arquivar, excluir, DND, tags, workflows ativos, abrir Ficha 360), Manual Actions (Power Dialer), Snippets, Trigger Links, Analytics e SLA Settings.
- **Calendars:**
  - Grade horaria (08h–20h) nas visoes Dia e Semana + drawer de detalhes/edicao ao clicar em um agendamento + filtros laterais funcionais (Calendarios, Usuarios, Grupos, Servicos, Locacoes) + Widget Publico de Booking + todas sub-abas de Calendar Settings.
- **Contacts:**
  - Validar Smart Lists (criar/salvar filtro, colunas dinamicas, paginacao real), todas as 14 acoes em massa, modal de criacao/edicao completa, Import/Export CSV real, Empresas (14 colunas), Tarefas, Restaurar excluidos e Ficha 360 (3 colunas: Perfil/Campos Customizados, Conversa/Atividade/Notas/Tarefas/Agendamentos/Oportunidades/Pagamentos, Acoes Rapidas).
- **Opportunities:**
  - Kanban full-width com drag-and-drop suave entre etapas, atualizacao imediata de totais/percentuais por coluna, acoes rapidas no card (ligar, mensagem, tag, tarefa, nota, editar), visao Lista, Previsao (Forecast), editor completo de Pipelines/Etapas e Acoes em Massa.

### `QA-05` — QA e Paridade Profunda: Pagamentos, Automacao (Workflow Builder), AI Studio e Agentes de IA
- **Payments:**
  - Validar todas as 11 abas + 7 sub-telas de configuracoes com fluxos completos (criar Fatura/Orcamento, enviar, registrar pagamento, converter Orcamento em Fatura, assinar Documento/Contrato com hash SHA-256, Pedidos/Checkouts Abandonados, Assinaturas, Links de Pagamento com URL copiavel, Transacoes, Produtos com sync Turbo-Static, Cupons, Vale-Presentes e Integracoes de Gateway).
- **Automation:**
  - Aprimorar e testar de ponta a ponta o **Workflow Visual Canvas Builder** (4 abas: Construtor, Configuracoes, Historico de Inscricoes, Logs de Execucao): adicionar/reordenar/configurar nos de Gatilho (incluindo eventos Turbo-Static), Acoes, Condicao If/Else com ramificacoes visuais, Espera (Wait), Divisao A/B (Split), Meta (Goal), Testar Workflow, Publicar/Rascunho, Pastas, Receitas prontas e Import/Export JSON.
- **AI Studio (`/vibe`) & AI Agents (`/ai-agents/*`):**
  - Garantir integracao do AI Studio com `llm-gateway` (quando configurado) e publicacao direta para `Sites` / `Turbo-Static`.
  - Validar todas as 8 abas de Agentes de IA (Agentes Gerenciados com 9 casos de uso + execucao, Voice AI + Test Call, Conversation AI, Base de Conhecimento + KB Gaps, Templates de Agente, Content AI, Logs de Agente e Uso de IA).

### `QA-06` — QA Profundo: Marketing (Social Planner GHL), Sites (13 Abas) e Integracao Turbo-Static Real
- **Marketing (9 abas):**
  - Evoluir `Social Planner` para paridade GHL: conectores de contas (Google Business, Facebook, Instagram, LinkedIn, TikTok, YouTube, Pinterest), visao Calendario/Lista/Rascunhos/Fila de Aprovacao, upload CSV em massa e composer completo com preview por rede.
  - Revisar e testar E-mails (Campanhas, Templates, Estatisticas), Snippets, Contadores Regressivos, Links de Gatilho, Gestor de Afiliados (todas sub-abas), Brand Boards (sync real com Turbo-Static), Gestor de Anuncios e Prospeccao.
- **Sites (13 abas + Settings) & Bridge Turbo-Static:**
  - Adicionar botao **"Usar Template" (Biblioteca Turbo-Static)** em Funis, Websites, Lojas, Webinars, Formularios, Pesquisas e Quizzes.
  - Garantir renderizacao perfeita do editor embutido (`?embed=crm` com SSO JWT curto e CSP `frame-src https://turbo-static.hubagy.com`), status visual claro da conexao com o Turbo-Static, e testes completos de integracao HMAC-SHA256 (webhooks de formulario/pesquisa/quiz/checkout/chat gerando Contato + Oportunidade + Workflow no CRM).

### `QA-07` — QA Profundo: Membros, Armazenamento de Midia, Reputacao, Relatorios, Marketplace, Configuracoes (22) e Visao da Agencia (20 + 21)
- **Memberships:** Validar todos os 5 grupos (`Portal do Cliente`, `Cursos`, `Comunidades`, `Credenciais`, `Gokollab`) e todas sub-rotas sem cair em placeholder.
- **Media Storage:** Upload real com validacao de magic bytes, criacao/navegacao de pastas, alternancia Grade/Lista, busca/filtro por tipo, lixeira/restauracao e copia de URL.
- **Reputation & Reporting & App Marketplace:**
  - Enriquecer graficos, filtros de periodo e exportacao CSV/PDF em `Relatorios` (7 abas).
  - Validar todas 8 abas + 9 sub-abas de configuracoes em `Reputacao` (incluindo Depoimentos em Video, Widgets, Diretorios e GBP).
  - Validar filtros laterais, detalhes do app e fluxo OAuth 2.0 PKCE de instalacao/desinstalacao em `Marketplace de Apps`.
- **Sub-Account Settings (22 telas) & Agency View (20 modulos + 21 Agency Settings):**
  - Percorrer e validar cada tela de configuracao de Sub-Conta (incluindo Custom Objects, Custom Fields, Custom Values sync Turbo-Static, Scoring, Domains sync Turbo-Static, Private Integrations, Labs, Audit Logs).
  - Percorrer e validar toda Agency View (`Sub-Accounts` CRUD + Switch + Impersonate, `Snapshots`, `SaaS/Reselling`, `Template Library` via Turbo-Static, `Prospecting`, `Agency Settings`).

### `QA-08` — Persistencia PostgreSQL Unificada (S04–S12), Seguranca Final e Verificacao E2E em Producao
- Migrar a camada de persistencia dos stores `crm-s04-store.ts` ate `crm-s12-store.ts` para usar **PostgreSQL** (`pgDriver` com tabela `crm_module_state` indexada + migracao automatica transparente dos arquivos `env.DATA_DIR/*.json` existentes, mantendo fallback JSON apenas quando `POSTGRES_ENABLED=false` em testes/dev).
- Validar seguranca Kore-Base (`crypto-shield.ts`, isolamento multi-tenant `agency_id`/`location_id`, RBAC, headers CSP/HSTS/XFO para `https://crm.hubagy.com` e `https://turbo-static.hubagy.com`, audit logs).
- Configurar verificacao automatizada de smoke E2E contra todas as rotas criticas (`/healthz`, auth, multi-tenant, S01–S12) e checar workflow `.github/workflows/docker-publish.yml` para build/push limpo em `ghcr.io/diegaosx/crm-alto-nivel:latest`.
- Atualizar relatorio final consolidado e pausar automaticamente a rotina de QA no Cowork 24/7 ao concluir 100%.

---

## 3. Criterios Obrigatorios de Aceite em Cada Sprint de QA

1. `npm run lint` — exit code 0 em todos os workspaces (`@kore-base/shared`, `@kore-base/api`, `@kore-base/admin`, `@kore-base/web`).
2. `npm test` — 100% dos testes passando (incluindo novos testes de regressao criados na etapa).
3. `npm run build` — exit code 0 sem warnings criticos.
4. Zero regressao em `crypto-shield.ts`, RBAC, isolamento `agency_id`/`location_id` e zero modificacao em `/opt/agy-workspaces/Diegaosx/Kore-Base` ou no projeto Railway do Turbo-Static.
5. Atualizacao obrigatoria de `docs/CHECKLIST-QA-PARIDADE.md` e `docs/ghl-qa-roadmap.json` com commit SHA e timestamp ISO UTC antes do push em `origin main` (que dispara o build da imagem Docker `ghcr.io/diegaosx/crm-alto-nivel:latest` no GitHub Actions).
