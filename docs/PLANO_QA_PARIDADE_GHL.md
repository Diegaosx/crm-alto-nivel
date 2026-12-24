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
7. **CRUD Incompleto em Multiplos Modulos (Auditoria de Rotas S04–S12):** Muitas entidades permitem criar (`POST`) e listar (`GET`), mas nao possuem **CRUD completo** (`GET` detalhe, `PATCH`/`PUT` edicao completa e `DELETE` com confirmacao + `audit_logs` + UI de editar/excluir). Exemplos reais auditados nas rotas: `crm-s10.ts` (47 rotas, apenas 1 `PATCH` e 1 `DELETE`), `crm-s11.ts` (51 rotas, apenas 1 `PATCH` e 2 `DELETE`) e `crm-s12.ts` (49 rotas, 0 `PATCH` e 1 `DELETE`), alem de lacunas pontuais em `crm-s04.ts`, `crm-s05.ts`, `crm-s06.ts`, `crm-s07.ts`, `crm-s08.ts` e `crm-s09.ts`. **Diretriz inegociavel:** toda entidade criavel em qualquer modulo DEVE suportar ciclo completo **Create + Read/Detail + Update/Edit + Delete (com confirmacao segura)** tanto na API quanto na interface visual (`pt-BR`, `es`, `en`).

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

## 1.1. Entregas Ja Validadas ao Vivo e Blindadas Contra Regressao (NAO REVERTER)

Antes de iniciar `QA-02` ate `QA-08`, todas as entregas abaixo ja foram implementadas, testadas e validadas ao vivo em `https://crm.hubagy.com` (commits `333663a`, `cc9de9a`, `8533b35`, `d6c2b48` e `QA-01`). **NENHUM ciclo autonomo subsequente pode sobrescrever, simplificar ou regredir estes comportamentos:**

1. **Motor de IA do Sistema (`/settings/ai-engine`, exclusivo `UserRole.ADMIN`) + Integracao Profunda HubAgy & OpenRouter (`333663a`):**
   - Protocolo padrao HubAgy `openai` (OpenAI-compatible) com suporte a `anthropic`, busca dinamica de modelos reais (`models` live), persistencia de `conversation_id` por thread, suporte a modo agente (`agent mode`), fallback automatico para OpenRouter e chaves criptografadas em repouso com AES-256-GCM.
2. **Agency Launchpad (`/v2/agency/launchpad`) e Agency Ask AI (`/v2/agency/ask-ai`) (`333663a`, `cc9de9a`, `8533b35`):**
   - Layout full-bleed limpo sem header duplicado, renderizacao otimista imediata da primeira mensagem do usuario, historico persistente e seletor de modelos reais conectados ao HubAgy/OpenRouter.
3. **Calendarios v2 (`/calendars/view`) (`333663a`, `8533b35`):**
   - Paridade visual GoHighLevel v2 ja ativa (seletor de categoria Reunioes/Servicos/Locacoes, engrenagem de configuracoes no `GhlHeader`, acentuacao `pt-BR`/`es`/`en`, grade horaria e menu `+ Novo`). Na `QA-04`, preservar 100% esse visual e aprofundar apenas o CRUD completo (grupos, servicos, locacoes, conexoes, agendamentos) e detalhes do drawer.
4. **Estabilidade de Producao SPA/Auth & Layout Full-Width Alinhado ao Header (`cc9de9a`, `d6c2b48`):**
   - Correcao de refresh multi-aba sem logout acidental (`cc9de9a`), eliminacao do flash indevido de `CrmModulePlaceholder` durante carregamento de contexto, `chunkRecovery.ts` com auto-reload inteligente em chunks desatualizados apos deploy, resposta `404` limpa para `/assets/*` inexistentes (sem retornar `index.html`) e paginas full-width alinhadas ao `GhlHeader`.
