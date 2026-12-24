# Especificacao 00 — Shell Global, Popovers, Onboarding Conversacional e Editor de Dashboards

## 1. Escopo e Diretrizes Arquiteturais

- **Repositorio Alvo:** `Diegaosx/crm-alto-nivel` (construido sobre a fundacao de seguranca do `Kore-Base`).
- **Paridade Visual e Comportamental:** 100% fiel ao GoHighLevel v2 (Sub-Account View e Agency View), reproduzindo menus, sub-abas, barras de ferramentas, popovers, drawers, atalhos de teclado, fluxos iniciais de conta nova, gamificacao de creditos na carteira e estados vazios.
- **Unica Exclusao Determinada pelo Usuario:** O botao/chat de suporte proprio do GoHighLevel (`Support` / icone `?` de atendimento ao cliente do GHL) nao deve ser clonado. Todos os demais elementos da plataforma sao obrigatorios.
- **Idiomas Suportados (i18n Nativo Kore-Base):** Estritamente os 3 idiomas ja presentes em `packages/shared`:
  - `pt-BR` (Portugues do Brasil)
  - `es` (Espanol)
  - `en` (English)
- **Seguranca Baseada no Kore-Base:**
  - Criptografia simetrica e hashing de segredos/tokens via `apps/api/src/security/crypto-shield.ts`.
  - Autenticacao JWT + Refresh Token rotativo por dispositivo (`user_sessions`), TOTP 2FA/MFA, OAuth (`google`, `github`) e Magic Link.
  - Isolamento estrito multi-tenant em todas as queries PostgreSQL (`agency_id` e `location_id`) + trilha imutavel em `audit_logs`.

---

## 2. Anatomia Completa do Shell Global (Sub-Account View)

### 2.1. Sidebar Esquerda Escura (`#1e2430`)
- **Dimensoes e Estados:**
  - Expandida: largura fixa `224px`.
  - Colapsada: largura fixa `56px` (exibe apenas icones centralizados com tooltip instantaneo no hover).
  - Botao de Alternancia (`Collapse / Expand sidebar`): botao circular verde (`20px x 20px`, `#10b981`) flutuando na borda inferior direita da sidebar (`x=212, y=857`), persistido por usuario em `localStorage`.
- **Zona 1 — Topo (Logo White-Label):**
  - Exibe o logotipo customizado da Agencia (`Agency Company Logo`) ou logotipo padrao do CRM Alto Nivel centralizado (`altura ~44px`).
- **Zona 2 — Seletor de Sub-conta (`Location Switcher`):**
  - Card retangular arredondado (`#2a3142`) exibindo icone circular de localizacao/usuario a esquerda, **Nome Fantasia da Sub-conta** em negrito (ex.: `Diegao`), **Cidade/UF** abaixo em cinza claro (ex.: `Salvador, BA`) e icone chevron duplo vertical a direita.
  - **Popover do Location Switcher (abre a direita ao clicar):**
    1. Campo de busca com lupa: `Search for a sub-account`.
    2. Botao/Link de navegacao superior em destaque azul com icone circular de retorno: **`Switch to Agency View`** (visivel apenas para papeis `agency_owner` e `agency_admin`).
    3. Divisor horizontal e rotulo em caixa alta `ALL ACCOUNTS`.
    4. Lista rolavel de sub-contas contendo:
       - Avatar circular com inicial da sub-conta.
       - Nome da sub-conta em negrito + endereco completo em segunda linha (`Residencial Parque do Imbui, Salvador, BA`).
       - Botao icone **Home** (define sub-conta padrao ao fazer login).
       - Botao icone **Pin** (fixa sub-conta no topo da lista).
- **Zona 3 — Busca Global (`Ctrl+K`) + Botao Raio Verde (`Quick Actions`):**
  - Dispostos lado a lado na mesma linha horizontal:
    1. **Botao/Input `Search`:** fundo `#2a3142`, lupa a esquerda, texto `Search` e badge de tecla `ctrlK` a direita.
    2. **Botao Quadrado Verde (`Quick Actions`):** fundo verde `#16a34a`, icone de raio branco (`32px x 32px`).
