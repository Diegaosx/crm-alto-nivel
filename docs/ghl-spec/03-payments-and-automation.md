# Especificacao 03 — Payments & Commerce (11 Abas + 7 Sub-telas de Settings) e Automation (Workflows & Canvas Builder)

## 1. Modulo `Payments` (`/v2/location/:locationId/payments/*`)

Auditado integralmente na conta de referencia GoHighLevel v2 (`diAa14bSgnmqrh5gxEml`), o modulo **Payments** centraliza faturamento, contratos assinaveis, pedidos de funis e lojas (**integrados com o checkout de Stores e Funnels do Turbo-Static**), assinaturas, links de pagamento, catalogo de produtos, cupons, gift cards, configuracoes fiscais/frete e gateways.

### 1.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 11 Abas Exatas)
1. `Invoices & Estimates` (`/payments/invoices` + dropdown: `All Invoices`, `Recurring Invoices`, `Estimates`, `Invoice & Estimate Settings`)
2. `Documents & Contracts` (`/payments/proposals-estimates` + dropdown: `All Documents & Contracts`, `Templates`)
3. `Orders` (`/payments/v2/orders` + `Abandoned Checkouts`)
4. `Subscriptions` (`/payments/v2/subscriptions`)
5. `Payment Links` (`/payments/v2/paymentlinks`)
6. `Transactions` (`/payments/v2/transactions`)
7. `Products` (`/payments/products` + `Collections` + `Inventory`)
8. `Coupons` (`/payments/coupons`)
9. `Gift Cards` (`/payments/gift-cards` + `Gift Card Orders`)
10. `Settings` (`/payments/settings/receipts` — menu lateral interno com **7 sub-telas auditadas**)
11. `Integrations` (`/payments/integrations`)

---

### 1.2. Detalhamento Completo de Cada Aba de `Payments`

#### Aba 1: `Invoices & Estimates` (`/payments/invoices`)
- **Banner de Gateway:** Quando nenhum provedor esta ativo, exibe alerta `Connect at least one payment gateway to start receiving payments` com CTA `Integrate Payment Gateway`.
- **4 Cards de KPI no Topo:**
  1. `0 Invoice(s) in Draft` — `$0.00`
  2. `0 Invoice(s) in Due` — `$0.00`
  3. `0 Invoice(s) received` — `$0.00`
  4. `0 Invoice(s) Overdue` — `$0.00`
- **Filtros e Acoes:** `Start Date`, `End Date`, `Search`, `Filters` (Status: `Draft`, `Sent`, `Payment Processing`, `Paid`, `Partially Paid`, `Overdue`, `Void`), exportacao CSV e botao primario **`+ New`** (`New Invoice`, `New Recurring Invoice`, `New Estimate`).
- **Colunas da Tabela:** `Invoice Name`, `Invoice Number`, `Customer`, `Issue Date`, `Amount`, `Status`, `Actions` (Visualizar, Editar, Enviar por Email/SMS/WhatsApp, Copiar Link Publico, Registrar Pagamento Manual, Converter Estimate em Invoice, Baixar PDF, Duplicar, Anular/Void).
- **Editor Visual de Invoice / Estimate:**
  - Logo e dados da empresa (`Business Profile`), selecao de `Contact` do CRM, `Invoice Number`, `Issue Date`, `Due Date`, itens de linha vinculados a `Products` (ou item avulso), quantidade, preco unitario, impostos por item, desconto (`%` ou valor fixo), cronograma de pagamento parcial (`Payment Schedule / Deposit`), termos/notas, anexos, auto-lembretes antes/depois do vencimento e preview do link publico de pagamento (`/pay/invoice/:token`).

