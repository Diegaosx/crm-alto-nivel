import { Locale } from './types';

// ============================================================================
// AUTOMATION & WORKFLOWS CONTRACTS (S08 — 3 TOP TABS + 4 BUILDER TABS)
// ============================================================================

export type AutomationTopTab = 'workflows' | 'overview' | 'settings';
export const AUTOMATION_TABS: AutomationTopTab[] = ['workflows', 'overview', 'settings'];

export type WorkflowListTab = 'all' | 'draft' | 'published' | 'needs_review';
export const WORKFLOW_LIST_TABS: WorkflowListTab[] = ['all', 'draft', 'published', 'needs_review'];

export type WorkflowBuilderTab = 'builder' | 'settings' | 'enrollment_history' | 'execution_logs';
export const WORKFLOW_BUILDER_TABS: WorkflowBuilderTab[] = [
  'builder',
  'settings',
  'enrollment_history',
  'execution_logs',
];

export type WorkflowStatus = 'draft' | 'published';

export type WorkflowTriggerCategory =
  | 'contact'
  | 'events'
  | 'opportunities'
  | 'communications'
  | 'sites_turbo_static'
  | 'payments'
  | 'memberships_reputation'
  | 'external';

export type WorkflowActionCategory =
  | 'crm'
  | 'communications'
  | 'opportunities_payments'
  | 'memberships'
  | 'flow_control'
  | 'ai'
  | 'integrations';

export interface CatalogItemDef {
  type: string;
  label: string;
  category: string;
  description: string;
}

export const TRIGGER_CATALOG: CatalogItemDef[] = [
  // Contact
  { type: 'contact_created', label: 'Contact Created', category: 'contact', description: 'Runs when a new contact is added.' },
  { type: 'contact_changed', label: 'Contact Changed', category: 'contact', description: 'Runs when a contact field changes.' },
  { type: 'contact_tag', label: 'Contact Tag', category: 'contact', description: 'Runs when a tag is added or removed.' },
  { type: 'contact_dnd', label: 'Contact DND', category: 'contact', description: 'Runs when DND status changes.' },
  { type: 'note_added', label: 'Note Added / Changed', category: 'contact', description: 'Runs on contact note activity.' },
  { type: 'task_event', label: 'Task Added / Completed', category: 'contact', description: 'Runs on task creation, reminder or completion.' },
  { type: 'birthday_reminder', label: 'Birthday Reminder', category: 'contact', description: 'Runs on contact birthday.' },
  { type: 'custom_date_reminder', label: 'Custom Date Reminder', category: 'contact', description: 'Runs on a custom date field.' },
  { type: 'lead_score_changed', label: 'Lead Score Changed', category: 'contact', description: 'Runs when engagement score crosses a threshold.' },
  // Events / Calendars
  { type: 'appointment_booked', label: 'Customer Booked Appointment', category: 'events', description: 'Runs when a calendar slot is booked.' },
  { type: 'appointment_status', label: 'Appointment Status', category: 'events', description: 'Confirmed, Cancelled, Showed, No-show or Rescheduled.' },
  // Opportunities
  { type: 'opportunity_created', label: 'Opportunity Created', category: 'opportunities', description: 'Runs when a deal is created.' },
  { type: 'opportunity_status', label: 'Opportunity Status Changed', category: 'opportunities', description: 'Open, Won, Lost or Abandoned.' },
  { type: 'pipeline_stage_changed', label: 'Pipeline Stage Changed', category: 'opportunities', description: 'Runs when a deal moves stages.' },
  { type: 'stale_opportunity', label: 'Stale Opportunities', category: 'opportunities', description: 'Runs after X days inactive in a stage.' },
  // Communications
  { type: 'customer_replied', label: 'Customer Replied', category: 'communications', description: 'SMS, Email, WhatsApp, Live Chat, IG DM or FB Messenger.' },
  { type: 'call_status', label: 'Call Status', category: 'communications', description: 'Incoming, Missed, Voicemail or Completed.' },
  { type: 'email_event', label: 'Email Events', category: 'communications', description: 'Opened, Clicked, Bounced or Unsubscribed.' },
  { type: 'trigger_link_clicked', label: 'Trigger Link Clicked', category: 'communications', description: 'Runs when a tracked trigger link is clicked.' },
  { type: 'number_validation', label: 'Number Validation', category: 'communications', description: 'Runs after phone carrier validation.' },
  // Sites & Turbo-Static Events
  { type: 'ts_form_submitted', label: 'Form Submitted (Turbo-Static)', category: 'sites_turbo_static', description: 'Triggered via signed Turbo-Static webhook.' },
  { type: 'ts_survey_submitted', label: 'Survey Submitted (Turbo-Static)', category: 'sites_turbo_static', description: 'Multi-slide survey submission.' },
  { type: 'ts_quiz_submitted', label: 'Quiz Submitted (Turbo-Static)', category: 'sites_turbo_static', description: 'Quiz submission with score/tier filter.' },
  { type: 'ts_page_view', label: 'Page View / Funnel Step Visited', category: 'sites_turbo_static', description: 'Visitor viewed a Turbo-Static funnel step.' },
  { type: 'ts_chat_started', label: 'Chat Widget Message Started', category: 'sites_turbo_static', description: 'New visitor message in Turbo-Static Web Chat.' },
  { type: 'ts_qr_scanned', label: 'QR Code Scanned (Turbo-Static)', category: 'sites_turbo_static', description: 'Dynamic QR code scan event.' },
  // Payments & E-Commerce
  { type: 'invoice_event', label: 'Invoice (Sent / Paid / Overdue)', category: 'payments', description: 'Invoice lifecycle event.' },
  { type: 'document_event', label: 'Document & Contract Event', category: 'payments', description: 'Sent, Viewed, Signed or Completed.' },
  { type: 'order_form_submitted', label: 'Order Form Submission', category: 'payments', description: 'Turbo-Static 1-step/2-step order form.' },
  { type: 'store_order_submitted', label: 'Store Order Submitted', category: 'payments', description: 'Completed checkout order.' },
  { type: 'abandoned_checkout', label: 'Abandoned Checkout', category: 'payments', description: 'Checkout step 1 captured without payment.' },
  { type: 'subscription_event', label: 'Subscription Event', category: 'payments', description: 'Created, Cancelled or Payment Failed.' },
  { type: 'payment_received', label: 'Payment Received', category: 'payments', description: 'Successful transaction recorded.' },
  { type: 'refund_issued', label: 'Refund Issued', category: 'payments', description: 'Refund processed on order or transaction.' },
  // Memberships & Reputation
  { type: 'course_access_granted', label: 'Course Access Granted', category: 'memberships_reputation', description: 'Contact gained membership offer.' },
  { type: 'lesson_completed', label: 'Category / Lesson Completed', category: 'memberships_reputation', description: 'Course progress milestone.' },
  { type: 'certificate_issued', label: 'Certificate Issued', category: 'memberships_reputation', description: 'Course completion certificate.' },
  { type: 'community_member_added', label: 'Community Group Member Added', category: 'memberships_reputation', description: 'Joined a community group.' },
  { type: 'new_review_received', label: 'New Review Received', category: 'memberships_reputation', description: 'New Google/Facebook/Video review.' },
  // External / Developer
  { type: 'inbound_webhook', label: 'Inbound Webhook', category: 'external', description: 'Unique URL with optional HMAC-SHA256 verification.' },
];

