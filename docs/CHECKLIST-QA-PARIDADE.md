# Checklist de Execucao — QA ao Vivo, Paridade GoHighLevel v2 e Refinamento (`QA-01` a `QA-08`)

> **Repositorio:** `Diegaosx/crm-alto-nivel` (branch `main`)
> **Imagem Docker:** `ghcr.io/diegaosx/crm-alto-nivel:latest`
> **Dominios Ativos:** `https://crm.hubagy.com` | `https://crm-alto-nivel-production.up.railway.app`
> **Plano Mestre:** [PLANO_QA_PARIDADE_GHL.md](./PLANO_QA_PARIDADE_GHL.md)

## Tabela de Entregas

| Etapa | Descricao | Status | Commit SHA | Concluido em (UTC) |
| :--- | :--- | :--- | :--- | :--- |
| `QA-01` | Shell Global, Abas Unicas, Full-Width, Rotas/Aliases e Botoes | `pending` | — | — |
| `QA-02` | i18n 100% (`pt-BR` com acentuacao nativa, `es`, `en`) — Zero Ingles Vazando | `pending` | — | — |
| `QA-03` | Paridade GoHighLevel: Onboarding Ask AI (`/ask-ai`) + Dashboard (`/dashboard`) | `pending` | — | — |
| `QA-04` | QA Profundo: Conversas (3 Colunas), Calendarios, Contatos (Ficha 360) e Oportunidades | `pending` | — | — |
| `QA-05` | QA Profundo: Pagamentos (11 Abas + 7 Settings), Automacao (Canvas), AI Studio e Agentes IA | `pending` | — | — |
| `QA-06` | QA Profundo: Marketing (Social Planner GHL), Sites (13 Abas) e Bridge Turbo-Static | `pending` | — | — |
| `QA-07` | QA Profundo: Membros, Midia, Reputacao, Relatorios, Marketplace, Settings (22) e Agencia (20+21) | `pending` | — | — |
| `QA-08` | Persistencia PostgreSQL Unificada (S04–S12), Seguranca Final e Smoke E2E Producao | `pending` | — | — |

---

## Checklist Detalhado por Etapa

### `QA-01` — Shell Global, Navegacao Unica, Largura Full-Width, Rotas/Aliases e Botoes
- [ ] Remover barra interna duplicada de abas nos 10 modulos que ja possuem abas no `GhlHeader`
- [ ] Remover sub-nav redundante em telas de aba unica (`Dashboard`, `Ask AI`, `AI Studio`, `Media Storage`)
- [ ] Mover botao verde de colapsar sidebar para a borda inferior direita (paridade GHL)
- [ ] Exibir `Nome + Cidade/Estado` (ou dominio) no Location Switcher em vez de `loc_...`
- [ ] Ajustar espacamento e badges do `GhlHeader` e expandir containers de modulo para `w-full`
- [ ] Corrigir `syncFromPathname` com aliases e prefixos (`/ai-studio`, `/ai-agents/*`, `/memberships/client-portal*`) para eliminar fallbacks indevidos ao placeholder
- [ ] Eliminar `+ +` duplicado em todos os botoes de criacao
- [ ] Validar `npm run lint && npm test && npm run build`

### `QA-02` — Padronizacao 100% i18n (`pt-BR`, `es`, `en`)
- [ ] Restaurar acentuacao completa em `pt-BR` (`packages/shared` + `apps/admin`)
- [ ] Revisar acentuacao e naturalidade em `es` e fidelidade de termos GHL em `en`
- [ ] Eliminar 100% das strings hardcoded em ingles vazando nas visoes em `pt-BR`/`es`
- [ ] Adicionar teste automatizado de paridade i18n e validacao de acentuacao `pt-BR`
- [ ] Validar `npm run lint && npm test && npm run build`

