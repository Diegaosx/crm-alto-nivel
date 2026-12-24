# Especificacao 02 — Modulos Core CRM (Conversations, Calendars, Contacts 360 e Opportunities)

Todos os quatro modulos operacionais diarios da sub-conta (`/v2/location/:locationId/*`) foram auditados diretamente na conta de referencia GoHighLevel v2 (`diAa14bSgnmqrh5gxEml`). Este documento detalha cada sub-aba, coluna de tabela, filtro, acao em massa, widget publico e comportamento interativo que deve ser clonado com 100% de fidelidade sobre o **Kore-Base** (nos idiomas `pt-BR`, `es`, `en`).

---

## 1. Modulo `Conversations` (`/v2/location/:locationId/conversations/*`)

### 1.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 6 Itens Exatos)
1. `Conversations` (`/conversations/conversations`)
2. `Manual Actions` (`/conversations/manual_actions`)
3. `Snippets` (`/conversations/templates`)
4. `Trigger Links` (`/conversations/trigger-links`)
5. `Analytics` (`/conversations/analytics`)
6. `Settings` (`/conversations/settings` — icone de engrenagem no canto direito do sub-nav)

### 1.2. Aba `Conversations` — Inbox Omnichannel de 3 Colunas
- **Coluna Esquerda — Lista de Threads (`320px`):**
  - Seletor superior de caixa: **`Team inbox`** | **`My inbox`** | **`Unassigned`** | **`All`**.
  - 4 abas rapidas com contador: `Unread`, `All`, `Recent`, `Starred`.
  - Barra de ferramentas: campo `Search` (por nome, telefone, e-mail ou texto da mensagem), icone de **Filtros Avancados** (`Assigned to`, `Follower`, `Channel: SMS / Email / WhatsApp / Live Chat / IG DM / FB Messenger / GMB / Voice Call`, `Last Message Direction: Inbound / Outbound`, `SLA Status`, `Tags`), botao **Nova Mensagem (`Compose`)** e checkbox **`Select all`** habilitando acoes em massa (`Mark as Read/Unread`, `Star/Unstar`, `Delete`, `Assign to User`).
  - Estado vazio: ilustracao + texto `All Caught Up!`.
- **Coluna Central — Thread Unificada & Multi-Channel Composer (`flex: 1`):**
  - **Cabecalho da Thread:** Nome do contato (clicavel para Ficha 360), telefone/e-mail, seletor de `Owner` (`Assigned to`), seletor de `Followers`, botoes de acao rapida (`Call` via Web Dialer, `Star`, `Mark as Read/Unread`, `Archive`, `Delete`, toggle de abrir/fechar Coluna Direita).
  - **Timeline Cronologica Unificada:** Exibe todas as interacoes em ordem temporal com icones e cores por canal: `SMS`, `Email` (com assunto, status Delivered/Opened/Clicked e expansao HTML), `WhatsApp` (status enviado/entregue/lido + janela 24h), `Live Chat` (mensagens vindas do **Chat Widget do Turbo-Static**), `Instagram DM`, `Facebook Messenger`, `Google Business Messages`, `Voice Call` (duracao, player de gravacao de audio e transcricao IA), `Payments/Invoice Sent`, `Reviews` (quando `Reviews in Conversation` estiver ativo na agencia) e `Internal Comments` (bloco amarelo interno com mencoes `@usuario` visivel apenas para a equipe).
  - **Composer Inferior Multi-Canal:**
    - Abas de canal: `SMS` | `WhatsApp` | `Email` | `Live Chat` | `IG` | `FB` | `Internal Comment`.
    - Barra de ferramentas do composer: `Insert Snippet`, `Attach File` (upload R2 / escolher do `Media Storage`), `Request Payment` (gera link de cobranca de `Payments` direto na conversa!), `Insert Calendar Booking Link`, `Insert Trigger Link`, `Custom Values` (`{{contact.first_name}}`), `Content AI` (sugestao/reescrita de resposta com `llm-gateway.ts`), `Schedule Send` (agendar data/hora) e botao **`Send`** (`Ctrl+Enter`).