- **Modal Global `Command Palette` (`Search / Ctrl+K`):**
  - Acionado por clique na barra `Search` ou atalho global `Ctrl+K` / `Cmd+K`.
  - Fundo da aplicacao recebe `backdrop-filter: blur(6px)` translúcido.
  - Barra flutuante centralizada no topo em formato pilula branca com sombra suave contendo:
    - Icone de lupa a esquerda.
    - Input com placeholder animado dinamico (`Search for Contacts...`, `Search for Opportunities...`, `Search for Workflows...`, `Search for Settings...`).
    - Botao de microfone **`Start voice search`** (reconhecimento de voz Web Speech API) dentro do input a direita.
    - **3 botoes circulares de filtro rapido** ao lado direito da pilula:
      1. `All` (icone lupa azul ativo) — busca unificada em registros do CRM, aplicativos e rotas.
      2. `Apps` (icone formas geometricas) — filtra modulos e sub-aplicativos.
      3. `Navigation` (icone bussola) — filtra paginas e secoes de configuracoes para salto imediato via teclado (`Setas` + `Enter` + `Esc`).
- **Popover `Quick Actions` (6 Acoes Rapidas Auditadas):**
  - Abre card branco flutuante (`largura ~310px`) com titulo `Quick Actions` e 6 cartoes clicaveis:
    1. **`Add a Contact`** — Subtitulo: *Add a new Contact from scratch* (abre modal de criacao rapida de contato).
    2. **`Book an Appointment`** — Subtitulo: *Book a new appointment in calendar* (abre modal de agendamento padrao).
    3. **`Book a Service Appointment`** — Subtitulo: *Add a new appointment in Service* (abre modal de agendamento de servicos).
    4. **`Book a Rental Appointment`** — Subtitulo: *Add a new appointment in Rentals* (abre modal de reserva/locacao).
    5. **`Send a Review Request`** — Subtitulo: *Send a review request to the customer* (abre modal de envio de convite de avaliacao por SMS/Email/WhatsApp).
    6. **`Create an Opportunity`** — Subtitulo: *Create new qualified opportunity* (abre modal de criacao de oportunidade no pipeline).
- **Zona 4 — Menu Principal da Sub-conta (18 Modulos na Ordem Exata):**
  - **Bloco Operacional Superior (7 itens):**
    1. `Ask AI` (`/v2/location/:locationId/ask-ai`) — inclui ponto indicador azul a direita quando o onboarding ou recomendacao IA esta ativo.
    2. `Dashboard` (`/v2/location/:locationId/dashboard`)
    3. `Conversations` (`/v2/location/:locationId/conversations/conversations`)
    4. `Calendars` (`/v2/location/:locationId/calendars/view`)
    5. `Contacts` (`/v2/location/:locationId/contacts/smart_list/All`)
    6. `Opportunities` (`/v2/location/:locationId/opportunities/list`)
    7. `Payments` (`/v2/location/:locationId/payments/invoices`)
  - **Divisor Horizontal (`1px solid rgba(255,255,255,0.12)`)**
  - **Bloco de Crescimento, IA, Automacao e Gestao (10 itens):**
    8. `AI Studio` + badge amarelo **`Beta`** (`/v2/location/:locationId/vibe`)
    9. `AI Agents` (`/v2/location/:locationId/ai-agents/agent-studio`)
    10. `Marketing` (`/v2/location/:locationId/marketing/social-planner`)
    11. `Automation` (`/v2/location/:locationId/automation/workflows`)
    12. `Sites` (`/v2/location/:locationId/funnels-websites/funnels`)
    13. `Memberships` (`/v2/location/:locationId/memberships/client-portal/client-portal-ai`)
    14. `Media Storage` (`/v2/location/:locationId/media-storage`)
    15. `Reputation` (`/v2/location/:locationId/reputation/overview`)
    16. `Reporting` (`/v2/location/:locationId/reporting/reports`)
    17. `App Marketplace` (`/v2/location/:locationId/integration`)
- **Zona 5 — Rodape Ancorado da Sidebar (`Footer`):**
  18. `Settings` (`/v2/location/:locationId/settings/company`) — fixado na parte inferior esquerda, trocando a sidebar para o menu dedicado de 22 configuracoes com botao `<- Go Back` no topo.

---

### 2.2. Header Superior Global e Seus Drawers/Popovers (`altura 50px`, fundo `#ffffff`)

