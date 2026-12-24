import { Locale } from './types';

// ============================================================================
// PAYMENTS & COMMERCE CONTRACTS (S07 — 11 TABS + 7 SETTINGS SECTIONS)
// ============================================================================

export type PaymentsTabKey =
  | 'invoices'
  | 'documents'
  | 'orders'
  | 'subscriptions'
  | 'payment_links'
  | 'transactions'
  | 'products'
  | 'coupons'
  | 'gift_cards'
  | 'settings'
  | 'integrations';

export const PAYMENTS_TABS: PaymentsTabKey[] = [
  'invoices',
  'documents',
  'orders',
  'subscriptions',
  'payment_links',
  'transactions',
  'products',
  'coupons',
  'gift_cards',
  'settings',
  'integrations',
];

export type PaymentsSettingsSection =
  | 'receipts'
  | 'payment_links'
  | 'miscellaneous_charges'
  | 'subscriptions'
  | 'taxes'
  | 'shipping_origin'
  | 'shipping_delivery';

export const PAYMENTS_SETTINGS_SECTIONS: PaymentsSettingsSection[] = [
  'receipts',
  'payment_links',
  'miscellaneous_charges',
  'subscriptions',
  'taxes',
  'shipping_origin',
  'shipping_delivery',
];

export type InvoiceStatus =
  | 'draft'
  | 'sent'
  | 'payment_processing'
  | 'paid'
  | 'partially_paid'
  | 'overdue'
  | 'void';

export const INVOICE_STATUSES: InvoiceStatus[] = [
  'draft',
  'sent',
  'payment_processing',
  'paid',
  'partially_paid',
  'overdue',
  'void',
];

export type DocumentStatus =
  | 'draft'
  | 'waiting_for_others'
  | 'completed'
  | 'declined_void'
  | 'archived';

export const DOCUMENT_STATUSES: DocumentStatus[] = [
  'draft',
  'waiting_for_others',
  'completed',
  'declined_void',
  'archived',
];

export type PaymentGatewayProvider =
  | 'stripe'
  | 'paypal'
  | 'authorize_net'
  | 'nmi'
  | 'square'
  | 'asaas'
  | 'mercado_pago';

export const PAYMENT_GATEWAY_PROVIDERS: PaymentGatewayProvider[] = [
  'stripe',
  'paypal',
  'authorize_net',
  'nmi',
  'square',
  'asaas',
  'mercado_pago',
];

export type OrderStatus =
  | 'completed'
  | 'pending'
  | 'refunded'
  | 'partially_refunded'
  | 'cancelled';

export type FulfillmentStatus = 'fulfilled' | 'unfulfilled' | 'partially_fulfilled';
export type OrderSource = 'funnel' | 'website' | 'store' | 'invoice' | 'payment_link' | 'form';
export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'paused'
  | 'cancelled'
  | 'expired';
export type TransactionStatus = 'succeeded' | 'failed' | 'refunded' | 'pending';
export type BillingInterval = 'one_time' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface InvoiceLineItem {
  id: string;
  productId?: string;
  name: string;
  description?: string;
  quantity: number;
  unitPriceCents: number;
  taxPct: number;
}