- **Coluna Direita — Painel Lateral Retratil do Contato (`340px`):**
  - Abas iconograficas verticais na borda direita: `Contact Details` (dados, tags, DND por canal, atribuicao, workflows ativos), `Appointments`, `Opportunities`, `Payments`, `Tasks`, `Notes`, `Documents`.

### 1.3. Aba `Manual Actions` (`/conversations/manual_actions`)
- **Descricao Auditada:** *Manual Actions are tasks that require you to manually place calls or send SMS messages to contacts.*
- **Controles:** Botao **`Let's Start`** (inicia fila sequencial Power Dialer / SMS um apos o outro com temporizador, registro de desfecho `Answered / No Answer / Voicemail / Busy` e avanco automatico para o proximo lead), filtros `Select Workflow`, `Select Assignee` e `Type` (`Call` / `SMS`).
- **Colunas da Tabela:** `Workflow`, `Assigned To`, `Type`, `Status`, `Date Added`, paginacao `Previous / Next`.

### 1.4. Aba `Snippets` (`/conversations/templates`)
- Gerenciador de blocos reutilizaveis de `Text Snippet` (SMS/WhatsApp/Chat) e `Email Snippet` (com assunto, corpo rich-text e anexos), organizados em pastas, com suporte a variaveis dinamicas `{{contact.*}}`, `{{user.*}}`, `{{location.*}}`, `{{custom_values.*}}` e `Trigger Links`.

### 1.5. Aba `Trigger Links` (`/conversations/trigger-links`)
- Abas internas: `Links` e `Analyze`.
- Cria URLs rastreaveis curtas (`Name`, `Link URL`). Quando qualquer contato clica em um Trigger Link dentro de um e-mail, SMS, WhatsApp ou chat, o CRM contabiliza o clique em `Analyze` e dispara automaticamente qualquer workflow com o gatilho `Trigger Link Clicked`.

### 1.6. Aba `Analytics` (`/conversations/analytics`) & `Settings` (`/conversations/settings`)
- **`Analytics`:** Volume de mensagens por canal (`Inbound` vs `Outbound`), `Average First Response Time`, `Average Resolution Time`, desempenho por atendente e aderencia de SLA.
- **`Settings`:** Configuracao de `SLA` (alerta de conversas sem resposta apos X minutos), comportamento padrao de `Reply Channel`, notificacoes sonoras/desktop e visibilidade de mensagens de sistema.

---

## 2. Modulo `Calendars` (`/v2/location/:locationId/calendars/*`)

### 2.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 3 Abas Exatas)
1. `Calendar view` (`/calendars/view`)
2. `Appointment list view` (`/calendars/appointments`)
3. `Calendar settings` (`/settings/calendars`)

### 2.2. Aba `Calendar view` (`/calendars/view`)
- **Barra de Controles:** Botao `Today`, setas `< >` de navegacao temporal, seletor de visualizacao (`Day`, `Week`, `Month`), seletor de fuso horario, botao **`+ New`** (`Book Appointment` | `Add Blocked Off Time`) e toggle do painel direito de filtros.
- **Painel de Filtros:** Filtrar eventos por `Users`, `Calendars`, `Groups`, `Services` e `Rentals` com codigo de cores individual por calendario.
- **Interacao Direta:** Clique em qualquer horario vago para criar compromisso/bloqueio; clique em qualquer evento para abrir o drawer de detalhes (`Status: Confirmed / Showed / No-show / Cancelled / Invalid`, link de videoconferencia, editar, reagendar, abrir contato).

### 2.3. Aba `Appointment list view` (`/calendars/appointments`)
- Abas de filtro rapido: `Upcoming`, `Cancelled`, `All`.
- Busca por nome/titulo, filtro por calendario/responsavel/data, colunas `Title`, `Contact`, `Status`, `Requested Time`, `Calendar`, `Appointment Owner`, `Actions` (Editar, Reagendar, Alterar Status, Excluir) e exportacao CSV.