- **Lado Esquerdo do Header (`Top Sub-Nav`):**
  - Exibe o nome do modulo ativo em fonte media/negrito (`16px`) seguido pelas abas horizontais de segundo nivel daquele modulo.
  - A aba ativa possui texto azul `#2563eb` e borda inferior azul (`2px`). Abas com submenus exibem seta dropdown (`v`), como `Affiliate Manager` em Marketing e `Client Portal` em Sites.
- **Lado Direito do Header (Ordem Exata dos Controles Globais — Excluindo Apenas o Chat de Suporte GHL):**
  1. **Pilula `Wallet Credits` (`View credits`):**
     - Fundo lilas claro `#f3e8ff`, texto roxo `#6d28d9`, exibindo saldo formatado (ex.: `$2.00` -> `$17.00`).
     - **Ao clicar — Abre Drawer Lateral Direito `Wallet credits` (`largura ~380px`):**
       - Cabecalho: icone carteira + titulo `Wallet credits` + botao fechar `X`.
       - Card de Saldo Principal: rotulo `Wallet credits`, valor grande em destaque (`$17`) e barra de progresso roxa.
       - Card `WALLET CREDITS` com contador (`2/4 - 2 left`):
         - `Welcome credit` (`$2` — concluido com check verde e texto riscado)
         - `Complete any action` (`$15` — concluido com check verde e texto riscado)
         - `Join live setup call ->` (`+$25` — clicavel em roxo)
         - `Skip trial & become paid ->` (`+$50` — clicavel em laranja)
       - Card `SPEND YOUR CREDITS`:
         - `Purchase phone number` — *Activate SMS and voice calls* (`->`)
         - `Send SMS campaigns` — *Reach 5K+ contacts instantly* (`->`)
         - `Use Conversation AI` — *Automate 10K+ smart replies* (`->`)
         - Botao expansivel `More ways to use credits v` (Email verification, Content AI, Voice AI, Workflow premium actions, Domains).
       - Rodape do drawer: link centralizado **`Open full wallet`** (navega para `/settings/company-billing/billing`).
  2. **Botao Circular Verde — `Voice Calling` (Web Dialer):**
     - Circulo `32px x 32px` verde `#16a34a` com icone de telefone branco (visivel nas telas operacionais com telefonia habilitada).
     - **Ao clicar — Abre Discador Flutuante (`Web Dialer`):** seletor de numero `From` (Caller ID da sub-conta), busca de contato ou digitacao livre de numero com DDI, teclado DTMF (`0-9`, `*`, `#`), abas `Keypad`, `Recent Calls`, `Contacts`, controles de chamada ativa (`Mute`, `Hold`, `Transfer`, `Record`, `Keypad`, `End Call`) e toggle de disponibilidade para chamadas recebidas (`Available / Busy`).
  3. **Botao Circular Roxo Escuro — `Ask AI Assistant`:**
     - Circulo `32px x 32px` (`#3b0764` / `#4c1d95`) com icone de estrelas e badge circular vermelho de notificacao no canto superior direito.
     - Abre drawer lateral do Copiloto IA contextual em qualquer pagina do CRM.
  4. **Botao Circular Verde Escuro — `View Changelog` (Megafone):**
     - Circulo `32px x 32px` (`#15803d`) com icone de megafone e indicador vermelho de novidades nao lidas.
     - **Ao clicar — Abre Popover `Latest Updates` (`largura ~360px`):**
       - Lista rolavel de lancamentos da plataforma com badges coloridos (`NEW` em verde, `IMPROVED` em azul), titulo em negrito e resumo clicavel para ler nota completa.
       - Rodape do popover: texto `Powered by Changelog - RSS` a esquerda e link `See all changes` a direita.
  5. **Botao Circular Laranja — `Notifications` (Sino):**
     - Circulo `32px x 32px` (`#ea580c`) com icone de sino.
     - **Ao clicar — Abre Drawer Lateral Direito `Notifications` (`largura ~400px`):**
       - Cabecalho `Notifications` + botao `X`.
       - Sub-abas horizontais: **`System`** e **`Alert`**.
       - Barra de acoes: link sublinhado **`Mark all as read`** a esquerda e menu de tres pontos verticais (`...` -> preferencias de notificacao) a direita.
       - Lista de itens de notificacao com ponto azul de nao lido, icone circular colorido por categoria, tipo (`System Notification`), tempo relativo (`8 minutes ago`), titulo em negrito (ex.: `New review sites found.`), descricao acionavel e identificacao da sub-conta (`Sub-account Diegao`).
  6. **Avatar Circular de Perfil (`Profile Menu`, ex.: `DA`):**
     - Circulo `32px x 32px` com iniciais do usuario logado.
     - **Ao clicar — Abre Dropdown `Profile Menu` (`largura ~320px`):**
       - Cabecalho do usuario: Avatar circular maior (`DA`), **Nome Completo** (`Diego Araujo Dos Santos`), **E-mail** (`diaraujo20@gmail.com`) e **Botao Icone de QR Code** a direita (gera QR Code temporario criptografado para login instantaneo no PWA/Mobile App).
       - Seletor rapido de idioma da interface (`pt-BR`, `es`, `en`).
       - Item **`Login As`** com seta `>` (permite ao Admin/Owner impersonar qualquer usuario da equipe para auditoria/suporte de permissao, registrando evento em `audit_logs` com botao de retorno `Switch back`).
       - Item **`Signout`** (revoga a sessao atual com seguranca).

