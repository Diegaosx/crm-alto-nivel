# Checklist de Execucao — QA ao Vivo, Paridade GoHighLevel v2 e Refinamento (`QA-01` a `QA-08`)

> **Repositorio:** `Diegaosx/crm-alto-nivel` (branch `main`)
> **Imagem Docker:** `ghcr.io/diegaosx/crm-alto-nivel:latest`
> **Dominios Ativos:** `https://crm.hubagy.com` | `https://crm-alto-nivel-production.up.railway.app`
> **Plano Mestre:** [PLANO_QA_PARIDADE_GHL.md](./PLANO_QA_PARIDADE_GHL.md)

## Tabela de Entregas

| Etapa | Descricao | Status | Commit SHA | Concluido em (UTC) |
| :--- | :--- | :--- | :--- | :--- |
| `QA-01` | Shell Global, Abas Unicas, Full-Width, Rotas/Aliases e Botoes | `completed` | `468976a` | `2026-12-24T19:14:13Z` |
| `QA-02` | i18n 100% (`pt-BR` com acentuacao nativa, `es`, `en`) — Zero Ingles Vazando | `completed` | `4aed58d` | `2026-12-24T19:42:03Z` |
| `QA-03` | Paridade GoHighLevel: Onboarding Ask AI (`/ask-ai`) + Dashboard (`/dashboard`) | `completed` | `4b07b97` | `2026-12-24T20:05:49Z` |
| `QA-04` | QA Profundo: Conversas (3 Colunas), Calendarios, Contatos (Ficha 360) e Oportunidades | `completed` | `a107433` | `2026-12-24T20:36:03Z` |
| `QA-05` | QA Profundo: Pagamentos (11 Abas + 7 Settings), Automacao (Canvas), AI Studio e Agentes IA | `completed` | `885fa19` | `2026-12-24T21:08:01Z` |
| `QA-06` | QA Profundo: Marketing (Social Planner GHL), Sites (13 Abas) e Bridge Turbo-Static | `completed` | `bb26941` | `2026-12-24T21:41:16Z` |
| `QA-07` | QA Profundo: Membros, Midia, Reputacao, Relatorios, Marketplace, Settings (22) e Agencia (20+21) | `completed` | `7b5d3e3` | `2026-12-24T22:10:29Z` |
| `QA-08` | Persistencia PostgreSQL Unificada (S04–S12), Seguranca Final e Smoke E2E Producao | `completed` | `d8e68a9` | `2026-12-24T22:34:26Z` |

---

## Checklist Detalhado por Etapa

### `QA-01` — Shell Global, Navegacao Unica, Largura Full-Width, Rotas/Aliases e Botoes
- [x] Remover barra interna duplicada de abas nos 10 modulos que ja possuem abas no `GhlHeader`
- [x] Remover sub-nav redundante em telas de aba unica (`Dashboard`, `Ask AI`, `AI Studio`, `Media Storage`)
- [x] Mover botao verde de colapsar sidebar para a borda inferior direita (paridade GHL)
- [x] Exibir `Nome + Cidade/Estado` (ou dominio) no Location Switcher em vez de `loc_...`
- [x] Ajustar espacamento e badges do `GhlHeader` e expandir containers de modulo para `w-full`
- [x] Corrigir `syncFromPathname` com aliases e prefixos (`/ai-studio`, `/ai-agents/*`, `/memberships/client-portal*`) para eliminar fallbacks indevidos ao placeholder
- [x] Eliminar `+ +` duplicado em todos os botoes de criacao
- [x] Validar `npm run lint && npm test && npm run build`

### `QA-02` — Padronizacao 100% i18n (`pt-BR`, `es`, `en`)
- [x] Restaurar acentuacao completa em `pt-BR` (`packages/shared` + `apps/admin`)
- [x] Revisar acentuacao e naturalidade em `es` e fidelidade de termos GHL em `en`
- [x] Eliminar 100% das strings hardcoded em ingles vazando nas visoes em `pt-BR`/`es`
- [x] Adicionar teste automatizado de paridade i18n e validacao de acentuacao `pt-BR`
- [x] Validar `npm run lint && npm test && npm run build`

### `QA-03` — Onboarding Ask AI + Dashboard 100% Paridade GHL
- [x] Tornar chat do `/ask-ai` contextual a etapa do onboarding + integracao `llm-gateway`
- [x] Validar fluxo completo 4 perguntas + Alterar + 63 ativos + Modal + Wallet + 3 Quick Wins
- [x] Atualizar widgets do Dashboard com `(Alteracao de status)`, dropdown de pipeline interno, icone de filtro, grafico horizontal com eixo monetario e colunas `Cumulativo` / `Conversao proxima etapa` no Funil
- [x] Alinhar toolbar superior do Dashboard ao layout exato do GoHighLevel
- [x] Validar `npm run lint && npm test && npm run build`