#### Aba 2: `Documents & Contracts` (`/payments/proposals-estimates`)
- **Cabecalho Auditado:** `Documents & Contracts (Proposals, Estimates & Contracts) — Manage and oversee all documents & contracts created for your business.`
- **5 Abas de Status com Contadores:** `Draft (0)`, `Waiting for others (0)`, `Completed (0)`, `Declined/Void (0)`, `Archived (0)`.
- **Filtros e Colunas:** `Start Date`, `End Date`, `Search...`; colunas `Title`, `Status`, `Customer`, `Date modified`, `Value`, `Actions`.
- **Construtor Visual de Propostas e Contratos com Assinatura Eletronica:**
  - Paginas multiplas com blocos arrastaveis: `Text`, `Image`, `Video`, `Table`, `Product List` (tabela de precos interativa com itens opcionais/quantidades ajustaveis pelo cliente e geracao automatica de fatura ao assinar!), `Signature` (assinatura desenhada, digitada ou upload com certificado de auditoria SHA-256 via `crypto-shield.ts` contendo IP, timestamp UTC, e-mail verificado e hash do documento), `Initials`, `Date`, `Text Field` e `Checkbox`.
  - Multiplos signatarios (`Primary Recipient` + co-signatarios com ordem de assinatura sequencial ou paralela) + biblioteca `Templates`.

#### Aba 3: `Orders` (`/payments/v2/orders`)
- Centraliza todos os pedidos gerados em **Funis (Order Forms 1-step e 2-step), Lojas (`Stores`) do Turbo-Static**, `Payment Links`, `Invoices` e `Forms`.
- Sub-visao `Abandoned Checkouts`: carrinhos iniciados e nao concluidos (sincronizados em tempo real via webhook assinado do **Turbo-Static** para disparar workflows de recuperacao de carrinho!).
- Filtros por periodo, status (`Completed`, `Pending`, `Refunded`, `Partially Refunded`, `Cancelled`), status de entrega (`Fulfilled`, `Unfulfilled`, `Partially Fulfilled`) e origem (`Funnel`, `Website`, `Store`, `Invoice`, `Payment Link`).
- Detalhe do Pedido: itens comprados, order bumps, upsells 1-click, impostos, frete, endereço de entrega/retirada, registro de codigo de rastreio (`Fulfill items`), reembolso total/parcial e link direto para o `Contact` e a `Transaction`.

#### Aba 4: `Subscriptions` (`/payments/v2/subscriptions`)
- **Cabecalho Auditado:** `Subscriptions — Keep track of customer subscriptions created via order forms` + botao primario **`+ Add Subscription`**.
- **Filtros e Colunas:** `Start Date`, `End Date`, `Filters`; colunas `Provider`, `Customer`, `Source`, `Created`, `Amount`, `Status` (`Active`, `Trialing`, `Past Due`, `Paused`, `Cancelled`, `Expired`), `Actions` (Pausar, Cancelar imediato ou no fim do ciclo, Atualizar cartao/metodo de pagamento, Ver faturas vinculadas).

#### Aba 5: `Payment Links` (`/payments/v2/paymentlinks`)
- **Cabecalho Auditado:** `Payment Links — Create and Manage your Payment Links` + botao **`Create New Payment Link`**.
- **Filtros e Colunas:** `Start Date`, `End Date`, `Filters`; colunas `Name`, `Link Url` (copiavel + QR Code), `Status` (`Active` / `Deactivated`), `Price`, `Created At`, `Actions`.
- **Configurador do Payment Link:** Selecao de 1 ou mais produtos/precos, permitir ajuste de quantidade, coletar endereço de cobrança/entrega, telefone obrigatorio, campo de cupom, Call-to-Action (`Pay`, `Book`, `Donate`, `Subscribe`), redirecionamento pos-compra ou mensagem customizada e preview ao vivo lado a lado.

#### Aba 6: `Transactions` (`/payments/v2/transactions`)
- **Cabecalho Auditado:** `Transactions — Track customer payments at a single place` + botao **`Import as CSV`** e exportacao CSV.
- **Filtros e Colunas:** `Start Date`, `End Date`, `Filters` (status `Succeeded`, `Failed`, `Refunded`, `Pending`, metodo, provedor); colunas `Customer`, `Provider`, `Source`, `Transaction Date`, `Amount`, `Status`, `Actions` (Ver recibo PDF, Reenviar recibo, Estornar/Refund).