---

## 3. Fluxo Completo de Onboarding Inicial e Provisionamento (`Ask AI` + `63 Assets`)

Toda conta ou sub-conta recem-criada inicia automaticamente em `/v2/location/:locationId/ask-ai` executando este fluxo completo:

### 3.1. Layout do Modulo `Ask AI` no Onboarding
- **Mini-barra Lateral Interna Esquerda (`48px`):**
  - Botao superior `Open sidebar` (expande gaveta com historico de conversas anteriores do Ask AI).
  - Botao `+` (`New chat`).
  - Avatar inferior com iniciais do usuario (`DS`).
- **Area Central de Conversa Guiada:**
  - Mensagem inicial automatica com leitura do dominio informado no cadastro:
    - *"Hey <FirstName>, welcome! I'm your onboarding assistant. I've already looked at <domain>. A few quick questions and I'll set up your account around the way you do business."*
- **As 4 Perguntas Conversacionais (com Edicao Retroativa `Change`):**
  1. **Pergunta 1 — Modelo de Uso:** *How do you plan to use the platform?*
     - Opcoes em chips/cards: `Run my own business`, `Marketing agency`, `SaaS business`, `Freelancer / Consultant`.
     - Apos selecionar, exibe a resposta do usuario em balao a direita e um link **`Change`** ao lado da pergunta para permitir alterar a resposta.
  2. **Pergunta 2 — Nicho / Industria:** *Which industry are you focused on?*
     - Mensagem contextual: *"Now let's figure out which industry you're focused on. This helps me install the most relevant funnels, workflows and email templates — so your account is ready for your specific market from day one."*
     - Opcoes: `Real estate`, `Health & wellness`, `Home services`, `Financial services`, `Coaching & consulting`, `E-commerce`, `Legal`, `Automotive`, `Restaurant & hospitality`, `Other`.
  3. **Pergunta 3 — Porte / Volume de Clientes:** *How many clients do you currently manage, or expect to manage?*
     - Mensagem contextual: *"This helps me size your workspace and prioritise the right setup steps for where you are now."*
     - Opcoes: `Just starting out`, `1 - 10`, `11 - 50`, `50+`.
  4. **Pergunta 4 — Ferramentas Atuais (para Migracao Direcionada):** *Last one. Which tools do you use today? This helps me bring your contacts over, so you don't start from scratch.*
     - Grade de chips com logotipos: `Calendly`, `WordPress`, `ClickFunnels`, `Mailchimp`, `ActiveCampaign`, `Wix`, `HubSpot`, `Squarespace`.
     - Combobox pesquisavel `Search tools` (Pipedrive, Salesforce, RD Station, Zoho, Typeform, Keap, Kajabi, etc.) + botao `Skip`.

### 3.2. Provisionamento Animado do Snapshot (`Setting up your account`)
Ao concluir a 4a pergunta:
- Exibe card animado com cabecalho `Setting up your account`, badge contador **`63 assets added`** e barra de progresso roxa:
  1. `READING YOUR ANSWERS` — *Tailoring the platform for <Industry>*.
  2. `INSTALLING YOUR <INDUSTRY> TOOLKIT` — instalacao transacional no banco de dados dos templates do nicho escolhido.
  3. `FUNDING YOUR WALLET` — *$2 starter credit added* (cria lancamento inicial de `$2.00` na tabela `wallet_transactions`).