### `QA-03` — Onboarding Ask AI + Dashboard 100% Paridade GHL
- [ ] Tornar chat do `/ask-ai` contextual a etapa do onboarding + integracao `llm-gateway`
- [ ] Validar fluxo completo 4 perguntas + Alterar + 63 ativos + Modal + Wallet + 3 Quick Wins
- [ ] Atualizar widgets do Dashboard com `(Alteracao de status)`, dropdown de pipeline interno, icone de filtro, grafico horizontal com eixo monetario e colunas `Cumulativo` / `Conversao proxima etapa` no Funil
- [ ] Alinhar toolbar superior do Dashboard ao layout exato do GoHighLevel
- [ ] Validar `npm run lint && npm test && npm run build`

### `QA-04` — Conversas, Calendarios, Contatos (360) e Oportunidades
- [ ] Corrigir layout full-height 3 colunas de Conversas, eliminar scrollbar horizontal do composer e truncamento das pills de filtro
- [ ] Aprimorar grade horaria Dia/Semana e drawer de detalhes em Calendarios + Booking Widget
- [ ] Validar Smart Lists, 14 acoes em massa, Empresas (14 colunas), Import/Export CSV e Ficha 360 em Contatos
- [ ] Validar Kanban full-width com drag-and-drop, acoes rapidas no card, Lista, Previsao e Pipelines em Oportunidades
- [ ] Validar `npm run lint && npm test && npm run build`

### `QA-05` — Pagamentos, Automacao, AI Studio e Agentes de IA
- [ ] Validar 11 abas + 7 Settings de Pagamentos (incluindo SHA-256 em Contratos e sync Produtos Turbo-Static)
- [ ] Enriquecer e testar o Visual Workflow Canvas Builder (4 abas, Triggers Turbo-Static, If/Else, Wait, Split, Goal, Testar, Publicar, Receitas, JSON)
- [ ] Integrar AI Studio (`/vibe`) ao `llm-gateway` e publicacao direta em Sites/Turbo-Static
- [ ] Validar todas as 8 abas de Agentes de IA (Managed 9 casos de uso, Voice AI, Conversation AI, KB + Gaps, Templates, Content AI, Logs, Uso)
- [ ] Validar `npm run lint && npm test && npm run build`

### `QA-06` — Marketing (Social Planner GHL), Sites (13 Abas) e Turbo-Static Bridge
- [ ] Evoluir Marketing > Social Planner para nivel GHL (conectores multi-rede, Calendario/Lista/Fila/Aprovacoes, CSV em massa, composer com preview)
- [ ] Validar todas 9 abas de Marketing (incluindo Brand Boards sync Turbo-Static e Affiliate Manager)
- [ ] Adicionar fluxo "Criar a partir de Template" (Biblioteca Turbo-Static) nas abas de Sites
- [ ] Validar SSO JWT `?embed=crm`, CSP `frame-src`, status da ponte e webhooks HMAC-SHA256 com Turbo-Static
- [ ] Validar `npm run lint && npm test && npm run build`

### `QA-07` — Membros, Midia, Reputacao, Relatorios, Marketplace, Settings (22) e Agencia (20+21)
- [ ] Validar Membros (5 grupos), Armazenamento de Midia (upload real + magic bytes + pastas + lixeira)
- [ ] Validar Reputacao (8 abas + 9 settings), Relatorios (7 abas com graficos e export CSV) e App Marketplace (7 abas + filtros + OAuth PKCE)
- [ ] Validar todas 22 telas de Configuracoes de Sub-Conta e toda Visao da Agencia (20 modulos + 21 Configuracoes de Agencia)
- [ ] Validar `npm run lint && npm test && npm run build`

### `QA-08` — Persistencia PostgreSQL Unificada (S04–S12), Seguranca e Verificacao E2E Producao
- [ ] Unificar persistencia dos stores S04–S12 em PostgreSQL via `pgDriver` com migracao automatica de `env.DATA_DIR/*.json` e fallback seguro
- [ ] Auditar headers de seguranca, CSP para `crm.hubagy.com` e `turbo-static.hubagy.com`, RBAC, isolamento tenant e audit logs
- [ ] Adicionar suite smoke E2E cobrindo todas as rotas criticas S01–S12 + confirmar workflow GHCR Docker limpo
- [ ] Validar `npm run lint && npm test && npm run build` e concluir handoff final