#### Aba 7: `Products` (`/payments/products`)
- **3 Sub-visoes:** `Products`, `Collections` e `Inventory`.
- **Cadastro Completo de Produto:**
  - `Title`, `Description` (rich text), `Media` (galeria de imagens/video integrada ao `Media Storage`), `Product Collection`, `Include in Online Store` (**sincroniza automaticamente o produto, variantes, estoque e precos com a vitrine `Stores` do Turbo-Static!**), `Product Tax Category` / `Statement Descriptor`.
  - **Multiplos Precos (`Pricing`):** `One-time` ou `Recurring` (diario, semanal, mensal, trimestral, anual), moeda (`BRL`, `USD`, `EUR`, etc.), `Compare-at price`, `Trial period (days)`, `Number of payments` (parcelamento/assinatura finita), `Setup fee` e `Membership Offer` (libera automaticamente curso/comunidade em `Memberships` apos pagamento!).
  - **Variantes (`Variants`):** Ex.: Tamanho (`P`, `M`, `G`) x Cor, com SKU, preco, estoque (`Track inventory`, `Continue selling when out of stock`) e dimensoes/peso para frete.

#### Aba 8: `Coupons` (`/payments/coupons`)
- **Cabecalho Auditado:** `Coupons — Manage coupon discounts to increase conversion` + botao **`Create Coupon`**.
- **Abas de Filtro:** `All`, `Active`, `Scheduled`, `Expired`.
- **Colunas:** `Coupon name`, `Coupon code` (gerador aleatorio ou manual uppercase), `Discount` (`Percentage %` ou `Fixed Amount $`), `Start Date`, `Status`, `Redemption Count`, `Actions`.
- **Regras do Cupom:** Limite total de resgates, limite de 1 uso por cliente, data/hora de inicio e fim, aplicacao a todos os produtos ou produtos especificos e aplicabilidade a cobrancas futuras de assinaturas.

#### Aba 9: `Gift Cards` (`/payments/gift-cards`)
- **Cabecalho Auditado:** `Gift Cards — Your all-in-one gift card hub for creation, distribution, and redemption` + botao **`Create Gift Card`**.
- Criacao de produtos de cartao-presente com denominacoes fixas (ex.: `$25`, `$50`, `$100`) ou valor customizado, arte personalizada, validade, envio direto para o presenteado com agendamento de data, codigo unico de alta entropia (`crypto-shield.ts`), consulta de saldo residual e resgate parcial/total no checkout.

#### Aba 10: `Settings` (`/payments/settings/*` — Todas as 7 Sub-telas Auditadas no DOM)
Ao clicar em `Settings` dentro de `Payments`, abre um menu interno contendo exatamente estas **7 sub-telas** (mais `Taxes` configuravel):
1. **`Receipts` (`/payments/settings/receipts`):**
   - Toggle `Enable automatic sales receipts for payments`, `Title *` (`RECEIPT`), `Receipt prefix *` (`REC-`), `Receipt start number *` (`1001`, auto-incremental atomico no Postgres), `From Name`, `From Email`, `Subject *`, `Email Template` (`Default` ou customizado) e editor rich-text `Add Notes / Terms` + botao `Save`.
2. **`Payment Links` (`/payments/settings/payment-links`):**
   - `Payment Link Customization`: `Choose Theme`, botao `Use Brand Board` (puxa cores/logo do `Brand Boards`), `Background Color` (`#FFFFFF`), `Button Color` (`#155EEF`), termos customizados e `Preview` interativo ao vivo com subtotal, impostos, campos `First Name *`, `Last Name *`, `Email *` e botao `Pay`.
3. **`Miscellaneous Charges` (`/payments/settings/miscellaneous-charges`):**
   - `Processing Charges`: Toggle `Enable passing processing charges to customers` (*Fees incurred in processing customer payments like Credit Card processing fees or convenience fees can be passed on to the customers*), percentual/taxa fixa e rotulo exibido no checkout.
4. **`Subscriptions` (`/payments/settings/subscriptions`):**
   - `Subscription Settings`: `Manage failed payments for subscriptions` -> `Add retry` (ate 3-4 tentativas agendadas com intervalo em dias), `Subscription status` apos falha de todas as tentativas (`Cancel the subscription`, `Mark as unpaid`, `Leave active`), e `Manage Invoices for failed Subscription Payments` -> toggle `Automatically create invoices for failed subscription payments`.
5. **`Taxes` (`/payments/settings/taxes`):**
   - Taxas manuais ou automaticas por pais/estado/regiao, `Tax ID`, opcao `Prices include tax` vs `Add tax on top of price`.