### `QA-04` — Conversas, Calendarios, Contatos (360) e Oportunidades (CRUD Completo)
- [x] Corrigir layout full-height 3 colunas de Conversas, eliminar scrollbar horizontal do composer e truncamento das pills de filtro
- [x] Garantir CRUD completo (API + UI + confirmacao) em Conversas (Threads, Manual Actions `DELETE`, Snippets, Trigger Links)
- [x] Aprimorar grade horaria Dia/Semana e drawer de detalhes em Calendarios + Booking Widget + CRUD completo em `calendar-groups`, `calendar-services`, `calendar-rentals`, `calendar-connections`, Calendarios e Agendamentos
- [x] Validar Smart Lists (`PATCH`/`DELETE`), 14 acoes em massa, Empresas (14 colunas), Import/Export CSV, Notas (`PATCH`/`DELETE`), Tarefas e Ficha 360 em Contatos
- [x] Validar Kanban full-width com drag-and-drop, acoes rapidas no card, Lista, Previsao e CRUD completo de Pipelines/Etapas e Oportunidades
- [x] Validar `npm run lint && npm test && npm run build`

### `QA-05` — Pagamentos, Automacao, AI Studio e Agentes de IA (CRUD Completo)
- [x] Validar 11 abas + 7 Settings de Pagamentos + CRUD completo (API + UI) em Faturas/Orcamentos, Documentos (`PATCH`/`DELETE`), Pedidos (`DELETE`), Assinaturas (`PATCH`/`DELETE`), Links, Produtos (`PATCH`), Colecoes (`PATCH`/`DELETE`), Cupons (`PATCH`) e Vale-Presentes (`PATCH`/`DELETE`)
- [x] Enriquecer e testar o Visual Workflow Canvas Builder (4 abas, Triggers Turbo-Static, If/Else, Wait, Split, Goal, Testar, Publicar, Receitas, JSON) + CRUD completo de Pastas (`PATCH`/`DELETE`) e Workflows
- [x] Integrar AI Studio (`/vibe`) e Agentes de IA ao `llm-gateway` (HubAgy/OpenRouter) + CRUD completo em Projetos AI Studio (`PATCH`/`DELETE`) e todas 8 abas de Agentes de IA (`managed`, `managed/folders`, `voice`, `conversation`, `knowledge-bases`, `sources`, `faqs`, `content`)
- [x] Validar `npm run lint && npm test && npm run build`

### `QA-06` — Marketing (Social Planner GHL), Sites (13 Abas) e Turbo-Static Bridge (CRUD Completo)
- [x] Evoluir Marketing > Social Planner para nivel GHL (conectores multi-rede, Calendario/Lista/Fila/Aprovacoes, CSV em massa, composer com preview)
- [x] Implementar CRUD 100% completo (`PATCH` + `DELETE` em API + UI + `audit_logs`) em TODAS 9 abas de Marketing (`social`, `emails/campaigns`, `emails/templates`, `snippets`, `timers`, `trigger-links`, `affiliates/campaigns`, `ads`, `prospecting`) + sync Brand Boards Turbo-Static
- [x] Adicionar fluxo "Criar a partir de Template" (Biblioteca Turbo-Static) nas abas de Sites + CRUD 100% completo em `sites/list`, `steps`, `blogs`, `captures` (Formularios/Pesquisas/Quizzes), `qr-codes`, `domains` e `redirects`
- [x] Validar SSO JWT `?embed=crm`, CSP `frame-src`, status da ponte e webhooks HMAC-SHA256 com Turbo-Static
- [x] Validar `npm run lint && npm test && npm run build`

### `QA-07` — Membros, Midia, Reputacao, Relatorios, Marketplace, Settings (23) e Agencia (20+22) (CRUD Completo)
- [x] Validar Membros (5 grupos) com CRUD 100% completo em `courses`, `communities` e `credentials` + Midia com CRUD em `folders` (`PATCH`/`DELETE`) e `assets` (`PATCH` renomear/mover, lixeira, restaurar, excluir)
- [x] Implementar CRUD 100% completo em Reputacao (`requests`, `reviews/reply`, `video-testimonials`, `widgets`), Relatorios (`custom-reports`) e App Marketplace (`tickets`, instalar/desinstalar OAuth PKCE)
- [x] Implementar CRUD 100% completo em Configuracoes Sub-Conta (`objects`, `custom-fields`, `custom-values`, `scoring/rules`, `tags`, `integrations` desconectar, `private-tokens`) e Visao/Configuracoes da Agencia (`sub-accounts`, `custom-menu-links`, `announcements`, `private-tokens`, `snapshots`, `templates`, `ideas`)
- [x] Validar `npm run lint && npm test && npm run build`

### `QA-08` — Persistencia PostgreSQL Unificada (S04–S12), Seguranca e Verificacao E2E Producao
- [x] Unificar persistencia dos stores S04–S12 em PostgreSQL via `pgDriver` com migracao automatica de `env.DATA_DIR/*.json` e fallback seguro
- [x] Auditar headers de seguranca, CSP para `crm.hubagy.com` e `turbo-static.hubagy.com`, RBAC, isolamento tenant e audit logs
- [x] Adicionar suite smoke E2E cobrindo todas as rotas criticas S01–S12 + confirmar workflow GHCR Docker limpo
- [x] Validar `npm run lint && npm test && npm run build` e concluir handoff final