5. **Shell Global, Navegacao Unica e Rotas Deterministas (`QA-01-SHELL-NAV-ROUTES`):**
   - Remocao das barras internas duplicadas de abas em todos os modulos (`Opportunities`, `Payments`, `Automation`, `AI Agents`, `Marketing`, `Sites`, `Memberships`, `Reputation`, `Reporting`, `App Marketplace`).
   - Remocao de abas redundantes em telas de visao unica (`Launchpad/Ask AI`, `Dashboard`, `AI Studio`, `Media Storage`), mantendo acesso a Visao do Sistema Kore-Base em `/dashboard/system` via menu de perfil.
   - Botao verde de colapsar sidebar na borda inferior direita (paridade GHL), Location Switcher com `Nome + Cidade/UF` ou dominio amigavel (nunca exibindo `loc_...`), dropdowns `fixed` sem clipping no `GhlHeader`, match exato/prefixo mais longo na aba ativa, `resolveSubAccountRoute` e `resolveAgencyRoute` cobrindo todos os aliases/prefixos (`/ai-studio`, `/launchpad`, `/sites`, `/ai-agents/*`, `/memberships/client-portal*`, `/settings/*`, `/crm-settings`) e eliminacao total de `+ +` duplicado em botoes.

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

### `QA-04` — QA, Paridade Profunda e CRUD Completo: Conversas, Calendarios, Contatos (Ficha 360) e Oportunidades
- **Conversations:**
  - Layout full-height edge-to-edge de 3 colunas sem scrollbar horizontal no composer (canais `SMS`, `WhatsApp`, `E-mail`, `Live Chat`, `Instagram DM`, `Messenger`, `Comentario Interno` organizados de forma limpa e responsiva).
  - Corrigir pills de filtro na coluna esquerda para nunca truncarem com `...`.
  - Validar e enriquecer acoes de thread (atribuir responsavel, estrelar, marcar lida/nao lida, arquivar, excluir, DND, tags, workflows ativos, abrir Ficha 360), Manual Actions (Power Dialer), Snippets, Trigger Links, Analytics e SLA Settings.
  - **CRUD Completo (API + UI):** adicionar `DELETE /manual-actions/:id` e garantir botoes/modais completos de Editar e Excluir (com confirmacao) em Threads, Manual Actions, Snippets e Trigger Links.
- **Calendars:**
  - Grade horaria (08h–20h) nas visoes Dia e Semana + drawer de detalhes/edicao ao clicar em um agendamento + filtros laterais funcionais (Calendarios, Usuarios, Grupos, Servicos, Locacoes) + Widget Publico de Booking + todas sub-abas de Calendar Settings.
  - **CRUD Completo (API + UI):** adicionar `PATCH`/`DELETE` em `calendar-groups/:id`, `PATCH` em `calendar-services/:id`, `PATCH` em `calendar-rentals/:id`, `PATCH`/`DELETE` em `calendar-connections/:id`, e garantir edicao/exclusao completa em UI para Calendarios, Grupos, Servicos, Locacoes, Conexoes e Agendamentos.
- **Contacts:**
  - Validar Smart Lists (criar/editar/salvar/excluir filtro, colunas dinamicas, paginacao real), todas as 14 acoes em massa, modal de criacao/edicao completa, Import/Export CSV real, Empresas (14 colunas), Tarefas, Restaurar excluidos e Ficha 360 (3 colunas: Perfil/Campos Customizados, Conversa/Atividade/Notas/Tarefas/Agendamentos/Oportunidades/Pagamentos, Acoes Rapidas).
  - **CRUD Completo (API + UI):** adicionar `PATCH /smart-lists/:listId` e `PATCH`/`DELETE /contacts/:contactId/notes/:noteId`; garantir Editar e Excluir em UI para Contatos, Notas, Tarefas, Empresas e Smart Lists.
- **Opportunities:**
  - Kanban full-width com drag-and-drop suave entre etapas, atualizacao imediata de totais/percentuais por coluna, acoes rapidas no card (ligar, mensagem, tag, tarefa, nota, editar, excluir), visao Lista, Previsao (Forecast), editor completo de Pipelines/Etapas (criar, editar, reordenar, clonar, excluir) e Acoes em Massa.