6. **`Shipping Origin` (`/payments/settings/shipping-origin`):**
   - Formulario `Where do you ship from`: `Business Name *`, `Phone *`, `Email *`, `Street 1 *`, `Street 2`, `Country *`, `State *`, `City *`, `Zip *` + `Save`.
7. **`Shipping & Delivery` (`/payments/settings/shipping`) + `Pickup in Store` (`/payments/settings/pickup-in-store`):**
   - `Shipping`: `General Profile (Default Shipping Profile for all Products)` -> `Add Zones` (paises/estados + tarifas por faixa de valor do pedido ou peso), `Custom Profile` (`Add Custom` para grupos especificos de produtos), e `Shipping rules & restrictions` (`Include product taxes in subtotal for shipping calculation`, `Block shipping if no conditions match`).
   - `Pickup in store`: `Add pickup location` (nome da loja, endereço, prazo estimado de preparo e instrucoes de retirada presencial exibidas no checkout).

#### Aba 11: `Integrations` (`/payments/integrations`)
- **Provedores Auditados + Suporte Brasil/Global:**
  - `Stripe` (Cartoes, Apple Pay, Google Pay, PIX/Boleto via Stripe BR, multi-moeda)
  - `PayPal` (Saldo PayPal, cartoes, Venmo)
  - `Authorize.net` (Cartoes e ACH)
  - `NMI`
  - `Square`
  - **Conectores Nativos LatAm/Brasil (Extensao Marketplace):** `Asaas` e `Mercado Pago` (PIX com QR Code instantaneo + webhook HMAC verificado por `verifyWebhookSignature` e `ReplayGuard` do `crypto-shield.ts`, Cartao de Credito e Boleto)
  - `Manual Payment Methods` (`Cash on Delivery`, `Bank Transfer / PIX Manual`, instrucoes customizadas no checkout).
- Modo `Live` vs `Test / Sandbox` selecionavel por gateway, com todas as chaves secretas cifradas via `encryptSecretAtRest`.

---

## 2. Modulo `Automation` (`/v2/location/:locationId/automation/*`)

O motor nervoso do CRM: todas as acoes nos modulos `Contacts`, `Calendars`, `Conversations`, `Opportunities`, `Payments`, `AI Agents`, `Memberships`, `Reputation` e todos os eventos externos vindos do **`Turbo-Static`** (submissao de Form/Survey/Quiz, visita de pagina, clique em Trigger Link, pedido em Store/Funnel, carrinho abandonado, mensagem no Web Chat) convergem para os **Workflows**.

### 2.1. Sub-abas Superiores Exatas (3 Abas Auditadas)
1. `Workflows` (`/automation/workflows?listTab=all`)
2. `Overview` (`/automation/overview`)
3. `Global Workflow Settings` (`/automation/workflows/settings`)

---

### 2.2. Lista de Workflows e Receitas (`Workflows` List View)
- **Abas de Filtro Rapido:** `All Workflows`, `Draft`, `Published`, `Needs Review` (workflows com erros recentes).
- **Barra de Acoes:** `Create Folder`, busca instantanea, filtro por Trigger/Action, acoes em massa (mover para pasta, publicar, colocar em rascunho, excluir) e botao primario **`+ Create Workflow`** (`Start from Scratch`, `Select from Recipe`, `Import from Campaign`).
- **Workflows Pre-instalados pelo Onboarding (`63 assets added` — 7 Workflows Padrao Auditados):**
  - Ex.: `Fast 5 Lead Nurture`, `Appointment Confirmation + Reminders (24h / 1h)`, `Missed Call Text Back`, `No-Show Re-engagement`, `Google Review Request after Deal Won`, `Website Chat / Form Lead Follow-up`, `Reactivation / Win Back Campaign`.
- **Galeria de Receitas (`Workflow Recipes`):** 18+ receitas prontas categorizadas (`Lead Nurture`, `Appointment Booking`, `Payments & Abandoned Cart`, `Reputation`, `Facebook/Instagram DM Automation`, `WhatsApp Welcome`, `Birthday Reminder`, `Webinar Reminder`).

---