export interface CrmInvoice {
  id: string;
  locationId: string;
  kind: 'invoice' | 'recurring_invoice' | 'estimate';
  number: string;
  title: string;
  contactId: string;
  contactName: string;
  contactEmail: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  items: InvoiceLineItem[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  depositPct: number;
  notes: string;
  terms: string;
  recurringFrequency?: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  autoReminders: boolean;
  amountCents: number;
  amountPaidCents: number;
  status: InvoiceStatus;
  publicToken: string;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentBlock {
  id: string;
  type: 'text' | 'image' | 'video' | 'table' | 'product_list' | 'signature' | 'initials' | 'date' | 'text_field' | 'checkbox';
  label: string;
  content: string;
  required?: boolean;
  priceCents?: number;
}

export interface DocumentSigner {
  id: string;
  name: string;
  email: string;
  role: 'primary' | 'co_signer';
  order: number;
  signedAt: string | null;
  signatureText?: string;
  ipAddress?: string;
}

export interface CrmDocumentContract {
  id: string;
  locationId: string;
  title: string;
  isTemplate: boolean;
  contactId: string;
  contactName: string;
  contactEmail: string;
  status: DocumentStatus;
  valueCents: number;
  currency: string;
  blocks: DocumentBlock[];
  signers: DocumentSigner[];
  publicToken: string;
  sha256Hash: string | null;
  certificateIssuedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderLineItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
  kind?: 'main' | 'order_bump' | 'upsell';
}

export interface CrmOrder {
  id: string;
  locationId: string;
  orderNumber: string;
  contactId: string;
  contactName: string;
  contactEmail: string;
  source: OrderSource;
  status: OrderStatus;
  fulfillmentStatus: FulfillmentStatus;
  trackingCode: string | null;
  items: OrderLineItem[];
  subtotalCents: number;
  taxCents: number;
  shippingCents: number;
  totalCents: number;
  currency: string;
  shippingAddress: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmAbandonedCheckout {
  id: string;
  locationId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  source: OrderSource;
  cartValueCents: number;
  currency: string;
  itemsSummary: string;
  recovered: boolean;
  capturedAt: string;
}

export interface CrmSubscription {
  id: string;
  locationId: string;
  provider: string;
  customerName: string;
  customerEmail: string;
  source: string;
  planName: string;
  amountCents: number;
  currency: string;
  interval: BillingInterval;
  status: SubscriptionStatus;
  nextBillingDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmPaymentLink {
  id: string;
  locationId: string;
  name: string;
  slug: string;
  status: 'active' | 'deactivated';
  productIds: string[];
  priceCents: number;
  currency: string;
  ctaLabel: 'Pay' | 'Book' | 'Donate' | 'Subscribe';
  allowQuantity: boolean;
  collectAddress: boolean;
  requirePhone: boolean;
  allowCoupon: boolean;
  redirectUrl: string;
  successMessage: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmTransaction {
  id: string;
  locationId: string;
  orderId?: string | null;
  customerName: string;
  customerEmail: string;
  provider: string;
  method: string;
  source: string;
  amountCents: number;
  currency: string;
  status: TransactionStatus;
  receiptNumber: string;
  transactionDate: string;
}

export interface ProductPriceOption {
  id: string;
  label: string;
  billingInterval: BillingInterval;
  amountCents: number;
  compareAtCents?: number;
  currency: string;
  trialDays?: number;
  setupFeeCents?: number;
  numberOfPayments?: number;
  membershipOffer?: string;
}

export interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  priceCents: number;
  stock: number;
  trackInventory: boolean;
  continueWhenOutOfStock: boolean;
  weightGrams: number;
}

export interface CrmProduct {
  id: string;
  locationId: string;
  title: string;
  description: string;
  collection: string;
  mediaUrl: string;
  includeInOnlineStore: boolean;
  taxCategory: string;
  statementDescriptor: string;
  prices: ProductPriceOption[];
  variants: ProductVariant[];
  syncedToTurboStaticAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmProductCollection {
  id: string;
  locationId: string;
  name: string;
  slug: string;
  productCount: number;
  createdAt: string;
}

export interface CrmCoupon {
  id: string;
  locationId: string;
  name: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  startDate: string;
  endDate: string | null;
  maxRedemptions: number | null;
  limitOnePerCustomer: boolean;
  applyToRecurring: boolean;
  productScope: 'all' | 'selected';
  redemptionCount: number;
  status: 'active' | 'scheduled' | 'expired';
  createdAt: string;
}

export interface CrmGiftCard {
  id: string;
  locationId: string;
  name: string;
  code: string;
  recipientEmail: string;
  initialAmountCents: number;
  balanceCents: number;
  currency: string;
  expiresAt: string | null;
  scheduledSendAt: string | null;
  status: 'active' | 'depleted' | 'expired';
  redemptions: Array<{ amountCents: number; note: string; at: string }>;
  createdAt: string;
}

export interface ShippingZone {
  id: string;
  name: string;
  regions: string;
  rateCents: number;
  minOrderCents: number;
}

export interface PickupLocation {
  id: string;
  name: string;
  address: string;
  prepTimeLabel: string;
  instructions: string;
}

export interface CrmPaymentsSettings {
  locationId: string;
  receipts: {
    enabled: boolean;
    title: string;
    prefix: string;
    nextNumber: number;
    fromName: string;
    fromEmail: string;
    subject: string;
    templateName: string;
    notes: string;
  };
  paymentLinks: {
    theme: 'light' | 'slate' | 'brand';
    backgroundColor: string;
    buttonColor: string;
    useBrandBoard: boolean;
    customTerms: string;
  };
  miscellaneousCharges: {
    enabled: boolean;
    label: string;
    percentFee: number;
    fixedFeeCents: number;
  };
  subscriptions: {
    retryCount: number;
    retryIntervalDays: number;
    finalFailureAction: 'cancel' | 'mark_unpaid' | 'leave_active';
    autoCreateInvoiceOnFailure: boolean;
  };
  taxes: {
    taxId: string;
    defaultRatePct: number;
    pricesIncludeTax: boolean;
    regions: Array<{ region: string; ratePct: number }>;
  };
  shippingOrigin: {
    businessName: string;
    phone: string;
    email: string;
    street1: string;
    street2: string;
    country: string;
    state: string;
    city: string;
    zip: string;
  };
  shippingDelivery: {
    includeTaxesInSubtotal: boolean;
    blockIfNoMatch: boolean;
    zones: ShippingZone[];
    pickupLocations: PickupLocation[];
  };
  updatedAt: string;
}

export interface CrmPaymentIntegrationView {
  provider: PaymentGatewayProvider | 'manual';
  label: string;
  region: 'global' | 'latam_br' | 'manual';
  enabled: boolean;
  mode: 'test' | 'live';
  hasCredentials: boolean;
  maskedKey: string | null;
  methods: string[];
  manualInstructions: string;
  updatedAt: string;
}

export interface CrmPaymentsKpiSummary {
  draftCount: number;
  draftCents: number;
  dueCount: number;
  dueCents: number;
  receivedCount: number;
  receivedCents: number;
  overdueCount: number;
  overdueCents: number;
  hasActiveGateway: boolean;
}

// ============================================================================
// I18N BUNDLE (100% PARITY ACROSS pt-BR, es, en — ZERO EMOJIS)
// ============================================================================

export interface CrmS07I18nBundle {
  tabs: Record<PaymentsTabKey, string>;
  settingsNav: Record<PaymentsSettingsSection, string>;
  invoices: {
    gatewayBanner: string;
    integrateBtn: string;
    draftKpi: string;
    dueKpi: string;
    receivedKpi: string;
    overdueKpi: string;
    newBtn: string;
    exportCsv: string;
    allInvoices: string;
    recurringInvoices: string;
    estimates: string;
    send: string;
    recordPayment: string;
    convertToInvoice: string;
    voidInvoice: string;
    duplicate: string;
    copyLink: string;
  };
  documents: {
    subtitle: string;
    newBtn: string;
    templatesTab: string;
    allTab: string;
    sendBtn: string;
    signBtn: string;
    certLabel: string;
    statuses: Record<DocumentStatus, string>;
  };
  orders: {
    ordersTab: string;
    abandonedTab: string;
    fulfillBtn: string;
    refundBtn: string;
    recoverBtn: string;
    trackingPlaceholder: string;
  };
  subscriptions: {
    subtitle: string;
    addBtn: string;
    pauseBtn: string;
    resumeBtn: string;
    cancelBtn: string;
  };
  paymentLinks: {
    subtitle: string;
    createBtn: string;
    toggleActive: string;
    previewTitle: string;
  };
  transactions: {
    subtitle: string;
    importCsv: string;
    exportCsv: string;
    refundBtn: string;
  };
  products: {
    productsTab: string;
    collectionsTab: string;
    inventoryTab: string;
    createBtn: string;
    syncStoreBtn: string;
    includeInStore: string;
    syncedMsg: string;
  };
  coupons: {
    subtitle: string;
    createBtn: string;
    generateCode: string;
    all: string;
    active: string;
    scheduled: string;
    expired: string;
  };
  giftCards: {
    subtitle: string;
    createBtn: string;
    redeemBtn: string;
    balanceLabel: string;
  };
  settings: {
    savedMsg: string;
    useBrandBoard: string;
    addZone: string;
    addPickup: string;
    pickupTitle: string;
  };
  integrations: {
    subtitle: string;
    liveMode: string;
    testMode: string;
    connectBtn: string;
    disconnectBtn: string;
    apiKeyPlaceholder: string;
  };
  common: {
    save: string;
    cancel: string;
    close: string;
    delete: string;
    edit: string;
    search: string;
    status: string;
    actions: string;
    amount: string;
    customer: string;
    empty: string;
    copied: string;
  };
}

export const CRM_S07_TRANSLATIONS: Record<Locale, CrmS07I18nBundle> = {
  'pt-BR': {
    tabs: {
      invoices: 'Faturas e Orçamentos',
      documents: 'Documentos e Contratos',
      orders: 'Pedidos',
      subscriptions: 'Assinaturas',
      payment_links: 'Links de Pagamento',
      transactions: 'Transações',
      products: 'Produtos',
      coupons: 'Cupons',
      gift_cards: 'Vales-Presente',
      settings: 'Configurações',
      integrations: 'Integrações',
    },
    settingsNav: {
      receipts: 'Recibos',
      payment_links: 'Links de Pagamento',
      miscellaneous_charges: 'Taxas Adicionais',
      subscriptions: 'Assinaturas',
      taxes: 'Impostos',
      shipping_origin: 'Origem de Envio',
      shipping_delivery: 'Frete e Retirada',
    },
    invoices: {
      gatewayBanner: 'Conecte pelo menos um gateway de pagamento para começar a receber pagamentos.',
      integrateBtn: 'Integrar Gateway',
      draftKpi: 'Fatura(s) em Rascunho',
      dueKpi: 'Fatura(s) a Vencer',
      receivedKpi: 'Fatura(s) Recebida(s)',
      overdueKpi: 'Fatura(s) Vencida(s)',
      newBtn: '+ Nova',
      exportCsv: 'Exportar CSV',
      allInvoices: 'Todas as Faturas',
      recurringInvoices: 'Recorrentes',
      estimates: 'Orçamentos',
      send: 'Enviar',
      recordPayment: 'Registrar Pagamento',
      convertToInvoice: 'Converter em Fatura',
      voidInvoice: 'Anular',
      duplicate: 'Duplicar',
      copyLink: 'Copiar Link',
    },
    documents: {
      subtitle: 'Gerencie propostas, orçamentos e contratos com assinatura eletrônica auditada (SHA-256).',
      newBtn: '+ Novo Documento',
      templatesTab: 'Modelos',
      allTab: 'Todos',
      sendBtn: 'Enviar p/ Assinatura',
      signBtn: 'Assinar',
      certLabel: 'Certificado SHA-256',
      statuses: {
        draft: 'Rascunho',
        waiting_for_others: 'Aguardando Assinatura',
        completed: 'Concluído',
        declined_void: 'Recusado/Anulado',
        archived: 'Arquivado',
      },
    },
    orders: {
      ordersTab: 'Pedidos',
      abandonedTab: 'Carrinhos Abandonados',
      fulfillBtn: 'Registrar Rastreio',
      refundBtn: 'Reembolsar',
      recoverBtn: 'Marcar Recuperado',
      trackingPlaceholder: 'Código de rastreio...',
    },
    subscriptions: {
      subtitle: 'Acompanhe assinaturas recorrentes criadas via checkout, funis e faturas.',
      addBtn: '+ Nova Assinatura',
      pauseBtn: 'Pausar',
      resumeBtn: 'Retomar',
      cancelBtn: 'Cancelar',
    },
    paymentLinks: {
      subtitle: 'Crie e gerencie links diretos de cobrança com preview ao vivo.',
      createBtn: 'Criar Link de Pagamento',
      toggleActive: 'Ativar/Desativar',
      previewTitle: 'Preview do Checkout',
    },
    transactions: {
      subtitle: 'Acompanhe todas as transações recebidas e estornos em um único lugar.',
      importCsv: 'Importar CSV',
      exportCsv: 'Exportar CSV',
      refundBtn: 'Estornar',
    },
    products: {
      productsTab: 'Produtos',
      collectionsTab: 'Coleções',
      inventoryTab: 'Inventário',
      createBtn: '+ Novo Produto',
      syncStoreBtn: 'Sincronizar Loja Turbo-Static',
      includeInStore: 'Incluir na Loja Online',
      syncedMsg: 'Catálogo sincronizado com Turbo-Static.',
    },
    coupons: {
      subtitle: 'Gerencie cupons de desconto percentuais ou fixos.',
      createBtn: 'Criar Cupom',
      generateCode: 'Gerar código',
      all: 'Todos',
      active: 'Ativos',
      scheduled: 'Agendados',
      expired: 'Expirados',
    },
    giftCards: {
      subtitle: 'Crie, distribua e resgate cartões-presente com código criptográfico.',
      createBtn: 'Criar Gift Card',
      redeemBtn: 'Resgatar Saldo',
      balanceLabel: 'Saldo Residual',
    },
    settings: {
      savedMsg: 'Configurações de pagamento salvas com sucesso.',
      useBrandBoard: 'Usar Brand Board',
      addZone: 'Adicionar Zona',
      addPickup: 'Adicionar Retirada',
      pickupTitle: 'Retirada na Loja',
    },
    integrations: {
      subtitle: 'Configure provedores globais, PIX/Boleto (Asaas e Mercado Pago) e métodos manuais.',
      liveMode: 'Live',
      testMode: 'Test / Sandbox',
      connectBtn: 'Salvar Credenciais',
      disconnectBtn: 'Desativar',
      apiKeyPlaceholder: 'Cole a chave secreta (cifrada com AES-256-GCM)...',
    },
    common: {
      save: 'Salvar',
      cancel: 'Cancelar',
      close: 'Fechar',
      delete: 'Excluir',
      edit: 'Editar',
      search: 'Buscar...',
      status: 'Status',
      actions: 'Ações',
      amount: 'Valor',
      customer: 'Cliente',
      empty: 'Nenhum registro encontrado.',
      copied: 'Copiado',
    },
  },
  es: {
    tabs: {
      invoices: 'Facturas y Presupuestos',
      documents: 'Documentos y Contratos',
      orders: 'Pedidos',
      subscriptions: 'Suscripciones',
      payment_links: 'Links de Pago',
      transactions: 'Transacciones',
      products: 'Productos',
      coupons: 'Cupones',
      gift_cards: 'Tarjetas de Regalo',
      settings: 'Configuración',
      integrations: 'Integraciones',
    },
    settingsNav: {
      receipts: 'Recibos',
      payment_links: 'Links de Pago',
      miscellaneous_charges: 'Cargos Adicionales',
      subscriptions: 'Suscripciones',
      taxes: 'Impuestos',
      shipping_origin: 'Origen de Envío',
      shipping_delivery: 'Envío y Retiro',
    },
    invoices: {
      gatewayBanner: 'Conecta al menos una pasarela de pago para empezar a recibir pagos.',
      integrateBtn: 'Integrar Pasarela',
      draftKpi: 'Factura(s) en Borrador',
      dueKpi: 'Factura(s) por Vencer',
      receivedKpi: 'Factura(s) Recibida(s)',
      overdueKpi: 'Factura(s) Vencida(s)',
      newBtn: '+ Nueva',
      exportCsv: 'Exportar CSV',
      allInvoices: 'Todas las Facturas',
      recurringInvoices: 'Recurrentes',
      estimates: 'Presupuestos',
      send: 'Enviar',
      recordPayment: 'Registrar Pago',
      convertToInvoice: 'Convertir en Factura',
      voidInvoice: 'Anular',
      duplicate: 'Duplicar',
      copyLink: 'Copiar Enlace',
    },
    documents: {
      subtitle: 'Gestiona propuestas y contratos con firma electrónica auditada (SHA-256).',
      newBtn: '+ Nuevo Documento',
      templatesTab: 'Plantillas',
      allTab: 'Todos',
      sendBtn: 'Enviar a Firma',
      signBtn: 'Firmar',
      certLabel: 'Certificado SHA-256',
      statuses: {
        draft: 'Borrador',
        waiting_for_others: 'Esperando Firma',
        completed: 'Completado',
        declined_void: 'Rechazado/Anulado',
        archived: 'Archivado',
      },
    },
    orders: {
      ordersTab: 'Pedidos',
      abandonedTab: 'Carritos Abandonados',
      fulfillBtn: 'Registrar Envío',
      refundBtn: 'Reembolsar',
      recoverBtn: 'Marcar Recuperado',
      trackingPlaceholder: 'Código de seguimiento...',
    },
    subscriptions: {
      subtitle: 'Controla suscripciones recurrentes creadas mediante embudos y facturas.',
      addBtn: '+ Nueva Suscripción',
      pauseBtn: 'Pausar',
      resumeBtn: 'Reanudar',
      cancelBtn: 'Cancelar',
    },
    paymentLinks: {
      subtitle: 'Crea y administra enlaces directos de cobro con vista previa en vivo.',
      createBtn: 'Crear Link de Pago',
      toggleActive: 'Activar/Desactivar',
      previewTitle: 'Vista Previa del Checkout',
    },
    transactions: {
      subtitle: 'Sigue todas las transacciones y reembolsos en un solo lugar.',
      importCsv: 'Importar CSV',
      exportCsv: 'Exportar CSV',
      refundBtn: 'Reembolsar',
    },
    products: {
      productsTab: 'Productos',
      collectionsTab: 'Colecciones',
      inventoryTab: 'Inventario',
      createBtn: '+ Nuevo Producto',
      syncStoreBtn: 'Sincronizar Tienda Turbo-Static',
      includeInStore: 'Incluir en Tienda Online',
      syncedMsg: 'Catálogo sincronizado con Turbo-Static.',
    },
    coupons: {
      subtitle: 'Administra cupones de descuento porcentuales o fijos.',
      createBtn: 'Crear Cupón',
      generateCode: 'Generar código',
      all: 'Todos',
      active: 'Activos',
      scheduled: 'Programados',
      expired: 'Expirados',
    },
    giftCards: {
      subtitle: 'Crea, distribuye y canjea tarjetas de regalo con código criptográfico.',
      createBtn: 'Crear Gift Card',
      redeemBtn: 'Canjear Saldo',
      balanceLabel: 'Saldo Restante',
    },
    settings: {
      savedMsg: 'Configuración de pagos guardada correctamente.',
      useBrandBoard: 'Usar Brand Board',
      addZone: 'Agregar Zona',
      addPickup: 'Agregar Retiro',
      pickupTitle: 'Retiro en Tienda',
    },
    integrations: {
      subtitle: 'Configura proveedores globales, Asaas, Mercado Pago y métodos manuales.',
      liveMode: 'Live',
      testMode: 'Test / Sandbox',
      connectBtn: 'Guardar Credenciales',
      disconnectBtn: 'Desactivar',
      apiKeyPlaceholder: 'Pega la clave secreta (cifrada con AES-256-GCM)...',
    },
    common: {
      save: 'Guardar',
      cancel: 'Cancelar',
      close: 'Cerrar',
      delete: 'Eliminar',
      edit: 'Editar',
      search: 'Buscar...',
      status: 'Estado',
      actions: 'Acciones',
      amount: 'Monto',
      customer: 'Cliente',
      empty: 'No se encontraron registros.',
      copied: 'Copiado',
    },
  },
  en: {
    tabs: {
      invoices: 'Invoices & Estimates',
      documents: 'Documents & Contracts',
      orders: 'Orders',
      subscriptions: 'Subscriptions',
      payment_links: 'Payment Links',
      transactions: 'Transactions',
      products: 'Products',
      coupons: 'Coupons',
      gift_cards: 'Gift Cards',
      settings: 'Settings',
      integrations: 'Integrations',
    },
    settingsNav: {
      receipts: 'Receipts',
      payment_links: 'Payment Links',
      miscellaneous_charges: 'Miscellaneous Charges',
      subscriptions: 'Subscriptions',
      taxes: 'Taxes',
      shipping_origin: 'Shipping Origin',
      shipping_delivery: 'Shipping & Delivery',
    },
    invoices: {
      gatewayBanner: 'Connect at least one payment gateway to start receiving payments.',
      integrateBtn: 'Integrate Payment Gateway',
      draftKpi: 'Invoice(s) in Draft',
      dueKpi: 'Invoice(s) in Due',
      receivedKpi: 'Invoice(s) received',
      overdueKpi: 'Invoice(s) Overdue',
      newBtn: '+ New',
      exportCsv: 'Export CSV',
      allInvoices: 'All Invoices',
      recurringInvoices: 'Recurring Invoices',
      estimates: 'Estimates',
      send: 'Send',
      recordPayment: 'Record Payment',
      convertToInvoice: 'Convert to Invoice',
      voidInvoice: 'Void',
      duplicate: 'Duplicate',
      copyLink: 'Copy Link',
    },
    documents: {
      subtitle: 'Manage and oversee all proposals, estimates and contracts with SHA-256 signatures.',
      newBtn: '+ New Document',
      templatesTab: 'Templates',
      allTab: 'All',
      sendBtn: 'Send for Signature',
      signBtn: 'Sign',
      certLabel: 'SHA-256 Certificate',
      statuses: {
        draft: 'Draft',
        waiting_for_others: 'Waiting for others',
        completed: 'Completed',
        declined_void: 'Declined/Void',
        archived: 'Archived',
      },
    },
    orders: {
      ordersTab: 'Orders',
      abandonedTab: 'Abandoned Checkouts',
      fulfillBtn: 'Fulfill Items',
      refundBtn: 'Refund',
      recoverBtn: 'Mark Recovered',
      trackingPlaceholder: 'Tracking number...',
    },
    subscriptions: {
      subtitle: 'Keep track of customer subscriptions created via order forms.',
      addBtn: '+ Add Subscription',
      pauseBtn: 'Pause',
      resumeBtn: 'Resume',
      cancelBtn: 'Cancel',
    },
    paymentLinks: {
      subtitle: 'Create and manage your Payment Links with live checkout preview.',
      createBtn: 'Create New Payment Link',
      toggleActive: 'Activate/Deactivate',
      previewTitle: 'Checkout Preview',
    },
    transactions: {
      subtitle: 'Track customer payments and refunds at a single place.',
      importCsv: 'Import as CSV',
      exportCsv: 'Export CSV',
      refundBtn: 'Refund',
    },
    products: {
      productsTab: 'Products',
      collectionsTab: 'Collections',
      inventoryTab: 'Inventory',
      createBtn: '+ New Product',
      syncStoreBtn: 'Sync Turbo-Static Store',
      includeInStore: 'Include in Online Store',
      syncedMsg: 'Catalog synced to Turbo-Static.',
    },
    coupons: {
      subtitle: 'Manage coupon discounts to increase conversion.',
      createBtn: 'Create Coupon',
      generateCode: 'Generate code',
      all: 'All',
      active: 'Active',
      scheduled: 'Scheduled',
      expired: 'Expired',
    },
    giftCards: {
      subtitle: 'Your all-in-one gift card hub for creation, distribution, and redemption.',
      createBtn: 'Create Gift Card',
      redeemBtn: 'Redeem Balance',
      balanceLabel: 'Remaining Balance',
    },
    settings: {
      savedMsg: 'Payment settings saved successfully.',
      useBrandBoard: 'Use Brand Board',
      addZone: 'Add Zone',
      addPickup: 'Add Pickup Location',
      pickupTitle: 'Pickup in Store',
    },
    integrations: {
      subtitle: 'Configure global providers, Asaas, Mercado Pago and manual payment methods.',
      liveMode: 'Live',
      testMode: 'Test / Sandbox',
      connectBtn: 'Save Credentials',
      disconnectBtn: 'Disable',
      apiKeyPlaceholder: 'Paste secret key (encrypted with AES-256-GCM)...',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      delete: 'Delete',
      edit: 'Edit',
      search: 'Search...',
      status: 'Status',
      actions: 'Actions',
      amount: 'Amount',
      customer: 'Customer',
      empty: 'No records found.',
      copied: 'Copied',
    },
  },
};

export function getCrmS07Translations(locale: string | undefined): CrmS07I18nBundle {
  if (locale === 'es' || locale === 'en' || locale === 'pt-BR') {
    return CRM_S07_TRANSLATIONS[locale];
  }
  const lower = String(locale || '').toLowerCase();
  if (lower.startsWith('es')) return CRM_S07_TRANSLATIONS.es;
  if (lower.startsWith('en')) return CRM_S07_TRANSLATIONS.en;
  return CRM_S07_TRANSLATIONS['pt-BR'];
}