export const ACTION_CATALOG: CatalogItemDef[] = [
  // CRM & Contact Management
  { type: 'upsert_contact', label: 'Create / Update Contact', category: 'crm', description: 'Create or update fields on the contact.' },
  { type: 'find_contact', label: 'Find Contact', category: 'crm', description: 'Lookup existing contact by email or phone.' },
  { type: 'add_tag', label: 'Add Contact Tag', category: 'crm', description: 'Attach one or more tags.' },
  { type: 'remove_tag', label: 'Remove Contact Tag', category: 'crm', description: 'Remove one or more tags.' },
  { type: 'assign_user', label: 'Assign to User (Fixed / Round Robin)', category: 'crm', description: 'Assign owner directly or weighted round robin.' },
  { type: 'remove_user', label: 'Remove Assigned User', category: 'crm', description: 'Clear assigned owner.' },
  { type: 'toggle_dnd', label: 'Enable / Disable DND', category: 'crm', description: 'Update Do Not Disturb preferences.' },
  { type: 'add_note', label: 'Add to Notes', category: 'crm', description: 'Append internal note to contact timeline.' },
  { type: 'create_task', label: 'Create Task', category: 'crm', description: 'Create follow-up task assigned to a user.' },
  { type: 'modify_score', label: 'Modify Engagement Score', category: 'crm', description: 'Add or subtract contact lead score.' },
  { type: 'delete_contact', label: 'Delete Contact', category: 'crm', description: 'Soft-delete contact record.' },
  { type: 'upsert_custom_object', label: 'Add / Update Custom Object', category: 'crm', description: 'Modify linked custom object record.' },
  // External Communications
  { type: 'send_email', label: 'Send Email', category: 'communications', description: 'Send HTML or template email.' },
  { type: 'send_sms', label: 'Send SMS', category: 'communications', description: 'Send SMS message.' },
  { type: 'send_whatsapp', label: 'Send WhatsApp', category: 'communications', description: 'Free-form 24h window or HSM template.' },
  { type: 'bridge_call', label: 'Call (Bridge)', category: 'communications', description: 'Connect sales rep to contact phone.' },
  { type: 'voicemail_drop', label: 'Voicemail Drop', category: 'communications', description: 'Drop pre-recorded voicemail.' },
  { type: 'send_messenger', label: 'Facebook Messenger', category: 'communications', description: 'Send FB Messenger reply.' },
  { type: 'send_ig_dm', label: 'Instagram DM', category: 'communications', description: 'Send Instagram direct message.' },
  { type: 'send_live_chat', label: 'Live Chat Message', category: 'communications', description: 'Send reply to Turbo-Static chat widget.' },
  { type: 'manual_call_sms', label: 'Manual Call / Manual SMS', category: 'communications', description: 'Enqueue inside Conversations > Manual Actions.' },
  { type: 'internal_notification', label: 'Send Internal Notification', category: 'communications', description: 'Alert team via Email, In-App or SMS.' },
  { type: 'send_review_request', label: 'Send Review Request', category: 'communications', description: 'Request Google/Facebook review.' },
  // Opportunities & Payments
  { type: 'upsert_opportunity', label: 'Create / Update Opportunity', category: 'opportunities_payments', description: 'Move deal stage or update value.' },
  { type: 'remove_opportunity', label: 'Remove Opportunity', category: 'opportunities_payments', description: 'Delete opportunity from pipeline.' },
  { type: 'send_invoice', label: 'Send Invoice', category: 'opportunities_payments', description: 'Send invoice via Payments module.' },
  { type: 'send_recurring_invoice', label: 'Send Recurring Invoice', category: 'opportunities_payments', description: 'Start recurring invoice schedule.' },
  { type: 'send_document', label: 'Send Document / Contract', category: 'opportunities_payments', description: 'Send e-sign contract (SHA-256).' },
  { type: 'charge_one_time', label: 'Charge One-Time Payment', category: 'opportunities_payments', description: 'Charge saved payment method.' },
  // Memberships
  { type: 'grant_course', label: 'Grant Course Offer', category: 'memberships', description: 'Unlock course offer.' },
  { type: 'revoke_course', label: 'Revoke Course Offer', category: 'memberships', description: 'Revoke course access.' },
  { type: 'grant_community', label: 'Grant Community Group Access', category: 'memberships', description: 'Add to community group.' },
  { type: 'issue_certificate', label: 'Issue Certificate', category: 'memberships', description: 'Issue completion certificate.' },
  // Flow Control & Logic
  { type: 'if_else', label: 'If / Else', category: 'flow_control', description: 'Multi-branch AND/OR conditions + None path.' },
  { type: 'wait', label: 'Wait', category: 'flow_control', description: 'Time delay, appointment offset, reply or event timeout.' },
  { type: 'goal', label: 'Goal Event', category: 'flow_control', description: 'Jump contact directly here when goal is met.' },
  { type: 'split', label: 'Split (A/B Test)', category: 'flow_control', description: 'Percentage distribution up to 5 paths.' },
  { type: 'go_to', label: 'Go To', category: 'flow_control', description: 'Jump to another node with loop protection.' },
  { type: 'add_to_workflow', label: 'Add to Workflow', category: 'flow_control', description: 'Enroll contact into another workflow.' },
  { type: 'remove_from_workflow', label: 'Remove from Workflow', category: 'flow_control', description: 'Remove contact from current or target workflow.' },
  { type: 'drip', label: 'Drip', category: 'flow_control', description: 'Release contacts in throttled batches.' },
  { type: 'math_op', label: 'Math Operation', category: 'flow_control', description: 'Add/subtract/multiply numeric fields.' },
  { type: 'formatter', label: 'Date / Text / Number Formatter', category: 'flow_control', description: 'Format values before next action.' },
  // AI Actions
  { type: 'ai_prompt', label: 'GPT / Prompt AI Action', category: 'ai', description: 'Generate reply, sentiment or JSON via LLM gateway.' },
  { type: 'conversation_ai_step', label: 'Conversation AI Bot Step', category: 'ai', description: 'Hand off thread to AI bot.' },
  { type: 'booking_ai_bot', label: 'Appointment Booking AI Bot', category: 'ai', description: 'Guide contact to book a slot.' },
  // Integrations
  { type: 'custom_webhook', label: 'Custom Webhook', category: 'integrations', description: 'HTTP request with interpolated JSON payload.' },
  { type: 'google_sheets', label: 'Google Sheets', category: 'integrations', description: 'Lookup, create or update spreadsheet row.' },
  { type: 'slack_message', label: 'Slack', category: 'integrations', description: 'Post formatted message to Slack channel.' },
  { type: 'meta_capi', label: 'Meta Conversion API (CAPI)', category: 'integrations', description: 'Send server-side conversion event to Meta.' },
  { type: 'google_ads_offline', label: 'Google Ads Offline Conversion', category: 'integrations', description: 'Upload offline conversion event.' },
];