### 2.3. `Workflow Visual Canvas Builder` (`/automation/workflows/:workflowId`)

Ao abrir qualquer workflow, a tela entra em modo fullscreen builder com **4 Abas no Topo Central** + botoes `Test Workflow`, `Draft / Publish` toggle e `Save`:

#### Topo do Builder — As 4 Abas Internas:
1. **`Builder`:**
   - Canvas visual infinito (zoom `+ / - / Fit`, minimapa, grid pontilhado, desfazer/refazer historico de versoes e assistente **`Build with AI`** para descrever uma automacao em linguagem natural e gerar os nos automaticamente).
   - **Bloco Superior de Gatilhos (`+ Add New Trigger`):** Suporta multiplos triggers em paralelo (`OR`) com filtros granulares (`Filters`: ex.: `Form is Contact Us` AND `Tag includes VIP`).
   - **Fluxo Vertical Conectado de Nos (`+` entre cada aresta):** Permite inserir, copiar, mover, desabilitar temporariamente ou ramificar acoes.
2. **`Settings` (Configuracoes Individuais do Workflow):**
   - `Contact`: `Allow re-entry` (permitir que o mesmo contato entre mais de uma vez no workflow), `Stop on response` (encerrar automacao assim que o cliente responder por SMS/Email/WhatsApp/Chat).
   - `Schedule / Time Window`: `Timezone` (`Account Timezone` vs `Contact Timezone`), `Specific Time Window` (ex.: executar mensagens apenas Seg-Sex das `08:00` as `19:00`).
   - `Sender Details`: `From Name` e `From Email` padrao para todos os nos de e-mail deste workflow.
   - `Conversations`: `Mark conversation as read` para mensagens automaticas enviadas.
3. **`Enrollment History`:**
   - Tabela auditavel de todos os contatos inscritos no workflow: `Contact`, `Date Enrolled`, `Current Action`, `Status` (`Active`, `Finished`, `Stopped on Response`, `Removed`, `Error`), `Next Execution Time` e acoes manuais (`Remove from workflow`, `Force execute next step`).
4. **`Execution Logs`:**
   - Log detalhado passo-a-passo de cada no executado (`Node Name`, `Contact`, `Status: Executed / Skipped / Failed`, `Executed At`, payload de entrada/saida, motivo do erro e botao `Retry`).

---

### 2.4. Catalogo Completo de `Triggers` e `Actions` Obrigatorios no Motor

#### Categorias de `Triggers` (Gatilhos):
- **Contact:** `Contact Created`, `Contact Changed`, `Contact Tag` (Added/Removed), `Contact DND`, `Note Added/Changed`, `Task Added/Reminder/Completed`, `Birthday Reminder`, `Custom Date Reminder`, `Lead Score Changed`.
- **Events / Calendars:** `Customer Booked Appointment`, `Appointment Status` (`Confirmed`, `Cancelled`, `Showed`, `No-show`, `Rescheduled`).
- **Opportunities:** `Opportunity Created`, `Opportunity Status Changed` (`Open`, `Won`, `Lost`, `Abandoned`), `Pipeline Stage Changed`, `Stale Opportunities` (oportunidade parada na etapa por X dias).
- **Communications:** `Customer Replied` (filtro por canal: SMS, Email, WhatsApp, Live Chat, IG DM, FB Messenger), `Call Status` (`Incoming`, `Missed`, `Voicemail`, `Completed`), `Email Events` (`Opened`, `Clicked`, `Bounced`, `Unsubscribed`), `Trigger Link Clicked`, `Number Validation`.
- **Sites & Turbo-Static Events (Recebidos via Webhook Assinado do Turbo-Static):**
  - `Form Submitted`, `Survey Submitted`, `Quiz Submitted` (com filtro de score/tier!), `Page View / Funnel Step Visited`, `Chat Widget Message Started`, `QR Code Scanned`.