### 2.4. Aba `Calendar settings` (`/settings/calendars`)
- **4 Abas Internas Auditadas no GoHighLevel v2:**
  1. **`Meetings`** (Calendarios de reuniao + `Groups` + botao `+ Create Calendar` oferecendo os 5 tipos oficiais):
     - `Personal Booking` (1:1 com um membro especifico — criado automaticamente pelo Quick Win `Discovery Call` no onboarding!)
     - `Round Robin` (distribuicao automatica de leads entre equipe por `Optimize for Availability` ou `Optimize for Equal Distribution` com prioridades Alta/Media/Baixa)
     - `Class Booking` (1 anfitriao para N participantes no mesmo horario, com limite de vagas por sessao)
     - `Collective Booking` (multiplos membros obrigatorios presentes na mesma reuniao — interseccao de agendas)
     - `Event Calendar` (agenda simples sem vinculacao obrigatoria de usuario)
  2. **`Services [New]`:** Menu de servicos com duracao, preco, categoria, profissional, sala/recurso e pagamento antecipado no agendamento (estilo salao/clinica/consultoria).
  3. **`Rentals [New]`:** Reservas de bens/espacos/equipamentos por periodo (`Check-in` / `Check-out`, quantidade disponivel, preco diario/por hora e deposito).
  4. **`Connections`:** Sincronizacao bidirecional (`Two-Way Sync`, `One-Way`, `Smart Sync`) com Google Calendar, Outlook / Office 365, iCloud Calendar, Zoom, Google Meet e Microsoft Teams (tokens OAuth cifrados via `crypto-shield.ts`).
- **Configuracao Completa de Cada Calendario:**
  - `Meeting Details` (Logo, Nome, Descricao, Grupo, Custom URL slug, Duracao, Cor do Evento, Link de reuniao).
  - `Availability` (Horario semanal padrao, intervalos `Slot Interval`, `Buffer Time` antes/depois, `Minimum Scheduling Notice`, `Date Range` futuro, maximo de agendamentos/dia e datas bloqueadas).
  - `Forms & Payment` (Formulario padrao ou customizado do **Turbo-Static**, Guest Emails, Consent checkbox, cobranca no agendamento integrada a `Payments`).
  - `Notifications & Additional Options` (E-mail/SMS/WhatsApp de confirmacao, lembretes, convite `.ics`, permitir cancelamento/reagendamento pelo link do cliente, Google/Meta Pixel ID).
  - `Customizations` (Estilo `Neo` ou `Classic`, cor primaria, botao, imagem de capa e codigo embed `<iframe>` / pagina publica `/widget/booking/:slug` em `apps/web`).

---

## 3. Modulo `Contacts` (`/v2/location/:locationId/contacts/*`)

### 3.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 6 Abas Exatas)
1. `Smart Lists` (`/contacts/smart_list/All`)
2. `Bulk Actions` (`/contacts/bulk/actions`)
3. `Restore` (`/contacts/restore`)
4. `Tasks` (`/tasks`)
5. `Companies` (`/businesses/list`)
6. `Manage Smart Lists` / `Custom Fields` (atalho `/settings/fields`)

### 3.2. Aba `Smart Lists` (`/contacts/smart_list/All`)
- **Abas de Listas Salvas no Topo:** `All` + abas dinamicas criadas pelo usuario (compartilhaveis entre toda a equipe ou privadas).
- **Barra de Acoes em Massa (14 Botoes Rapidos na Toolbar):**
  1. `+ Add Contact`
  2. `Pipeline Change` (adicionar selecionados em um pipeline/etapa)
  3. `Add to Automation` (inscrever em workflow — imediato, agendado ou em `Drip Mode`!)
  4. `Send SMS`
  5. `Send Email`
  6. `Add Tag`
  7. `Remove Tag`
  8. `Delete Contacts` (move para `Restore` por 60 dias com auditoria)
  9. `Send Review Request`
  10. `Export Contacts` (CSV)
  11. `Import Contacts` (abre wizard de mapeamento de colunas + deduplicacao por e-mail/telefone)
  12. `Merge Contacts` (selecionar ate 2-10 contatos duplicados e escolher campo a campo qual valor manter!)
  13. `Add to Company` / `Change Owner`
  14. `WhatsApp Broadcast`