export interface WorkflowTriggerFilter {
  field: string;
  operator: 'equals' | 'contains' | 'not_equals' | 'gt' | 'lt';
  value: string;
}

export interface CrmWorkflowTrigger {
  id: string;
  type: string;
  label: string;
  category: string;
  filters: WorkflowTriggerFilter[];
  enabled: boolean;
}

export interface WorkflowBranch {
  id: string;
  label: string;
  condition?: string;
  weightPct?: number;
  conversions?: number;
}

export interface CrmWorkflowNode {
  id: string;
  type: string;
  label: string;
  category: string;
  enabled: boolean;
  config: Record<string, unknown>;
  branches?: WorkflowBranch[];
  goToNodeId?: string | null;
}

export interface CrmWorkflowSettings {
  allowReentry: boolean;
  stopOnResponse: boolean;
  timezone: 'account' | 'contact';
  timeWindowEnabled: boolean;
  timeWindowDays: string[];
  timeWindowStart: string;
  timeWindowEnd: string;
  fromName: string;
  fromEmail: string;
  markConversationRead: boolean;
}

export interface CrmWorkflowVersion {
  id: string;
  label: string;
  savedAt: string;
  nodeCount: number;
  triggerCount: number;
}

export interface CrmWorkflow {
  id: string;
  locationId: string;
  name: string;
  description: string;
  folderId: string | null;
  status: WorkflowStatus;
  hasErrors: boolean;
  isDefaultSeed: boolean;
  triggers: CrmWorkflowTrigger[];
  nodes: CrmWorkflowNode[];
  settings: CrmWorkflowSettings;
  inboundWebhookToken: string;
  hasInboundHmacSecret: boolean;
  maskedInboundHmacSecret: string | null;
  enrolledCount: number;
  completedCount: number;
  errorCount: number;
  versions: CrmWorkflowVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmWorkflowFolder {
  id: string;
  locationId: string;
  name: string;
  workflowCount: number;
  createdAt: string;
}

export type EnrollmentStatus =
  | 'active'
  | 'finished'
  | 'stopped_on_response'
  | 'removed'
  | 'error';

export interface CrmWorkflowEnrollment {
  id: string;
  locationId: string;
  workflowId: string;
  contactId: string;
  contactName: string;
  contactEmail: string;
  currentNodeId: string | null;
  currentNodeLabel: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  nextExecutionAt: string | null;
}

export interface CrmWorkflowExecutionLog {
  id: string;
  locationId: string;
  workflowId: string;
  enrollmentId: string;
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  contactName: string;
  status: 'executed' | 'skipped' | 'failed';
  inputSummary: string;
  outputSummary: string;
  errorMessage: string | null;
  executedAt: string;
}

export interface CrmAutomationOverview {
  range: '7d' | '30d';
  totalPublished: number;
  totalDraft: number;
  contactsEnrolled: number;
  actionsExecuted: number;
  workflowErrors: number;
  timeSavedMinutes: number;
  dailyVolume: Array<{ date: string; executions: number; errors: number }>;
  workflowsWithErrors: Array<{
    workflowId: string;
    workflowName: string;
    errorCount: number;
    lastErrorMessage: string;
    lastErrorAt: string;
  }>;
}

export interface CrmGlobalWorkflowSettings {
  locationId: string;
  alertEmails: string[];
  alertCadence: 'immediate' | 'daily';
  autoPauseAfterErrors: number;
  defaultTimeWindowEnabled: boolean;
  defaultTimeWindowStart: string;
  defaultTimeWindowEnd: string;
  defaultTimeWindowDays: string[];
  updatedAt: string;
}

export interface WorkflowRecipeDef {
  id: string;
  category: string;
  name: string;
  description: string;
  triggers: Array<{ type: string; label: string; category: string }>;
  nodes: Array<{
    type: string;
    label: string;
    category: string;
    config?: Record<string, unknown>;
    branches?: Array<{ label: string; condition?: string; weightPct?: number }>;
  }>;
}

export const WORKFLOW_RECIPES: WorkflowRecipeDef[] = [
  {
    id: 'rcp_fast5',
    category: 'Lead Nurture',
    name: 'Fast 5 Lead Nurture',
    description: 'Immediate SMS, email and internal alert within 5 minutes of lead capture.',
    triggers: [{ type: 'ts_form_submitted', label: 'Form Submitted (Turbo-Static)', category: 'sites_turbo_static' }],
    nodes: [
      { type: 'add_tag', label: 'Add Tag: New Lead', category: 'crm', config: { tag: 'new-lead' } },
      { type: 'internal_notification', label: 'Notify Sales Team', category: 'communications' },
      { type: 'send_sms', label: 'Instant Welcome SMS', category: 'communications', config: { message: 'Hi {{contact.first_name}}, thanks for reaching out!' } },
      { type: 'wait', label: 'Wait 5 Minutes', category: 'flow_control', config: { mode: 'delay', amount: 5, unit: 'minutes' } },
      { type: 'send_email', label: 'Send Intro Email', category: 'communications', config: { subject: 'Quick follow-up' } },
    ],
  },
  {
    id: 'rcp_appt_remind',
    category: 'Appointment Booking',
    name: 'Appointment Confirmation + Reminders (24h / 1h)',
    description: 'Confirms booking and sends automated 24h and 1h reminders.',
    triggers: [{ type: 'appointment_booked', label: 'Customer Booked Appointment', category: 'events' }],
    nodes: [
      { type: 'send_email', label: 'Booking Confirmation Email', category: 'communications' },
      { type: 'wait', label: '24 Hours Before Appointment', category: 'flow_control', config: { mode: 'before_appointment', amount: 24, unit: 'hours' } },
      { type: 'send_sms', label: '24h Reminder SMS', category: 'communications' },
      { type: 'wait', label: '1 Hour Before Appointment', category: 'flow_control', config: { mode: 'before_appointment', amount: 1, unit: 'hours' } },
      { type: 'send_whatsapp', label: '1h WhatsApp Reminder', category: 'communications' },
    ],
  },
  {
    id: 'rcp_missed_call',
    category: 'Lead Nurture',
    name: 'Missed Call Text Back',
    description: 'Automatically replies via SMS whenever a call is missed.',
    triggers: [{ type: 'call_status', label: 'Call Status: Missed', category: 'communications' }],
    nodes: [
      { type: 'send_sms', label: 'Missed Call SMS', category: 'communications', config: { message: 'Sorry we missed your call! How can we help?' } },
      { type: 'create_task', label: 'Callback Task', category: 'crm' },
    ],
  },
  {
    id: 'rcp_no_show',
    category: 'Appointment Booking',
    name: 'No-Show Re-engagement',
    description: 'Follows up automatically when an appointment is marked no-show.',
    triggers: [{ type: 'appointment_status', label: 'Appointment Status: No-show', category: 'events' }],
    nodes: [
      { type: 'add_tag', label: 'Add Tag: No-Show', category: 'crm' },
      { type: 'send_sms', label: 'Reschedule SMS', category: 'communications' },
      { type: 'wait', label: 'Wait 1 Day', category: 'flow_control', config: { mode: 'delay', amount: 1, unit: 'days' } },
      { type: 'send_email', label: 'Reschedule Email', category: 'communications' },
    ],
  },
  {
    id: 'rcp_review_won',
    category: 'Reputation',
    name: 'Google Review Request after Deal Won',
    description: 'Requests a review automatically after an opportunity is marked Won.',
    triggers: [{ type: 'opportunity_status', label: 'Opportunity Status: Won', category: 'opportunities' }],
    nodes: [
      { type: 'wait', label: 'Wait 2 Hours', category: 'flow_control', config: { mode: 'delay', amount: 2, unit: 'hours' } },
      { type: 'send_review_request', label: 'Send Google Review Request', category: 'communications' },
    ],
  },
  {
    id: 'rcp_abandoned_cart',
    category: 'Payments & Abandoned Cart',
    name: 'Abandoned Checkout Recovery',
    description: 'Recovers Turbo-Static step-1 abandoned checkouts with SMS + Email.',
    triggers: [{ type: 'abandoned_checkout', label: 'Abandoned Checkout', category: 'payments' }],
    nodes: [
      { type: 'wait', label: 'Wait 30 Minutes', category: 'flow_control', config: { mode: 'delay', amount: 30, unit: 'minutes' } },
      { type: 'send_email', label: 'Cart Reminder Email', category: 'communications' },
      { type: 'goal', label: 'Goal: Payment Received', category: 'flow_control', config: { goalEvent: 'payment_received' } },
      { type: 'send_sms', label: 'Last Chance Offer SMS', category: 'communications' },
    ],
  },
  {
    id: 'rcp_webchat_followup',
    category: 'Lead Nurture',
    name: 'Website Chat / Form Lead Follow-up',
    description: 'Classifies incoming web chat leads with AI and notifies team.',
    triggers: [{ type: 'ts_chat_started', label: 'Chat Widget Message Started', category: 'sites_turbo_static' }],
    nodes: [
      { type: 'ai_prompt', label: 'AI Intent Classifier', category: 'ai', config: { prompt: 'Classify lead intent and suggest next reply.' } },
      { type: 'assign_user', label: 'Assign Round Robin', category: 'crm', config: { mode: 'round_robin' } },
      { type: 'send_live_chat', label: 'AI Assisted Reply', category: 'communications' },
    ],
  },
  {
    id: 'rcp_winback',
    category: 'Lead Nurture',
    name: 'Reactivation / Win Back Campaign',
    description: 'Re-engages cold contacts with a drip and A/B split test.',
    triggers: [{ type: 'contact_tag', label: 'Tag Added: inactive-90d', category: 'contact' }],
    nodes: [
      { type: 'drip', label: 'Drip 50 contacts / 15m', category: 'flow_control', config: { batchSize: 50, everyMinutes: 15 } },
      {
        type: 'split',
        label: 'A/B Subject Split',
        category: 'flow_control',
        branches: [
          { label: 'Variant A (50%)', weightPct: 50 },
          { label: 'Variant B (50%)', weightPct: 50 },
        ],
      },
      { type: 'send_email', label: 'Win-Back Offer', category: 'communications' },
    ],
  },
  {
    id: 'rcp_ig_dm',
    category: 'Social DM Automation',
    name: 'Instagram DM Keyword Reply',
    description: 'Replies to keyword DMs with a link and captures opportunity.',
    triggers: [{ type: 'customer_replied', label: 'Customer Replied (IG DM)', category: 'communications' }],
    nodes: [
      { type: 'send_ig_dm', label: 'Send Offer Link DM', category: 'communications' },
      { type: 'upsert_opportunity', label: 'Create Social Lead Deal', category: 'opportunities_payments' },
    ],
  },
  {
    id: 'rcp_fb_dm',
    category: 'Social DM Automation',
    name: 'Facebook Messenger Auto-Responder',
    description: 'Instant Messenger welcome with qualification task.',
    triggers: [{ type: 'customer_replied', label: 'Customer Replied (FB)', category: 'communications' }],
    nodes: [
      { type: 'send_messenger', label: 'Welcome Messenger Reply', category: 'communications' },
      { type: 'add_tag', label: 'Add Tag: fb-dm', category: 'crm' },
    ],
  },
  {
    id: 'rcp_wa_welcome',
    category: 'WhatsApp Welcome',
    name: 'WhatsApp Welcome & Routing',
    description: 'Greets new WhatsApp contacts and routes to sales.',
    triggers: [{ type: 'customer_replied', label: 'Customer Replied (WhatsApp)', category: 'communications' }],
    nodes: [
      { type: 'send_whatsapp', label: 'WhatsApp HSM Welcome', category: 'communications' },
      { type: 'assign_user', label: 'Assign Agent', category: 'crm' },
    ],
  },
  {
    id: 'rcp_birthday',
    category: 'Birthday Reminder',
    name: 'Birthday Greeting & Coupon',
    description: 'Sends personalized birthday wishes and promo code.',
    triggers: [{ type: 'birthday_reminder', label: 'Birthday Reminder', category: 'contact' }],
    nodes: [
      { type: 'send_email', label: 'Happy Birthday Email', category: 'communications' },
      { type: 'send_sms', label: 'Birthday Gift SMS', category: 'communications' },
    ],
  },
  {
    id: 'rcp_webinar',
    category: 'Webinar Reminder',
    name: 'Webinar Registration & Timed Reminders',
    description: 'Confirms seat and sends reminders ahead of live/evergreen session.',
    triggers: [{ type: 'ts_form_submitted', label: 'Webinar Form Submitted', category: 'sites_turbo_static' }],
    nodes: [
      { type: 'send_email', label: 'Seat Confirmation', category: 'communications' },
      { type: 'wait', label: 'Wait 1 Day', category: 'flow_control', config: { mode: 'delay', amount: 1, unit: 'days' } },
      { type: 'send_sms', label: 'Live Starting Soon SMS', category: 'communications' },
    ],
  },
  {
    id: 'rcp_invoice_overdue',
    category: 'Payments & Abandoned Cart',
    name: 'Overdue Invoice Follow-up',
    description: 'Sends polite reminders when an invoice goes overdue.',
    triggers: [{ type: 'invoice_event', label: 'Invoice Overdue', category: 'payments' }],
    nodes: [
      { type: 'send_email', label: 'Payment Reminder Email', category: 'communications' },
      { type: 'create_task', label: 'Finance Follow-up Task', category: 'crm' },
    ],
  },
  {
    id: 'rcp_contract_signed',
    category: 'Payments & Abandoned Cart',
    name: 'Contract Signed Onboarding',
    description: 'Starts client onboarding when SHA-256 contract is completed.',
    triggers: [{ type: 'document_event', label: 'Document Signed', category: 'payments' }],
    nodes: [
      { type: 'add_tag', label: 'Add Tag: client-active', category: 'crm' },
      { type: 'grant_course', label: 'Grant Onboarding Portal', category: 'memberships' },
      { type: 'internal_notification', label: 'Celebrate Deal Won', category: 'communications' },
    ],
  },
  {
    id: 'rcp_quiz_tier',
    category: 'Lead Nurture',
    name: 'Quiz Score Tier Routing',
    description: 'Branches Turbo-Static quiz leads based on score tier.',
    triggers: [{ type: 'ts_quiz_submitted', label: 'Quiz Submitted (Turbo-Static)', category: 'sites_turbo_static' }],
    nodes: [
      {
        type: 'if_else',
        label: 'Score >= 80?',
        category: 'flow_control',
        branches: [
          { label: 'High Intent', condition: 'score >= 80' },
          { label: 'None', condition: 'default' },
        ],
      },
      { type: 'upsert_opportunity', label: 'Fast-Track Deal', category: 'opportunities_payments' },
    ],
  },
  {
    id: 'rcp_qr_scan',
    category: 'Lead Nurture',
    name: 'QR Code Scan Loyalty Reward',
    description: 'Thanks visitor after scanning a dynamic Turbo-Static QR code.',
    triggers: [{ type: 'ts_qr_scanned', label: 'QR Code Scanned (Turbo-Static)', category: 'sites_turbo_static' }],
    nodes: [
      { type: 'modify_score', label: 'Add +10 Engagement Score', category: 'crm', config: { delta: 10 } },
      { type: 'send_sms', label: 'Welcome Back SMS', category: 'communications' },
    ],
  },
  {
    id: 'rcp_negative_review',
    category: 'Reputation',
    name: 'Negative Review Escalation',
    description: 'Alerts manager immediately and logs Slack webhook on low rating.',
    triggers: [{ type: 'new_review_received', label: 'New Review <= 3 Stars', category: 'memberships_reputation' }],
    nodes: [
      { type: 'internal_notification', label: 'Urgent Manager Alert', category: 'communications' },
      { type: 'slack_message', label: 'Post to #support-alerts', category: 'integrations' },
      { type: 'create_task', label: 'Call Customer Task', category: 'crm' },
    ],
  },
];

// ============================================================================
// I18N BUNDLE (100% PARITY ACROSS pt-BR, es, en — ZERO EMOJIS)
// ============================================================================

export interface CrmS08I18nBundle {
  tabs: Record<AutomationTopTab, string>;
  listTabs: Record<WorkflowListTab, string>;
  builderTabs: Record<WorkflowBuilderTab, string>;
  list: {
    createBtn: string;
    createFolderBtn: string;
    allFolders: string;
    searchPlaceholder: string;
    publishBtn: string;
    draftBtn: string;
    deleteBtn: string;
    moveFolder: string;
    startScratch: string;
    selectRecipe: string;
    importJson: string;
    enrolledCol: string;
    errorsCol: string;
    statusCol: string;
    updatedCol: string;
    openBuilder: string;
    clone: string;
    empty: string;
  };
  builder: {
    backToList: string;
    testBtn: string;
    saveBtn: string;
    savedMsg: string;
    draft: string;
    published: string;
    buildWithAi: string;
    aiPlaceholder: string;
    aiGenerate: string;
    addTrigger: string;
    addAction: string;
    triggersTitle: string;
    actionsTitle: string;
    loopWarning: string;
    inboundWebhookUrl: string;
    removeNode: string;
    duplicateNode: string;
    toggleNode: string;
    inspectorTitle: string;
    settingsAllowReentry: string;
    settingsStopOnResponse: string;
    settingsTimezone: string;
    settingsTimeWindow: string;
    settingsFromName: string;
    settingsFromEmail: string;
    settingsMarkRead: string;
    enrollContactBtn: string;
    removeEnrollment: string;
    advanceStep: string;
    retryLog: string;
  };
  overview: {
    range7d: string;
    range30d: string;
    publishedKpi: string;
    enrolledKpi: string;
    executedKpi: string;
    errorsKpi: string;
    timeSavedKpi: string;
    dailyChartTitle: string;
    errorsTableTitle: string;
    viewLogs: string;
  };
  globalSettings: {
    title: string;
    subtitle: string;
    alertEmailsLabel: string;
    addEmailPlaceholder: string;
    cadenceLabel: string;
    immediate: string;
    daily: string;
    autoPauseLabel: string;
    defaultWindowLabel: string;
    saveBtn: string;
    savedMsg: string;
  };
  common: {
    cancel: string;
    save: string;
    close: string;
    delete: string;
    actions: string;
    name: string;
    description: string;
  };
}

export const CRM_S08_TRANSLATIONS: Record<Locale, CrmS08I18nBundle> = {
  'pt-BR': {
    tabs: {
      workflows: 'Workflows',
      overview: 'Visao Geral',
      settings: 'Configuracoes Globais',
    },
    listTabs: {
      all: 'Todos os Workflows',
      draft: 'Rascunho',
      published: 'Publicados',
      needs_review: 'Requer Revisao',
    },
    builderTabs: {
      builder: 'Builder',
      settings: 'Configuracoes',
      enrollment_history: 'Historico de Inscricoes',
      execution_logs: 'Logs de Execucao',
    },
    list: {
      createBtn: '+ Criar Workflow',
      createFolderBtn: 'Criar Pasta',
      allFolders: 'Todas as Pastas',
      searchPlaceholder: 'Buscar workflow ou gatilho...',
      publishBtn: 'Publicar',
      draftBtn: 'Mover p/ Rascunho',
      deleteBtn: 'Excluir',
      moveFolder: 'Mover para Pasta',
      startScratch: 'Comecar do Zero',
      selectRecipe: 'Usar Receita Pronta',
      importJson: 'Importar JSON',
      enrolledCol: 'Inscritos',
      errorsCol: 'Erros',
      statusCol: 'Status',
      updatedCol: 'Atualizado',
      openBuilder: 'Abrir Builder',
      clone: 'Clonar',
      empty: 'Nenhum workflow encontrado.',
    },
    builder: {
      backToList: 'Voltar para Workflows',
      testBtn: 'Testar Workflow',
      saveBtn: 'Salvar',
      savedMsg: 'Workflow salvo com sucesso.',
      draft: 'Rascunho',
      published: 'Publicado',
      buildWithAi: 'Build with AI',
      aiPlaceholder: 'Descreva a automacao desejada (ex.: responder lead do formulario por SMS e criar tarefa)...',
      aiGenerate: 'Gerar Nos',
      addTrigger: '+ Adicionar Gatilho',
      addAction: '+ Adicionar Acao',
      triggersTitle: 'Gatilhos (OR)',
      actionsTitle: 'Fluxo de Acoes',
      loopWarning: 'Ciclo infinito detectado em no Go To.',
      inboundWebhookUrl: 'URL do Webhook de Entrada',
      removeNode: 'Remover',
      duplicateNode: 'Duplicar',
      toggleNode: 'Ativar/Desativar',
      inspectorTitle: 'Inspetor do No',
      settingsAllowReentry: 'Permitir reentrada do mesmo contato',
      settingsStopOnResponse: 'Parar automaticamente ao receber resposta',
      settingsTimezone: 'Fuso horario',
      settingsTimeWindow: 'Janela especifica de envio',
      settingsFromName: 'Nome do remetente',
      settingsFromEmail: 'E-mail do remetente',
      settingsMarkRead: 'Marcar conversa como lida',
      enrollContactBtn: '+ Inscrever Contato Teste',
      removeEnrollment: 'Remover',
      advanceStep: 'Forcar Proximo Passo',
      retryLog: 'Reexecutar',
    },
    overview: {
      range7d: '7 dias',
      range30d: '30 dias',
      publishedKpi: 'Workflows Publicados',
      enrolledKpi: 'Contatos Inscritos',
      executedKpi: 'Acoes Executadas',
      errorsKpi: 'Erros de Workflow',
      timeSavedKpi: 'Tempo Economizado (h)',
      dailyChartTitle: 'Volume Diario de Execucoes',
      errorsTableTitle: 'Workflows com Erros',
      viewLogs: 'Ver Logs',
    },
    globalSettings: {
      title: 'Configuracoes Globais de Workflows',
      subtitle: 'Alertas de erro, pausa automatica e janela padrao de execucao.',
      alertEmailsLabel: 'E-mails de administradores para alerta',
      addEmailPlaceholder: 'admin@empresa.com',
      cadenceLabel: 'Frequencia de alerta',
      immediate: 'Imediato',
      daily: 'Resumo Diario',
      autoPauseLabel: 'Pausar automaticamente apos N erros consecutivos',
      defaultWindowLabel: 'Janela padrao de envio',
      saveBtn: 'Salvar Configuracoes',
      savedMsg: 'Configuracoes globais salvas.',
    },
    common: {
      cancel: 'Cancelar',
      save: 'Salvar',
      close: 'Fechar',
      delete: 'Excluir',
      actions: 'Acoes',
      name: 'Nome',
      description: 'Descricao',
    },
  },
  es: {
    tabs: {
      workflows: 'Workflows',
      overview: 'Resumen',
      settings: 'Configuracion Global',
    },
    listTabs: {
      all: 'Todos los Workflows',
      draft: 'Borrador',
      published: 'Publicados',
      needs_review: 'Requiere Revision',
    },
    builderTabs: {
      builder: 'Builder',
      settings: 'Configuracion',
      enrollment_history: 'Historial de Inscripciones',
      execution_logs: 'Logs de Ejecucion',
    },
    list: {
      createBtn: '+ Crear Workflow',
      createFolderBtn: 'Crear Carpeta',
      allFolders: 'Todas las Carpetas',
      searchPlaceholder: 'Buscar workflow o disparador...',
      publishBtn: 'Publicar',
      draftBtn: 'Pasar a Borrador',
      deleteBtn: 'Eliminar',
      moveFolder: 'Mover a Carpeta',
      startScratch: 'Empezar de Cero',
      selectRecipe: 'Elegir Receta',
      importJson: 'Importar JSON',
      enrolledCol: 'Inscritos',
      errorsCol: 'Errores',
      statusCol: 'Estado',
      updatedCol: 'Actualizado',
      openBuilder: 'Abrir Builder',
      clone: 'Clonar',
      empty: 'No se encontraron workflows.',
    },
    builder: {
      backToList: 'Volver a Workflows',
      testBtn: 'Probar Workflow',
      saveBtn: 'Guardar',
      savedMsg: 'Workflow guardado correctamente.',
      draft: 'Borrador',
      published: 'Publicado',
      buildWithAi: 'Build with AI',
      aiPlaceholder: 'Describe la automatizacion deseada (ej.: responder por SMS al enviar formulario)...',
      aiGenerate: 'Generar Nodos',
      addTrigger: '+ Agregar Disparador',
      addAction: '+ Agregar Accion',
      triggersTitle: 'Disparadores (OR)',
      actionsTitle: 'Flujo de Acciones',
      loopWarning: 'Ciclo infinito detectado en nodo Go To.',
      inboundWebhookUrl: 'URL de Webhook Entrante',
      removeNode: 'Eliminar',
      duplicateNode: 'Duplicar',
      toggleNode: 'Activar/Desactivar',
      inspectorTitle: 'Inspector del Nodo',
      settingsAllowReentry: 'Permitir reingreso del mismo contacto',
      settingsStopOnResponse: 'Detener automaticamente al responder',
      settingsTimezone: 'Zona horaria',
      settingsTimeWindow: 'Ventana horaria especifica',
      settingsFromName: 'Nombre del remitente',
      settingsFromEmail: 'Correo del remitente',
      settingsMarkRead: 'Marcar conversacion como leida',
      enrollContactBtn: '+ Inscribir Contacto de Prueba',
      removeEnrollment: 'Remover',
      advanceStep: 'Forzar Siguiente Paso',
      retryLog: 'Reintentar',
    },
    overview: {
      range7d: '7 dias',
      range30d: '30 dias',
      publishedKpi: 'Workflows Publicados',
      enrolledKpi: 'Contactos Inscritos',
      executedKpi: 'Acciones Ejecutadas',
      errorsKpi: 'Errores de Workflow',
      timeSavedKpi: 'Tiempo Ahorrado (h)',
      dailyChartTitle: 'Volumen Diario de Ejecuciones',
      errorsTableTitle: 'Workflows con Errores',
      viewLogs: 'Ver Logs',
    },
    globalSettings: {
      title: 'Configuracion Global de Workflows',
      subtitle: 'Alertas de error, pausa automatica y ventana predeterminada de envio.',
      alertEmailsLabel: 'Correos de administradores para alertas',
      addEmailPlaceholder: 'admin@empresa.com',
      cadenceLabel: 'Frecuencia de alerta',
      immediate: 'Inmediato',
      daily: 'Resumen Diario',
      autoPauseLabel: 'Pausar automaticamente tras N errores consecutivos',
      defaultWindowLabel: 'Ventana predeterminada de envio',
      saveBtn: 'Guardar Configuracion',
      savedMsg: 'Configuracion global guardada.',
    },
    common: {
      cancel: 'Cancelar',
      save: 'Guardar',
      close: 'Cerrar',
      delete: 'Eliminar',
      actions: 'Acciones',
      name: 'Nombre',
      description: 'Descripcion',
    },
  },
  en: {
    tabs: {
      workflows: 'Workflows',
      overview: 'Overview',
      settings: 'Global Workflow Settings',
    },
    listTabs: {
      all: 'All Workflows',
      draft: 'Draft',
      published: 'Published',
      needs_review: 'Needs Review',
    },
    builderTabs: {
      builder: 'Builder',
      settings: 'Settings',
      enrollment_history: 'Enrollment History',
      execution_logs: 'Execution Logs',
    },
    list: {
      createBtn: '+ Create Workflow',
      createFolderBtn: 'Create Folder',
      allFolders: 'All Folders',
      searchPlaceholder: 'Search workflows or triggers...',
      publishBtn: 'Publish',
      draftBtn: 'Move to Draft',
      deleteBtn: 'Delete',
      moveFolder: 'Move to Folder',
      startScratch: 'Start from Scratch',
      selectRecipe: 'Select from Recipe',
      importJson: 'Import JSON',
      enrolledCol: 'Enrolled',
      errorsCol: 'Errors',
      statusCol: 'Status',
      updatedCol: 'Updated',
      openBuilder: 'Open Builder',
      clone: 'Clone',
      empty: 'No workflows found.',
    },
    builder: {
      backToList: 'Back to Workflows',
      testBtn: 'Test Workflow',
      saveBtn: 'Save',
      savedMsg: 'Workflow saved successfully.',
      draft: 'Draft',
      published: 'Published',
      buildWithAi: 'Build with AI',
      aiPlaceholder: 'Describe the automation (e.g. reply to form leads via SMS and create task)...',
      aiGenerate: 'Generate Nodes',
      addTrigger: '+ Add New Trigger',
      addAction: '+ Add Action',
      triggersTitle: 'Triggers (OR)',
      actionsTitle: 'Action Flow',
      loopWarning: 'Infinite loop detected in Go To node.',
      inboundWebhookUrl: 'Inbound Webhook URL',
      removeNode: 'Delete',
      duplicateNode: 'Duplicate',
      toggleNode: 'Enable/Disable',
      inspectorTitle: 'Node Inspector',
      settingsAllowReentry: 'Allow re-entry for the same contact',
      settingsStopOnResponse: 'Stop on response',
      settingsTimezone: 'Timezone',
      settingsTimeWindow: 'Specific Time Window',
      settingsFromName: 'From Name',
      settingsFromEmail: 'From Email',
      settingsMarkRead: 'Mark conversation as read',
      enrollContactBtn: '+ Enroll Test Contact',
      removeEnrollment: 'Remove',
      advanceStep: 'Force Execute Next Step',
      retryLog: 'Retry',
    },
    overview: {
      range7d: '7 days',
      range30d: '30 days',
      publishedKpi: 'Total Workflows Published',
      enrolledKpi: 'Contacts Enrolled',
      executedKpi: 'Actions Executed',
      errorsKpi: 'Workflow Errors',
      timeSavedKpi: 'Time Saved (h)',
      dailyChartTitle: 'Daily Queue Executions',
      errorsTableTitle: 'Workflows with Errors',
      viewLogs: 'View Logs',
    },
    globalSettings: {
      title: 'Global Workflow Settings',
      subtitle: 'Error alerts, auto-pause threshold and default send window.',
      alertEmailsLabel: 'Admin emails for error alerts',
      addEmailPlaceholder: 'admin@company.com',
      cadenceLabel: 'Alert cadence',
      immediate: 'Immediate',
      daily: 'Daily Digest',
      autoPauseLabel: 'Auto-pause after N consecutive errors',
      defaultWindowLabel: 'Default time window',
      saveBtn: 'Save Settings',
      savedMsg: 'Global workflow settings saved.',
    },
    common: {
      cancel: 'Cancel',
      save: 'Save',
      close: 'Close',
      delete: 'Delete',
      actions: 'Actions',
      name: 'Name',
      description: 'Description',
    },
  },
};

export function getCrmS08Translations(locale: string | undefined): CrmS08I18nBundle {
  if (locale === 'es' || locale === 'en' || locale === 'pt-BR') {
    return CRM_S08_TRANSLATIONS[locale];
  }
  const lower = String(locale || '').toLowerCase();
  if (lower.startsWith('es')) return CRM_S08_TRANSLATIONS.es;
  if (lower.startsWith('en')) return CRM_S08_TRANSLATIONS.en;
  return CRM_S08_TRANSLATIONS['pt-BR'];
}