- **Payments & E-Commerce:** `Invoice` (`Sent`, `Paid`, `Overdue`), `Document & Contract` (`Sent`, `Viewed`, `Signed`, `Completed`), `Order Form Submission`, `Store Order Submitted`, `Abandoned Checkout`, `Subscription` (`Created`, `Cancelled`, `Payment Failed`), `Payment Received`, `Refund Issued`.
- **Memberships & Reputation:** `Course Access Granted`, `Category/Lesson Completed`, `Product Completed`, `Certificate Issued`, `Community Group Member Added`, `New Review Received`.
- **External / Developer:** `Inbound Webhook` (gera URL unica por workflow com mapeamento automatico de payload JSON de exemplo e validacao opcional de assinatura HMAC `crypto-shield`).

#### Categorias de `Actions` (Nos de Acao e Logica):
- **CRM & Contact Management:** `Create/Update Contact`, `Find Contact`, `Add Contact Tag`, `Remove Contact Tag`, `Assign to User` (fixo ou `Round Robin` ponderado entre vendedores!), `Remove Assigned User`, `Enable/Disable DND`, `Add to Notes`, `Create Task`, `Modify Contact Engagement Score`, `Delete Contact`, `Add/Update Custom Object`.
- **External Communications:** `Send Email` (com template ou HTML + anexos), `Send SMS`, `Send WhatsApp` (texto livre dentro da janela 24h ou Template HSM), `Call` (conectar vendedor ao lead / bridge call), `Voicemail` (voicemail drop), `Messenger`, `Instagram DM`, `Live Chat Message`, `Manual Call / Manual SMS` (insere na fila `Conversations > Manual Actions`), `Send Internal Notification` (Email, In-App Notification, SMS para a equipe), `Send Review Request`.
- **Opportunities & Payments:** `Create/Update Opportunity`, `Remove Opportunity`, `Send Invoice`, `Send Recurring Invoice`, `Send Document/Contract`, `Charge One-Time Stripe Payment`.
- **Memberships:** `Grant Course Offer`, `Revoke Course Offer`, `Grant Community Group Access`, `Issue Certificate`.
- **Flow Control & Logic:**
  - `If / Else` (multiplas branches nomeadas com grupos `AND / OR` sobre qualquer campo do contato, oportunidade, agendamento, pagamento, data/hora ou custom value + branch `None`).
  - `Wait` (`Time Delay` em minutos/horas/dias; `Event / Appointment Time` ex.: *24 hours before appointment*; `Wait for Contact Reply` ou `Wait for Trigger Link Click / Email Event` com timeout configuravel!).
  - `Goal Event` (salta o contato diretamente para este ponto do workflow assim que uma meta acontecer, ex.: cliente agendou ou pagou).
  - `Split` (teste A/B aleatorio de distribuicao percentual `50% / 50%` ate 5 caminhos com estatisticas de conversao por caminho).
  - `Go To` (conecta visualmente a outro no do mesmo workflow com deteccao automatica de loop infinito), `Add to Workflow`, `Remove from Workflow`, `Drip` (liberacao em lotes controlada: ex. `50 contatos a cada 15 minutos`), `Math Operation` e `Date/Time Formatter` / `Text Formatter` / `Number Formatter`.
- **AI Actions (Conectadas ao `llm-gateway.ts` + Debito de Wallet):** `GPT / Prompt AI Action` (gera resposta, classifica sentimento/intencao, extrai JSON estruturado para variaveis `{{workflow.ai_step.output}}`), `Conversation AI Bot Step`, `Appointment Booking AI Bot`.
- **Integrations:** `Custom Webhook` (`POST / GET / PUT / PATCH / DELETE` com headers/auth cifrados, query params e body JSON interpolado), `Google Sheets` (Lookup/Create/Update Row), `Slack`, `Meta Conversion API (CAPI)` e `Google Ads Offline Conversion`.

---

### 2.5. `Overview` (`/automation/overview`) e `Global Workflow Settings` (`/automation/workflows/settings`)
- **`Overview`:** Cards de metricas dos ultimos 7/30 dias (`Total Workflows Published`, `Contacts Enrolled`, `Actions Executed`, `Workflow Errors`, `Time Saved`), tabela `Workflows with Errors` com link direto para o log do no que falhou e grafico de volume diario de execucoes na fila (`queue-cache.ts`).
- **`Global Workflow Settings`:** Lista de e-mails de administradores que recebem alerta diario/imediato quando um workflow apresenta falha critica, pausa automatica apos N erros consecutivos e configuracoes padrao de janela de envio.