- **Colunas Padrao e Customizaveis (`7/36 Columns` + todos os `30 Custom Fields` do Onboarding):**
  - `Name`, `Phone`, `Email`, `Created`, `Last Activity`, `Tags`, `Assigned To`, `Business Name`, `Source`, `City`, `State`, `Country`, `DND`, `Lead Score`, `Additional Emails`, `Additional Phones`, `Opportunities`, `Followers`, `Birthday`, `Timezone`, `Website` + selecao livre em `Columns`.
- **Painel `More Filters`:** Construtor de filtros com `AND / OR` em qualquer campo padrao, campo personalizado, tag, pipeline, workflow, atividade, origem ou empresa, com botoes `Apply` e `Save as Smart List`.

### 3.3. Ficha 360 do Contato (`/contacts/detail/:contactId` — Layout 3 Colunas)
- **Coluna Esquerda — Dados e Pastas (`340px`):**
  - Avatar editavel, Nome completo, botoes rapidos (`Call`, `SMS`, `Email`, `Book Appointment`), `Owner`, `Followers`, `Lead Score`, `Tags` (autocomplete), toggles de **`DND` (Do Not Disturb)** geral e granular por canal (`All Channels`, `Calls & Voicemails`, `Text Messages`, `Emails`, `WhatsApp`, `GMB`, `FB`, `IG`, `Inbound Calls & SMS`).
  - Accordions de pastas (`Contact` -> `General Info` -> `Additional Info` -> pastas de `Custom Fields` configuradas em `Settings > Custom Fields`), `Opportunities` vinculadas, `Active Automations / Campaigns` (com botao `+ Add` e `x Remove`), `Company` vinculada e `Hide Empty Fields` toggle.
- **Coluna Central — Conversas Omnichannel do Contato (`flex: 1`):**
  - Identica a coluna central de `Conversations`, filtrada exclusivamente para este contato.
- **Coluna Direita — Historico e Relacionamentos (`360px`):**
  - Abas de icone: `Activity` (todas as paginas visitadas no **Turbo-Static**, formularios/surveys/quizzes enviados, emails abertos, mudancas de etapa, logins no Client Portal), `Tasks` (criar/concluir tarefas), `Notes` (notas com rich-text), `Appointments` (agendamentos passados/futuros + botao `+ Add`), `Documents` (anexos e contratos assinados), `Payments` (faturas, assinaturas, pedidos e transacoes do contato), `Associations` (objetos customizados e empresas).

### 3.4. Abas `Bulk Actions`, `Restore`, `Tasks` e `Companies`
- **`Bulk Actions` (`/contacts/bulk/actions`):** Historico auditavel de operacoes em lote com colunas `Action Label`, `Operation`, `Status` (`Queued`, `In Progress`, `Complete`, `Paused`, `Cancelled`), `User`, `Created`, `Completed`, `Statistics` (Sucesso / Erro / Ignorado com download do CSV de erros) e botao `Undo / Cancel`.
- **`Restore` (`/contacts/restore`):** Lixeira recuperavel de contatos excluidos com selecao individual/lote e botao **`Restore`** (restaura contato, tags, historico de conversas e notas).
- **`Tasks` (`/tasks`):** Visao global de tarefas da sub-conta filtraveis por `Status` (`Pending`, `Completed`, `Overdue`, `Due Today`), `Assigned To`, `Contact`, ordenacao por vencimento e criacao rapida `+ Add Task`.
- **`Companies` (`/businesses/list` — Auditado com 14 Colunas Exatas):**
  - Cabecalho: `Companies`, contador (`6 Companies`), `Import`, `+ Add Company`, seletor de lista `All`, `List`, `Filters`, `Sort`, `Manage fields`.
  - **14 Colunas Exatas Auditadas:** `Company Name`, `Phone`, `Email`, `Website`, `Address`, `State`, `City`, `Description`, `Postal Code`, `Country`, `Domain name`, `Created At`, `Updated At`, `Created By` + visao detalhada da empresa listando todos os contatos e oportunidades associadas.