### `QA-05` — QA, Paridade Profunda e CRUD Completo: Pagamentos, Automacao (Workflow Builder), AI Studio e Agentes de IA
- **Payments:**
  - Validar todas as 11 abas + 7 sub-telas de configuracoes com fluxos completos (criar/editar/excluir Fatura/Orcamento, enviar, registrar pagamento, converter Orcamento em Fatura, assinar Documento/Contrato com hash SHA-256, Pedidos/Checkouts Abandonados, Assinaturas, Links de Pagamento com URL copiavel, Transacoes, Produtos com sync Turbo-Static, Cupons, Vale-Presentes e Integracoes de Gateway).
  - **CRUD Completo (API + UI):** adicionar `PATCH`/`DELETE` em `documents/:id`, `DELETE` em `orders/:id`, `PATCH`/`DELETE` em `subscriptions/:id`, `PATCH` completo em `products/:id` (nome, descricao, preco, variacoes), `PATCH`/`DELETE` em `collections/:id`, `PATCH` em `coupons/:id`, `PATCH`/`DELETE` em `gift-cards/:id` — com modais de Edicao e Exclusao na UI.
- **Automation:**
  - Aprimorar e testar de ponta a ponta o **Workflow Visual Canvas Builder** (4 abas: Construtor, Configuracoes, Historico de Inscricoes, Logs de Execucao): adicionar/editar/reordenar/excluir nos de Gatilho (incluindo eventos Turbo-Static), Acoes, Condicao If/Else com ramificacoes visuais, Espera (Wait), Divisao A/B (Split), Meta (Goal), Testar Workflow, Publicar/Rascunho, Pastas, Receitas prontas e Import/Export JSON.
  - **CRUD Completo (API + UI):** adicionar `PATCH /automation/folders/:id` (renomear pasta) e garantir acoes de Editar, Clonar e Excluir (com confirmacao) em Pastas, Workflows e Nos do Canvas.
- **AI Studio (`/vibe`) & AI Agents (`/ai-agents/*`):**
  - Garantir integracao do AI Studio e Agentes de IA com `llm-gateway` (HubAgy `gemini-helium-low` / OpenRouter configurados no Motor de IA do Sistema) e publicacao direta para `Sites` / `Turbo-Static`.
  - Validar todas as 8 abas de Agentes de IA (Agentes Gerenciados com 9 casos de uso + execucao, Voice AI + Test Call, Conversation AI, Base de Conhecimento + KB Gaps, Templates de Agente, Content AI, Logs de Agente e Uso de IA).
  - **CRUD Completo (API + UI):** adicionar `PATCH` em `managed/:id`, `PATCH`/`DELETE` em `managed/folders/:id`, `PATCH` em `voice/:id`, `PATCH` completo em `conversation/:id`, `PATCH`/`DELETE` em `knowledge-bases/:id`, `PATCH`/`DELETE` em KB `sources/:sourceId` e `faqs/:faqId`, `PATCH`/`DELETE` em `content/:id` e `PATCH`/`DELETE` em `ai-studio/projects/:id` — todos com UI completa de Editar/Excluir.

### `QA-06` — QA Profundo e CRUD Completo: Marketing (Social Planner GHL), Sites (13 Abas) e Integracao Turbo-Static Real
- **Marketing (9 abas) — CRUD 100% Completo (`crm-s10.ts`):**
  - Evoluir `Social Planner` para paridade GHL: conectores de contas (Google Business, Facebook, Instagram, LinkedIn, TikTok, YouTube, Pinterest), visao Calendario/Lista/Rascunhos/Fila de Aprovacao, upload CSV em massa e composer completo com preview por rede.
  - Adicionar `PATCH` e `DELETE` completos (API + UI com modal de edicao e confirmacao de exclusao + `audit_logs`) em **TODAS** as entidades de Marketing: `marketing/social/:id` (posts e contas conectadas), `marketing/emails/campaigns/:id`, `marketing/emails/templates/:id`, `marketing/snippets/:id`, `marketing/timers/:id`, `marketing/trigger-links/:id`, `marketing/affiliates/campaigns/:id` (e afiliados/comissoes), `marketing/ads/:id` e `marketing/prospecting/:id`.
  - Revisar e testar Brand Boards (sync real com Turbo-Static).