- Ao finalizar a barra, o card colapsa em um banner compacto:
  - **`63 templates added - $2 in wallet credits`** (*Next: 3 quick wins, about a minute each*) com botao **`See what we added`**.

### 3.3. Modal `ADDED TO YOUR ACCOUNT` (`63 done-for-you assets are ready!`)
Ao clicar em `See what we added`, abre modal com header gradiente roxo e **17 categorias em accordion expansivel** (exibindo os nomes reais de cada ativo instalado quando expandido):

| Ordem | Categoria do Ativo no Modal | Quantidade Instalada | Destino Real no Banco de Dados |
| :--- | :--- | :--- | :--- |
| 1 | `Email templates` | 3 | `Marketing > Emails > Templates` |
| 2 | `Text & email templates` | 2 | `Conversations / Marketing > Snippets` |
| 3 | `Workflow automations` | 7 | `Automation > Workflows` |
| 4 | `Funnels & websites` | 3 | `Sites > Funnels` e `Sites > Websites` |
| 5 | `Forms` | 1 | `Sites > Forms` |
| 6 | `Conversation AI` | 1 | `AI Agents > Conversation AI` |
| 7 | `Pipelines` | 2 | `Opportunities > Pipelines` |
| 8 | `Calendar groups` | 1 | `Calendars > Calendar Settings > Groups` |
| 9 | `Calendars` | 2 | `Calendars` |
| 10 | `Voice AI agents` | 1 | `AI Agents > Voice AI` |
| 11 | `Custom fields` | 30 | `Settings > Custom Fields` |
| 12 | `Custom values` | 3 | `Settings > Custom Values` |
| 13 | `Tags` | 3 | `Settings > Tags` |
| 14 | `Review settings` | 1 | `Reputation > Settings` |
| 15 | `Contact Detail Views` | 1 | Layout customizado da ficha 360 do contato |
| 16 | `Dashboards` | 1 | `Dashboard` principal populado com dados de exemplo marcados como `(Example)` |
| 17 | `Knowledge Bases` | 1 | `AI Agents > Knowledge Base` |

- Rodape do modal: texto `$2 starter credit applied` a esquerda e botao primario roxo **`Let's build`** a direita.