---

## 4. Modulo `Opportunities` (`/v2/location/:locationId/opportunities/*`)

### 4.1. Barra Horizontal de Sub-Navegacao (`Top Sub-Nav` — 4 Abas Exatas Auditadas)
1. `Opportunities` (`/opportunities/list`)
2. `Forecast` (`/opportunities/forecast`)
3. `Pipelines` (`/opportunities/pipeline`)
4. `Bulk Actions` (`/opportunities/bulk-actions`)

### 4.2. Aba `Opportunities` (`/opportunities/list`)
- **Barra de Controles Auditada:**
  - Seletor de Pipeline (ex.: `Marketing Pipeline`, `Reactivation/ Win Back Pipeline`, `Sales`) + contador (`2 opportunities`).
  - Botoes a direita: `Import`, **`+ Add opportunity`**, `Export`.
  - Linha de visualizacao/filtros: filtro de status (`Open opportunities`, `Won`, `Lost`, `Abandoned`, `All`), alternador **`Kanban Board`** <-> **`List`** (tabela), `Advanced filters`, `Sort` (por data, valor, ultima atualizacao), **`Manage fields`** (personaliza quais campos aparecem no card Kanban: valor, empresa, origem, tags, responsavel, data de criacao, acoes rapidas).
- **Kanban Board Drag-and-Drop:**
  - Cada coluna exibe: Nome da etapa (ex.: `New Lead`, `Contacted`, `Qualified`, `Proposal Sent`, `Negotiation`, `Closed`), contador de oportunidades e soma monetaria formatada (`$4,549.00`).
  - Cada card exibe: Titulo da oportunidade (ex.: `(Example) Deal with Taylor Reynolds`), `Business name`, `Source`, `Value`, badge de tarefas/notas, avatar do responsavel e icones de acao rapida (`Call`, `Message`, `Appointment`, `Tasks`, `Notes`).
  - Arrastar um card entre colunas atualiza o estagio via API, recalcula totais instantaneamente e dispara workflows com gatilho `Pipeline Stage Changed`.
  - Arrastar para a barra inferior fixa (`Drop zones`: `Lost`, `Abandoned`, `Won`, `Delete`) altera o status rapidamente!
  - Modal de Edicao da Oportunidade com abas: `Opportunity Details`, `Appointments`, `Tasks`, `Notes`, `Payments`, `Associations`.

### 4.3. Aba `Forecast` (`/opportunities/forecast`)
- Previsao de receita filtrada por Pipeline, Periodo (mes/trimestre/ano) e Vendedor (`Owner`): calcula **Receita Ponderada (`Weighted Value = Opportunity Value * Stage Win Probability %`)**, meta mensal (`Quota`), funil previsto vs realizado (`Won`) e tabela detalhada por etapa e vendedor.

### 4.4. Aba `Pipelines` (`/opportunities/pipeline`)
- **Colunas Auditadas:** `#`, `Pipeline name`, `Total stages`, `Updated on`, `Actions` (Editar, Clonar, Excluir) + botao **`+ Create pipeline`**.
- **Editor de Pipeline:** Nome do pipeline, lista reordenavel (drag-and-drop) de etapas com `Stage Name`, `Win Probability (%)` (para o `Forecast`), toggles individuais `Visible in Funnel Chart` e `Visible in Pie Chart` (alimentam os widgets do `Dashboard`).

### 4.5. Aba `Bulk Actions` (`/opportunities/bulk-actions`)
- **Colunas Auditadas:** `Filters` (`All statuses`, `All actions`), `Action label`, `Operation`, `Status`, `User`, `Created`, `Completed`, `Statistics`, `Actions`, paginacao `Previous / Next`.