- **Sites (13 abas + Settings) & Bridge Turbo-Static — CRUD 100% Completo (`crm-s10.ts`):**
  - Adicionar botao **"Usar Template" (Biblioteca Turbo-Static)** em Funis, Websites, Lojas, Webinars, Formularios, Pesquisas e Quizzes.
  - Adicionar CRUD completo (API + UI) em **TODAS** as entidades de Sites: `DELETE /sites/list/:siteId`, `PATCH`/`DELETE /sites/list/:siteId/steps/:stepId`, `PATCH`/`DELETE /sites/blogs/:id`, `PATCH`/`DELETE /sites/captures/:kind/:id` (Formularios, Pesquisas, Quizzes), `PATCH`/`DELETE /sites/qr-codes/:id`, `PATCH`/`DELETE /sites/settings/domains/:domainId` e `PATCH /sites/settings/redirects/:redirectId`.
  - Garantir renderizacao perfeita do editor embutido (`?embed=crm` com SSO JWT curto e CSP `frame-src https://turbo-static.hubagy.com`), status visual claro da conexao com o Turbo-Static, e testes completos de integracao HMAC-SHA256 (webhooks de formulario/pesquisa/quiz/checkout/chat gerando Contato + Oportunidade + Workflow no CRM).

### `QA-07` — QA Profundo e CRUD Completo: Membros, Midia, Reputacao, Relatorios, Marketplace, Configuracoes (23) e Visao da Agencia (20 + 22)
- **Memberships — CRUD 100% Completo (`crm-s11.ts`):** Validar todos os 5 grupos (`Portal do Cliente`, `Cursos`, `Comunidades`, `Credenciais`, `Gokollab`) sem cair em placeholder; adicionar `PATCH`/`DELETE` (API + UI) em `courses/:id` (e modulos/aulas), `communities/:id` e `credentials/:id`.
- **Media Storage — CRUD 100% Completo (`crm-s11.ts`):** Upload real com validacao de magic bytes, criacao/navegacao/renomeacao/exclusao de pastas (`PATCH`/`DELETE /media-storage/folders/:id`), renomeacao/mover arquivo (`PATCH /media-storage/:assetId`), alternancia Grade/Lista, busca/filtro por tipo, lixeira/restauracao e copia de URL.
- **Reputation & Reporting & App Marketplace — CRUD 100% Completo (`crm-s11.ts`):**
  - Adicionar `PATCH`/`DELETE` (API + UI) em `reputation/requests/:id`, `reputation/reviews/:reviewId/reply`, `DELETE /reputation/video-testimonials/:id`, `PATCH`/`DELETE /reputation/widgets/:id`, `PATCH`/`DELETE /reporting/custom-reports/:id` e `PATCH`/`DELETE /marketplace/tickets/:id`.
  - Enriquecer graficos, filtros de periodo e exportacao CSV/PDF em `Relatorios` (7 abas); validar todas 8 abas + 9 sub-abas de configuracoes em `Reputacao` e fluxo OAuth 2.0 PKCE em `Marketplace de Apps`.
- **Sub-Account Settings (23 telas, incl. Motor de IA Admin) & Agency View (20 modulos + 22 Agency Settings) — CRUD 100% Completo (`crm-s12.ts`):**
  - Adicionar `PATCH`/`DELETE` (API + UI) em `settings-v2/objects/:id`, `settings-v2/custom-fields/:id`, `settings-v2/custom-values/:id`, `settings-v2/scoring/rules/:id`, `settings-v2/tags/:id`, e desconectar (`DELETE`) em `settings-v2/integrations/:id`.
  - Adicionar `PATCH`/`DELETE` (API + UI) em `agencies/:agencyId/sub-accounts/:locationId`, `settings/custom-menu-links/:id`, `settings/announcements/:id`, `settings/private-tokens/:id` (revogar/excluir), `snapshots/:id`, `templates/:id` e `ideas/:id`.
  - Validar todas as telas de Sub-Account Settings (incluindo `/settings/ai-engine` restrito a Admin do Sistema com HubAgy padrao `gemini-helium-low` editavel + OpenRouter) e Agency View (Switch + Impersonate, Snapshots, SaaS/Reselling, Template Library via Turbo-Static, Prospecting).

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