### 3.4. Os 3 Quick Wins Interativos e Desbloqueio Real de `+$15` na Carteira
1. **Win 1 of 3 — Your first contact:**
   - Card `How do you want to get your contacts in?` com botao de video `Watch how it works (2 min)`:
     - Opcao A (dinamica conforme ferramenta da Pergunta 4): ex. `Import from HubSpot` (*5 min - Tags, owners and custom fields kept*).
     - Opcao B: `Add a contact manually` (*Enter a name and email or phone, and I'll create it for you*) com formulario inline ou via chat.
     - Badge de incentivo `+$15 wallet credits` (caso nenhuma acao tenha sido concluida ainda) e link `Skip for now`.
2. **Win 2 of 3 — Calendar:**
   - Card inline `What would you like to name your calendar?` com input pre-preenchido `Discovery Call` e botao `Submit`.
   - Ao submeter:
     - Cria calendario pessoal real de 30 minutos com slug publico de agendamento (`/widget/booking/:calendarId`).
     - Renderiza card verde `STEP 2 OF 3 - COMPLETE` (`Discovery Call - Personal calendar - 30-min appointments`).
     - Se for a primeira acao concluida, dispara card de recompensa **`You unlocked $15 in credits!`** (*Added to your wallet - use it anytime to purchase a domain, send texts or emails, or access our latest AI features*), somando `+$15.00` imediatamente ao saldo do header (`$2.00` -> `$17.00`).
     - Exibe card com link copiavel da agenda e botao `View calendar link`.
3. **Win 3 of 3 — Pipeline:**
   - Card inline `What would you like to name your pipeline?` com sugestao `Sales` + `Submit` (ou `Skip` / digitacao no chat `Ask anything...`).
4. **Card Resumo Consolidado (`X OF 3 DONE`) + Coluna Direita de Recompensas:**
   - Lista o status atual dos 3 pilares (`Contact` -> `Add a contact`; `Pipeline` -> `Build my pipeline`; `Calendar` -> `View calendar link`).
   - Card `RECOMMENDED NEXT`: `Join onboarding call (+$25 wallet credits - 30 min - Expert online now - Exclusive offers)` com botoes `Not now` e `Join onboarding call`.
   - Coluna Direita fixa no `Ask AI`: card `Onboarding call ($25)` + card `Wallet credits ($17)` com checklist `WALLET CREDITS (2/4 - 2 left)`.

---

## 4. Modulo `Dashboard` e Editor Visual Drag-and-Drop de Widgets

### 4.1. Barra Superior e Comportamentos do `Dashboard` (`/dashboard`)
- **Controles a Esquerda:**
  - Dropdown **`Dashboard v`** (lista todos os dashboards criados ou instalados por snapshots, com busca).
  - Botao **`+ New`** (modal para criar novo dashboard com nome e permissoes de visualizacao/edicao por nivel de usuario) — *visivel para admins/usuarios autorizados*.
  - Link/Botao abaixo: **`Quick filters`** (filtra todos os widgets simultaneamente por Pipeline, Assigned User, Tag ou Lead Source).
- **Controles a Direita:**
  1. `Refresh dashboard` (icone atualizar).
  2. `Add sticky note` (adiciona bloco de nota adesiva colorida livre sobre o grid do dashboard).
  3. Seletor de intervalo de datas com icone de calendario (padrao `Last 30 days`, com presets: Today, Yesterday, This Week, Last 7 days, Last 30 days, This Month, Last Month, This Year, Custom Range e comparacao com periodo anterior).
  4. Botao **`Dashboard summary`** (gera resumo executivo por IA analisando os KPIs visiveis no periodo selecionado).
  5. Botao **`Edit dashboard`** (entra na tela completa de edicao e galeria de widgets).
  6. Botao `Send as report` (icone aviao de papel — envia PDF/link ou agenda envio recorrente por e-mail).
  7. Botao `More actions` (`...` — Clone dashboard, Manage permissions, Set as default, Set timezone, Delete dashboard).
- **Card Flutuante de Trial / Boas-Vindas (Canto Inferior Direito, Colapsavel):**
  - Cabecalho gradiente roxo/azul com foto do especialista, texto `Welcome, <FirstName>` e seta `v` para minimizar.
  - Badge `Visible To Agency Owners And Admins`.
  - Titulo: `Maximize Your Trial - Join Your Free Onboarding Call Now & Get $25 instantly!`.
  - Carrossel automatico de depoimentos de clientes + avatares empilhados (`100,000+ customers have found it game-changing!`) + botao azul `Join Zoom onboarding call & get $25` + contador `13 days left, secure your spot!`.

### 4.2. Os 14 Widgets Padrao Auditados no Dashboard Inicial
*(Nota: Em contas novas, o snapshot inicial inclui oportunidades e tarefas marcadas com prefixo `(Example)` e um banner/acao para limpar dados de exemplo a qualquer momento).*
1. **`Opportunity status`** — Grafico Donut + seletor `All pipelines`, contagem total no centro e legenda lateral (`Open`, `Abandoned`, `Won`).
2. **`Opportunity value`** — Grafico de barras horizontais (`Won`, `Abandoned`, `Open`) em escala monetaria + rodape `Total revenue` (`$10.92K`).
3. **`Conversion rate`** — Grafico Gauge circular percentual (`25%`) + rodape `Won revenue` (`$3.93K`).
4. **`Funnel`** — Grafico de funil horizontal por estagio do pipeline selecionado (`New Lead` -> `Contacted` -> `Qualified` -> `Proposal Sent` -> `Negotiation` -> `Closed` -> `Won`) com duas colunas percentuais a direita: `Cumulative` e `Next step conversion`.
5. **`Stages distribution`** — Grafico Donut por etapa do pipeline detalhando valor, percentual e contagem de negocios em cada etapa.
6. **`Tasks`** — Lista interativa com filtros `Pending / Completed`, ordenacao `Due date (ASC)` e seletor `All users`, permitindo marcar checkbox de conclusao direto no widget (exibe badges `Overdue`, `Due today`, `Due in X days`, contato vinculado e responsavel).
7. **`Manual actions`** — Filtros `Workflow selection (All)` e `User selection (All users)`, contadores `Phone`, `SMS`, `Total pending` e link `Go to manual actions`.
8. **`Lead source report`** — Tabela paginada por origem (`Source`, `Total leads`, `Open`, `Won`, `Lost`, `Abandoned`, `Win%`).
9. **`Google Analytics count`** — Contagem de sessoes/pageviews dos ultimos 12 meses (ou estado `Connection expired. Reconnect to continue.`).
10. **`Google Analytics chart`** — Evolucao temporal dos ultimos 12 meses.
11. **`Google Business Profile`** — Seletor de localizacao + 7 metricas (`Total views`, `Search desktop & mobile`, `Maps desktop & mobile`, `Conversations`, `Bookings`, `Website visits`, `Calls`).
12. **`Meta Ads report`** — Cliques, impressoes, CPC, CTR, conversoes e gasto.
13. **`Google Ads report`** — Cliques, impressoes, custo e conversoes.
14. **`Email health report`** & **`Sales efficiency`** — Saude de entregabilidade de e-mails (minimo 500 envios/30d) e velocidade de vendas (`Average sales duration`, `Total sale value`, `Sales velocity`).

### 4.3. Modo `Edit dashboard` (`/dashboard/:dashboardId/edit`) — Auditado Pixel a Pixel
Ao clicar em `Edit dashboard`, a tela entra no editor dedicado:
- **Barra Superior do Editor:**
  - Botao seta `<-` para voltar, input editavel inline com o nome do dashboard (`Dashboard`) e badge verde de salvamento automatico **`Saved`**.
  - A direita: botoes `Undo`, `Redo`, `Add sticky note`, seletor de periodo (`Last 30 days`), `Dashboard summary` e botao de **Historico de Versoes** (icone relogio).
- **Painel Lateral Esquerdo do Editor (`largura ~330px`):**
  - **2 Abas Principais no Topo:**
    1. **`Widget`** (catalogo de componentes e metricas)
    2. **`Themes`** (personalizacao visual de cores do fundo, cartoes, paletas dos graficos e bordas do dashboard)
  - **3 Sub-abas dentro de `Widget`:**
    1. **`Built-in`** — widgets nativos pre-configurados.
    2. **`Custom metrics`** — criador de metricas calculadas personalizadas (formulas matematicas combinando dois ou mais indicadores, ex.: Receita / Leads).
    3. **`Elements`** — elementos estruturais de layout: **`Title`**, **`Text box`**, **`Embed`** (iframe/URL externa) e **`Image`**.
  - **Controles de Busca e Visualizacao em `Built-in`:**
    - Input `Search widgets`, alternador de exibicao **Grade (`Grid`)** vs **Lista (`List`)** e filtro por tipo de grafico (Numerico, Donut, Linha, Barra, Tabela, Funil).
  - **Secao `Recommended for your business`:**
    - `Contacts count` (*See your total Contacts*)
    - `Opened Opportunities` (*See how many are open*)
    - `Total funnel views` (*See total views across funnels*)
    - `Contacts by source` (*Compare Contacts by source*)
  - **Secao `Browse by category` (Todas as 15 Categorias e Contagens Exatas Auditadas — Total de 235 Widgets Nativos):**
    1. `General` (15 widgets)
    2. `Contacts` (17 widgets)
    3. `Appointments` (37 widgets)
    4. `Opportunities` (17 widgets)
    5. `Visitor data` (13 widgets)
    6. `Emails` (11 widgets)
    7. `SMS` (5 widgets)
    8. `Calls` (13 widgets)
    9. `Conversations` (16 widgets)
    10. `Payments` (17 widgets)
    11. `Meta Ads` (16 widgets)
    12. `Google Ads` (11 widgets)
    13. `Social Planner` (18 widgets)
    14. `Reputation` (16 widgets)
    15. `Google Analytics` (13 widgets)
  - Rodape do catalogo: *Can't find what you need? Explore custom metrics*.
  - Cada card no grid do dashboard possui alca de redimensionamento no canto inferior direito (`//`), icone de filtro individual e menu `...` (Editar configuracoes/tipo de grafico do widget, Duplicar widget, Remover widget).
