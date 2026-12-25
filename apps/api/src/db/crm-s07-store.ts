import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BillingInterval,
  CrmAbandonedCheckout,
  CrmCoupon,
  CrmDocumentContract,
  CrmGiftCard,
  CrmInvoice,
  CrmOrder,
  CrmPaymentIntegrationView,
  CrmPaymentLink,
  CrmPaymentsKpiSummary,
  CrmPaymentsSettings,
  CrmProduct,
  CrmProductCollection,
  CrmSubscription,
  CrmTransaction,
  DocumentBlock,
  DocumentStatus,
  FulfillmentStatus,
  InvoiceLineItem,
  InvoiceStatus,
  OrderSource,
  OrderStatus,
  PaymentGatewayProvider,
  ProductPriceOption,
  ProductVariant,
  SubscriptionStatus,
  TransactionStatus,
} from '@kore-base/shared';
import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import { encryptSecretAtRest, sanitizeCsvCell } from '../security/crypto-shield';

interface StoredPaymentIntegration {
  locationId: string;
  provider: PaymentGatewayProvider | 'manual';
  label: string;
  region: 'global' | 'latam_br' | 'manual';
  enabled: boolean;
  mode: 'test' | 'live';
  encryptedApiKey: string | null;
  maskedKey: string | null;
  methods: string[];
  manualInstructions: string;
  updatedAt: string;
}

interface S07State {
  invoices: CrmInvoice[];
  documents: CrmDocumentContract[];
  orders: CrmOrder[];
  abandonedCheckouts: CrmAbandonedCheckout[];
  subscriptions: CrmSubscription[];
  paymentLinks: CrmPaymentLink[];
  transactions: CrmTransaction[];
  products: CrmProduct[];
  collections: CrmProductCollection[];
  coupons: CrmCoupon[];
  giftCards: CrmGiftCard[];
  settings: CrmPaymentsSettings[];
  integrations: StoredPaymentIntegration[];
  seededLocations: string[];
}

const DATA_DIR = env.DATA_DIR;
const STORE_FILE = path.join(DATA_DIR, 'crm-s07-store.json');

function emptyState(): S07State {
  return {
    invoices: [],
    documents: [],
    orders: [],
    abandonedCheckouts: [],
    subscriptions: [],
    paymentLinks: [],
    transactions: [],
    products: [],
    collections: [],
    coupons: [],
    giftCards: [],
    settings: [],
    integrations: [],
    seededLocations: [],
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function makeHighEntropyCode(prefix: string): string {
  const chunk = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${chunk()}-${chunk()}-${chunk()}`;
}

export interface PublicInvoiceCheckoutSession {
  id: string;
  invoiceId: string;
  invoiceToken: string;
  amountCents: number;
  currency: string;
  method: string;
  status: 'pending_confirmation';
  createdAt: string;
  expiresAt: string;
}

export function neutralizeCsvCell(value: unknown): string {
  return sanitizeCsvCell(value);
}

export function toPublicInvoiceDto(inv: CrmInvoice) {
  return {
    id: inv.id,
    kind: inv.kind,
    number: inv.number,
    title: inv.title,
    contactName: inv.contactName,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    currency: inv.currency,
    items: inv.items,
    discountType: inv.discountType,
    discountValue: inv.discountValue,
    depositPct: inv.depositPct,
    notes: inv.notes,
    terms: inv.terms,
    amountCents: inv.amountCents,
    amountPaidCents: inv.amountPaidCents,
    status: inv.status,
    paidAt: inv.paidAt,
  };
}

export function toPublicDocumentDto(doc: CrmDocumentContract) {
  return {
    id: doc.id,
    title: doc.title,
    status: doc.status,
    valueCents: doc.valueCents,
    currency: doc.currency,
    blocks: doc.blocks,
    signers: doc.signers.map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role,
      order: s.order,
      signedAt: s.signedAt,
    })),
    sha256Hash: doc.sha256Hash,
    certificateIssuedAt: doc.certificateIssuedAt,
  };
}

export function toPublicPaymentLinkDto(link: CrmPaymentLink) {
  const { locationId: _loc, ...publicView } = link;
  return publicView;
}

export function computeInvoiceTotalCents(
  items: InvoiceLineItem[],
  discountType: 'percent' | 'fixed',
  discountValue: number
): number {
  let subtotal = 0;
  let tax = 0;
  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unit = Math.max(0, Math.round(Number(item.unitPriceCents) || 0));
    const line = Math.round(qty * unit);
    subtotal += line;
    const taxPct = Math.max(0, Number(item.taxPct) || 0);
    tax += Math.round((line * taxPct) / 100);
  }
  const discount =
    discountType === 'percent'
      ? Math.round((subtotal * Math.max(0, Math.min(100, discountValue || 0))) / 100)
      : Math.max(0, Math.round(discountValue || 0));
  return Math.max(0, subtotal - discount + tax);
}

function maskSecret(secret: string): string {
  const s = secret.trim();
  if (s.length <= 6) return '****';
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}

function computeSha256Hex(payload: string): string {
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

export class CrmS07Store {
  private readonly storeFile: string;
  private state: S07State = emptyState();
  private loaded = false;

  constructor(storeFile = STORE_FILE) {
    this.storeFile = storeFile;
  }

  private ensureLoaded(): void {
    if (this.loaded) return;
    try {
      if (fs.existsSync(this.storeFile)) {
        const raw = fs.readFileSync(this.storeFile, 'utf8');
        const parsed = JSON.parse(raw) as Partial<S07State>;
        this.state = {
          invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
          documents: Array.isArray(parsed.documents) ? parsed.documents : [],
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          abandonedCheckouts: Array.isArray(parsed.abandonedCheckouts)
            ? parsed.abandonedCheckouts
            : [],
          subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
          paymentLinks: Array.isArray(parsed.paymentLinks) ? parsed.paymentLinks : [],
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
          products: Array.isArray(parsed.products) ? parsed.products : [],
          collections: Array.isArray(parsed.collections) ? parsed.collections : [],
          coupons: Array.isArray(parsed.coupons) ? parsed.coupons : [],
          giftCards: Array.isArray(parsed.giftCards) ? parsed.giftCards : [],
          settings: Array.isArray(parsed.settings) ? parsed.settings : [],
          integrations: Array.isArray(parsed.integrations) ? parsed.integrations : [],
          seededLocations: Array.isArray(parsed.seededLocations) ? parsed.seededLocations : [],
        };
      }
    } catch {
      this.state = emptyState();
    } finally {
      this.loaded = true;
    }
  }

  public async initializeFromPostgres() {
    // SEC-06 (Crit-2): Load local disk state before calling PG coordinator so local_json mode
    // never drops persisted invoices/contracts/orders by prematurely setting loaded=true.
    this.ensureLoaded();
    const result = await pgModulePersistence.initializeStore<S07State>({
      storeKey: 'crm_s07',
      legacyFilePath: this.storeFile,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        abandonedCheckouts: Array.isArray(parsed.abandonedCheckouts)
          ? parsed.abandonedCheckouts
          : [],
        subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
        paymentLinks: Array.isArray(parsed.paymentLinks) ? parsed.paymentLinks : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        products: Array.isArray(parsed.products) ? parsed.products : [],
        collections: Array.isArray(parsed.collections) ? parsed.collections : [],
        coupons: Array.isArray(parsed.coupons) ? parsed.coupons : [],
        giftCards: Array.isArray(parsed.giftCards) ? parsed.giftCards : [],
        settings: Array.isArray(parsed.settings) ? parsed.settings : [],
        integrations: Array.isArray(parsed.integrations) ? parsed.integrations : [],
        seededLocations: Array.isArray(parsed.seededLocations) ? parsed.seededLocations : [],
      }),
    });
    this.loaded = true;
    return result;
  }

  public async flushToPostgres(): Promise<boolean> {
    if (!this.loaded) return false;
    return pgModulePersistence.flushNow('crm_s07', this.state);
  }

  public flushSync(): void {
    if (!this.loaded) return;
    if (!pgDriver.isActive()) {
      try {
        const dir = path.dirname(this.storeFile);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        const tmp = `${this.storeFile}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
        fs.renameSync(tmp, this.storeFile);
      } catch {
        // ignore disk errors in constrained environments
      }
    }
    pgModulePersistence.scheduleSave('crm_s07', this.state);
  }

  public resetForTest(clearDisk = false): void {
    this.state = emptyState();
    this.loaded = true;
    if (clearDisk && fs.existsSync(this.storeFile)) {
      try {
        fs.unlinkSync(this.storeFile);
      } catch {
        // ignore
      }
    }
  }

  private ensureSeeded(locationId: string): void {
    this.ensureLoaded();
    if (this.state.seededLocations.includes(locationId)) return;
    this.state.seededLocations.push(locationId);

    const now = Date.now();
    const isoDay = (daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString();
    const dateOnly = (daysOffset: number) =>
      new Date(now + daysOffset * 86_400_000).toISOString().slice(0, 10);

    const prod1 = makeId('prd');
    const prod2 = makeId('prd');
    this.state.collections.push(
      {
        id: makeId('col'),
        locationId,
        name: 'Core Plans',
        slug: 'core-plans',
        productCount: 1,
        createdAt: isoDay(20),
      },
      {
        id: makeId('col'),
        locationId,
        name: 'Digital Add-ons',
        slug: 'digital-add-ons',
        productCount: 1,
        createdAt: isoDay(18),
      }
    );

    this.state.products.push(
      {
        id: prod1,
        locationId,
        title: 'Growth Retainer Plan',
        description: 'Monthly omnichannel CRM, funnels and AI automation package.',
        collection: 'Core Plans',
        mediaUrl: '',
        includeInOnlineStore: true,
        taxCategory: 'digital_service',
        statementDescriptor: 'CRM GROWTH',
        prices: [
          {
            id: makeId('prc'),
            label: 'Monthly',
            billingInterval: 'monthly',
            amountCents: 149000,
            compareAtCents: 199000,
            currency: 'USD',
            trialDays: 7,
            setupFeeCents: 0,
            membershipOffer: 'VIP Onboarding Course',
          },
          {
            id: makeId('prc'),
            label: 'Annual',
            billingInterval: 'yearly',
            amountCents: 1490000,
            currency: 'USD',
          },
        ],
        variants: [
          {
            id: makeId('var'),
            name: 'Standard (1 Location)',
            sku: 'GRW-STD-01',
            priceCents: 149000,
            stock: 99,
            trackInventory: false,
            continueWhenOutOfStock: true,
            weightGrams: 0,
          },
          {
            id: makeId('var'),
            name: 'Scale (5 Locations)',
            sku: 'GRW-SCL-05',
            priceCents: 299000,
            stock: 25,
            trackInventory: true,
            continueWhenOutOfStock: false,
            weightGrams: 0,
          },
        ],
        syncedToTurboStaticAt: isoDay(2),
        createdAt: isoDay(20),
        updatedAt: isoDay(2),
      },
      {
        id: prod2,
        locationId,
        title: 'Conversion Audit Workshop',
        description: 'One-time live audit of funnel, ads and follow-up sequence.',
        collection: 'Digital Add-ons',
        mediaUrl: '',
        includeInOnlineStore: true,
        taxCategory: 'consulting',
        statementDescriptor: 'CRM AUDIT',
        prices: [
          {
            id: makeId('prc'),
            label: 'One-time',
            billingInterval: 'one_time',
            amountCents: 49000,
            currency: 'USD',
          },
        ],
        variants: [
          {
            id: makeId('var'),
            name: 'Live 90m Session',
            sku: 'AUD-90M',
            priceCents: 49000,
            stock: 12,
            trackInventory: true,
            continueWhenOutOfStock: false,
            weightGrams: 0,
          },
        ],
        syncedToTurboStaticAt: null,
        createdAt: isoDay(15),
        updatedAt: isoDay(5),
      }
    );

    this.state.invoices.push(
      {
        id: makeId('inv'),
        locationId,
        kind: 'invoice',
        number: 'INV-1001',
        title: 'Q4 Growth Retainer',
        contactId: 'cnt_seed_camila',
        contactName: 'Camila Duarte',
        contactEmail: 'camila@example.com',
        issueDate: dateOnly(-5),
        dueDate: dateOnly(10),
        currency: 'USD',
        items: [
          {
            id: makeId('li'),
            productId: prod1,
            name: 'Growth Retainer Plan',
            quantity: 1,
            unitPriceCents: 149000,
            taxPct: 0,
          },
        ],
        discountType: 'percent',
        discountValue: 0,
        depositPct: 0,
        notes: 'Thank you for partnering with us.',
        terms: 'Net 15',
        autoReminders: true,
        amountCents: 149000,
        amountPaidCents: 0,
        status: 'sent',
        publicToken: `inv_${crypto.randomBytes(16).toString('hex')}`,
        paidAt: null,
        createdAt: isoDay(5),
        updatedAt: isoDay(5),
      },
      {
        id: makeId('inv'),
        locationId,
        kind: 'invoice',
        number: 'INV-1002',
        title: 'Conversion Audit Workshop',
        contactId: 'cnt_seed_taylor',
        contactName: 'Taylor Reynolds',
        contactEmail: 'taylor.reynolds@example.com',
        issueDate: dateOnly(-12),
        dueDate: dateOnly(-2),
        currency: 'USD',
        items: [
          {
            id: makeId('li'),
            productId: prod2,
            name: 'Conversion Audit Workshop',
            quantity: 1,
            unitPriceCents: 49000,
            taxPct: 0,
          },
        ],
        discountType: 'fixed',
        discountValue: 0,
        depositPct: 0,
        notes: '',
        terms: 'Due upon receipt',
        autoReminders: true,
        amountCents: 49000,
        amountPaidCents: 49000,
        status: 'paid',
        publicToken: `inv_${crypto.randomBytes(16).toString('hex')}`,
        paidAt: isoDay(10),
        createdAt: isoDay(12),
        updatedAt: isoDay(10),
      },
      {
        id: makeId('inv'),
        locationId,
        kind: 'estimate',
        number: 'EST-2001',
        title: 'Annual Scale Proposal',
        contactId: 'cnt_seed_jordan',
        contactName: 'Jordan Mendes',
        contactEmail: 'jordan.mendes@example.com',
        issueDate: dateOnly(-1),
        dueDate: dateOnly(14),
        currency: 'USD',
        items: [
          {
            id: makeId('li'),
            name: 'Scale Setup & Migration',
            quantity: 1,
            unitPriceCents: 250000,
            taxPct: 0,
          },
        ],
        discountType: 'percent',
        discountValue: 10,
        depositPct: 50,
        notes: 'Valid for 15 days.',
        terms: '50% deposit upon approval.',
        autoReminders: false,
        amountCents: 225000,
        amountPaidCents: 0,
        status: 'draft',
        publicToken: `est_${crypto.randomBytes(16).toString('hex')}`,
        paidAt: null,
        createdAt: isoDay(1),
        updatedAt: isoDay(1),
      }
    );

    const doc2Id = makeId('doc');
    const doc2Hash = computeSha256Hex(`${doc2Id}|MSA Enterprise|Taylor Reynolds|2026-12-20T12:00:00Z`);
    this.state.documents.push(
      {
        id: makeId('doc'),
        locationId,
        title: 'Growth Retainer Service Agreement',
        isTemplate: false,
        contactId: 'cnt_seed_camila',
        contactName: 'Camila Duarte',
        contactEmail: 'camila@example.com',
        status: 'waiting_for_others',
        valueCents: 149000,
        currency: 'USD',
        blocks: [
          {
            id: makeId('blk'),
            type: 'text',
            label: 'Scope of Services',
            content: 'Implementation of omnichannel CRM, funnels, booking calendars and automations.',
          },
          {
            id: makeId('blk'),
            type: 'product_list',
            label: 'Growth Retainer Plan',
            content: 'Monthly recurring fee',
            priceCents: 149000,
          },
          {
            id: makeId('blk'),
            type: 'signature',
            label: 'Client Signature',
            content: '',
            required: true,
          },
        ],
        signers: [
          {
            id: makeId('sgn'),
            name: 'Camila Duarte',
            email: 'camila@example.com',
            role: 'primary',
            order: 1,
            signedAt: null,
          },
        ],
        publicToken: `doc_${crypto.randomBytes(16).toString('hex')}`,
        sha256Hash: null,
        certificateIssuedAt: null,
        createdAt: isoDay(3),
        updatedAt: isoDay(2),
      },
      {
        id: doc2Id,
        locationId,
        title: 'MSA Enterprise Contract',
        isTemplate: false,
        contactId: 'cnt_seed_taylor',
        contactName: 'Taylor Reynolds',
        contactEmail: 'taylor.reynolds@example.com',
        status: 'completed',
        valueCents: 49000,
        currency: 'USD',
        blocks: [
          {
            id: makeId('blk'),
            type: 'text',
            label: 'Agreement Summary',
            content: 'Conversion audit workshop terms and confidentiality clause.',
          },
          {
            id: makeId('blk'),
            type: 'signature',
            label: 'Client Signature',
            content: 'Taylor Reynolds',
            required: true,
          },
        ],
        signers: [
          {
            id: makeId('sgn'),
            name: 'Taylor Reynolds',
            email: 'taylor.reynolds@example.com',
            role: 'primary',
            order: 1,
            signedAt: isoDay(4),
            signatureText: 'Taylor Reynolds',
            ipAddress: '127.0.0.1',
          },
        ],
        publicToken: `doc_${crypto.randomBytes(16).toString('hex')}`,
        sha256Hash: doc2Hash,
        certificateIssuedAt: isoDay(4),
        createdAt: isoDay(6),
        updatedAt: isoDay(4),
      },
      {
        id: makeId('doc'),
        locationId,
        title: 'Standard Agency Proposal Template',
        isTemplate: true,
        contactId: '',
        contactName: '',
        contactEmail: '',
        status: 'draft',
        valueCents: 0,
        currency: 'USD',
        blocks: [
          {
            id: makeId('blk'),
            type: 'text',
            label: 'Executive Summary',
            content: 'Reusable proposal template for incoming leads.',
          },
          {
            id: makeId('blk'),
            type: 'signature',
            label: 'Acceptance Signature',
            content: '',
            required: true,
          },
        ],
        signers: [],
        publicToken: `tpl_${crypto.randomBytes(16).toString('hex')}`,
        sha256Hash: null,
        certificateIssuedAt: null,
        createdAt: isoDay(15),
        updatedAt: isoDay(15),
      }
    );

    const ord1 = makeId('ord');
    this.state.orders.push(
      {
        id: ord1,
        locationId,
        orderNumber: 'ORD-5001',
        contactId: 'cnt_seed_taylor',
        contactName: 'Taylor Reynolds',
        contactEmail: 'taylor.reynolds@example.com',
        source: 'store',
        status: 'completed',
        fulfillmentStatus: 'fulfilled',
        trackingCode: 'TRK-998811',
        items: [
          { name: 'Conversion Audit Workshop', quantity: 1, unitPriceCents: 49000, kind: 'main' },
        ],
        subtotalCents: 49000,
        taxCents: 0,
        shippingCents: 0,
        totalCents: 49000,
        currency: 'USD',
        shippingAddress: 'Digital Delivery',
        createdAt: isoDay(8),
        updatedAt: isoDay(7),
      },
      {
        id: makeId('ord'),
        locationId,
        orderNumber: 'ORD-5002',
        contactId: 'cnt_seed_lucas',
        contactName: 'Lucas Silva',
        contactEmail: 'lucas@example.com',
        source: 'funnel',
        status: 'completed',
        fulfillmentStatus: 'unfulfilled',
        trackingCode: null,
        items: [
          { name: 'Growth Retainer Plan', quantity: 1, unitPriceCents: 149000, kind: 'main' },
          { name: 'Priority Setup Bump', quantity: 1, unitPriceCents: 19900, kind: 'order_bump' },
        ],
        subtotalCents: 168900,
        taxCents: 0,
        shippingCents: 0,
        totalCents: 168900,
        currency: 'USD',
        shippingAddress: 'Sao Paulo, BR',
        createdAt: isoDay(2),
        updatedAt: isoDay(2),
      }
    );

    this.state.abandonedCheckouts.push({
      id: makeId('abd'),
      locationId,
      contactName: 'Jordan Mendes',
      contactEmail: 'jordan.mendes@example.com',
      contactPhone: '+5511999990022',
      source: 'funnel',
      cartValueCents: 149000,
      currency: 'USD',
      itemsSummary: 'Growth Retainer Plan (Step 1 captured)',
      recovered: false,
      capturedAt: isoDay(1),
    });

    this.state.subscriptions.push({
      id: makeId('sub'),
      locationId,
      provider: 'stripe',
      customerName: 'Lucas Silva',
      customerEmail: 'lucas@example.com',
      source: 'funnel',
      planName: 'Growth Retainer Plan',
      amountCents: 149000,
      currency: 'USD',
      interval: 'monthly',
      status: 'active',
      nextBillingDate: dateOnly(28),
      createdAt: isoDay(2),
      updatedAt: isoDay(2),
    });

    this.state.paymentLinks.push({
      id: makeId('lnk'),
      locationId,
      name: 'Discovery Audit Fast Checkout',
      slug: `audit-${locationId.slice(-4).replace(/[^a-zA-Z0-9]/g, 'x')}`,
      status: 'active',
      productIds: [prod2],
      priceCents: 49000,
      currency: 'USD',
      ctaLabel: 'Pay',
      allowQuantity: true,
      collectAddress: false,
      requirePhone: true,
      allowCoupon: true,
      redirectUrl: '',
      successMessage: 'Thank you! Your audit session is confirmed.',
      createdAt: isoDay(10),
      updatedAt: isoDay(10),
    });

    this.state.transactions.push(
      {
        id: makeId('txn'),
        locationId,
        orderId: ord1,
        customerName: 'Taylor Reynolds',
        customerEmail: 'taylor.reynolds@example.com',
        provider: 'stripe',
        method: 'card',
        source: 'store',
        amountCents: 49000,
        currency: 'USD',
        status: 'succeeded',
        receiptNumber: 'REC-1001',
        transactionDate: isoDay(8),
      },
      {
        id: makeId('txn'),
        locationId,
        customerName: 'Lucas Silva',
        customerEmail: 'lucas@example.com',
        provider: 'stripe',
        method: 'card',
        source: 'funnel',
        amountCents: 168900,
        currency: 'USD',
        status: 'succeeded',
        receiptNumber: 'REC-1002',
        transactionDate: isoDay(2),
      }
    );

    this.state.coupons.push({
      id: makeId('cpn'),
      locationId,
      name: 'Launch 20% Off',
      code: 'LAUNCH20',
      discountType: 'percent',
      discountValue: 20,
      startDate: dateOnly(-5),
      endDate: dateOnly(30),
      maxRedemptions: 100,
      limitOnePerCustomer: true,
      applyToRecurring: false,
      productScope: 'all',
      redemptionCount: 7,
      status: 'active',
      createdAt: isoDay(5),
    });

    this.state.giftCards.push({
      id: makeId('gc'),
      locationId,
      name: 'VIP Onboarding Credit $100',
      code: makeHighEntropyCode('GC'),
      recipientEmail: 'vip@example.com',
      initialAmountCents: 10000,
      balanceCents: 10000,
      currency: 'USD',
      expiresAt: dateOnly(180),
      scheduledSendAt: null,
      status: 'active',
      redemptions: [],
      createdAt: isoDay(4),
    });

    this.state.settings.push({
      locationId,
      receipts: {
        enabled: true,
        title: 'RECEIPT',
        prefix: 'REC-',
        nextNumber: 1003,
        fromName: 'Billing Team',
        fromEmail: 'billing@crm.local',
        subject: 'Your payment receipt',
        templateName: 'Default',
        notes: 'Thank you for your business.',
      },
      paymentLinks: {
        theme: 'light',
        backgroundColor: '#FFFFFF',
        buttonColor: '#155EEF',
        useBrandBoard: true,
        customTerms: 'By completing payment you agree to our Terms of Service.',
      },
      miscellaneousCharges: {
        enabled: false,
        label: 'Processing Fee',
        percentFee: 2.9,
        fixedFeeCents: 30,
      },
      subscriptions: {
        retryCount: 3,
        retryIntervalDays: 3,
        finalFailureAction: 'mark_unpaid',
        autoCreateInvoiceOnFailure: true,
      },
      taxes: {
        taxId: '',
        defaultRatePct: 0,
        pricesIncludeTax: false,
        regions: [{ region: 'US-FL', ratePct: 6 }],
      },
      shippingOrigin: {
        businessName: 'CRM Alto Nivel HQ',
        phone: '+15550001122',
        email: 'shipping@crm.local',
        street1: '100 Main Street',
        street2: 'Suite 400',
        country: 'US',
        state: 'FL',
        city: 'Miami',
        zip: '33101',
      },
      shippingDelivery: {
        includeTaxesInSubtotal: false,
        blockIfNoMatch: false,
        zones: [
          {
            id: makeId('zn'),
            name: 'Domestic Standard',
            regions: 'US, BR',
            rateCents: 1500,
            minOrderCents: 0,
          },
        ],
        pickupLocations: [
          {
            id: makeId('pk'),
            name: 'Main Office Pickup',
            address: '100 Main Street, Miami, FL',
            prepTimeLabel: 'Ready in 2 hours',
            instructions: 'Bring photo ID to front desk.',
          },
        ],
      },
      updatedAt: new Date().toISOString(),
    });

    const seedIntegrations: Array<{
      provider: PaymentGatewayProvider | 'manual';
      label: string;
      region: 'global' | 'latam_br' | 'manual';
      methods: string[];
      enabled: boolean;
      manualInstructions?: string;
    }> = [
      { provider: 'stripe', label: 'Stripe', region: 'global', methods: ['Card', 'Apple Pay', 'Google Pay', 'PIX/Boleto'], enabled: false },
      { provider: 'paypal', label: 'PayPal', region: 'global', methods: ['PayPal', 'Venmo', 'Card'], enabled: false },
      { provider: 'authorize_net', label: 'Authorize.net', region: 'global', methods: ['Card', 'ACH'], enabled: false },
      { provider: 'nmi', label: 'NMI', region: 'global', methods: ['Card'], enabled: false },
      { provider: 'square', label: 'Square', region: 'global', methods: ['Card', 'In-Person'], enabled: false },
      { provider: 'asaas', label: 'Asaas (Brasil)', region: 'latam_br', methods: ['PIX QR Code', 'Boleto', 'Card'], enabled: false },
      { provider: 'mercado_pago', label: 'Mercado Pago', region: 'latam_br', methods: ['PIX', 'Card', 'Boleto'], enabled: false },
      {
        provider: 'manual',
        label: 'Manual / PIX Transfer',
        region: 'manual',
        methods: ['Cash on Delivery', 'Bank Transfer', 'Manual PIX'],
        enabled: false,
        manualInstructions: 'Share payment confirmation with our billing team.',
      },
    ];

    for (const def of seedIntegrations) {
      this.state.integrations.push({
        locationId,
        provider: def.provider,
        label: def.label,
        region: def.region,
        enabled: def.enabled,
        mode: 'test',
        encryptedApiKey: null,
        maskedKey: null,
        methods: def.methods,
        manualInstructions: def.manualInstructions || '',
        updatedAt: new Date().toISOString(),
      });
    }

    this.flushSync();
  }

  private nextReceiptNumber(locationId: string): string {
    const settings = this.getSettings(locationId);
    const code = `${settings.receipts.prefix}${settings.receipts.nextNumber}`;
    settings.receipts.nextNumber += 1;
    settings.updatedAt = new Date().toISOString();
    return code;
  }

  // ==========================================================================
  // INVOICES & ESTIMATES
  // ==========================================================================

  public listInvoices(
    locationId: string,
    filters: { kind?: string; status?: string; search?: string } = {}
  ): CrmInvoice[] {
    this.ensureSeeded(locationId);
    const q = (filters.search || '').trim().toLowerCase();
    return this.state.invoices
      .filter((i) => i.locationId === locationId)
      .filter((i) => (!filters.kind || filters.kind === 'all' ? true : i.kind === filters.kind))
      .filter((i) => (!filters.status || filters.status === 'all' ? true : i.status === filters.status))
      .filter((i) =>
        !q
          ? true
          : i.title.toLowerCase().includes(q) ||
            i.number.toLowerCase().includes(q) ||
            i.contactName.toLowerCase().includes(q) ||
            i.contactEmail.toLowerCase().includes(q)
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  public getInvoicesKpi(locationId: string): CrmPaymentsKpiSummary {
    this.ensureSeeded(locationId);
    const invs = this.state.invoices.filter((i) => i.locationId === locationId);
    const draft = invs.filter((i) => i.status === 'draft');
    const due = invs.filter((i) => i.status === 'sent' || i.status === 'partially_paid' || i.status === 'payment_processing');
    const received = invs.filter((i) => i.status === 'paid');
    const overdue = invs.filter((i) => i.status === 'overdue');
    const sum = (arr: CrmInvoice[]) => arr.reduce((acc, x) => acc + x.amountCents, 0);
    const hasActiveGateway = this.state.integrations.some(
      (g) => g.locationId === locationId && g.enabled
    );
    return {
      draftCount: draft.length,
      draftCents: sum(draft),
      dueCount: due.length,
      dueCents: sum(due),
      receivedCount: received.length,
      receivedCents: received.reduce((acc, x) => acc + (x.amountPaidCents || x.amountCents), 0),
      overdueCount: overdue.length,
      overdueCents: sum(overdue),
      hasActiveGateway,
    };
  }

  public createInvoice(
    locationId: string,
    input: {
      kind?: 'invoice' | 'recurring_invoice' | 'estimate';
      title: string;
      contactName: string;
      contactEmail?: string;
      issueDate?: string;
      dueDate?: string;
      currency?: string;
      items?: InvoiceLineItem[];
      discountType?: 'percent' | 'fixed';
      discountValue?: number;
      depositPct?: number;
      notes?: string;
      terms?: string;
      recurringFrequency?: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
      autoReminders?: boolean;
    }
  ): CrmInvoice {
    this.ensureSeeded(locationId);
    const kind = input.kind || 'invoice';
    const count = this.state.invoices.filter((i) => i.locationId === locationId).length + 1001;
    const prefix = kind === 'estimate' ? 'EST' : kind === 'recurring_invoice' ? 'RIN' : 'INV';
    const items: InvoiceLineItem[] = (input.items?.length ? input.items : [
      { id: makeId('li'), name: input.title, quantity: 1, unitPriceCents: 0, taxPct: 0 },
    ]).map((it) => ({ ...it, id: it.id || makeId('li') }));
    const discountType = input.discountType === 'fixed' ? 'fixed' : 'percent';
    const discountValue = Number(input.discountValue) || 0;
    const now = new Date().toISOString();
    const inv: CrmInvoice = {
      id: makeId('inv'),
      locationId,
      kind,
      number: `${prefix}-${count}`,
      title: input.title.trim(),
      contactId: makeId('cnt'),
      contactName: input.contactName.trim(),
      contactEmail: (input.contactEmail || '').trim(),
      issueDate: input.issueDate || now.slice(0, 10),
      dueDate: input.dueDate || new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
      currency: input.currency || 'USD',
      items,
      discountType,
      discountValue,
      depositPct: Math.max(0, Math.min(100, Number(input.depositPct) || 0)),
      notes: input.notes || '',
      terms: input.terms || '',
      recurringFrequency: kind === 'recurring_invoice' ? input.recurringFrequency || 'monthly' : undefined,
      autoReminders: Boolean(input.autoReminders),
      amountCents: computeInvoiceTotalCents(items, discountType, discountValue),
      amountPaidCents: 0,
      status: 'draft',
      publicToken: `${prefix.toLowerCase()}_${crypto.randomBytes(16).toString('hex')}`,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.invoices.unshift(inv);
    this.flushSync();
    return inv;
  }

  public updateInvoice(
    locationId: string,
    id: string,
    patch: Partial<CrmInvoice>
  ): CrmInvoice | null {
    this.ensureSeeded(locationId);
    const inv = this.state.invoices.find((i) => i.locationId === locationId && i.id === id);
    if (!inv) return null;
    if (typeof patch.title === 'string') inv.title = patch.title.trim();
    if (typeof patch.contactName === 'string') inv.contactName = patch.contactName.trim();
    if (typeof patch.contactEmail === 'string') inv.contactEmail = patch.contactEmail.trim();
    if (typeof patch.dueDate === 'string') inv.dueDate = patch.dueDate;
    if (typeof patch.notes === 'string') inv.notes = patch.notes;
    if (typeof patch.terms === 'string') inv.terms = patch.terms;
    if (Array.isArray(patch.items)) inv.items = patch.items;
    if (patch.discountType === 'percent' || patch.discountType === 'fixed') {
      inv.discountType = patch.discountType;
    }
    if (typeof patch.discountValue === 'number') inv.discountValue = patch.discountValue;
    if (patch.status) inv.status = patch.status as InvoiceStatus;
    inv.amountCents = computeInvoiceTotalCents(inv.items, inv.discountType, inv.discountValue);
    inv.updatedAt = new Date().toISOString();
    this.flushSync();
    return inv;
  }

  public recordInvoicePayment(
    locationId: string,
    id: string,
    amountCents?: number,
    method = 'manual'
  ): { invoice: CrmInvoice; transaction: CrmTransaction } | null {
    this.ensureSeeded(locationId);
    const inv = this.state.invoices.find((i) => i.locationId === locationId && i.id === id);
    if (!inv) return null;
    const pay = Math.max(1, Math.round(amountCents ?? (inv.amountCents - inv.amountPaidCents || inv.amountCents)));
    inv.amountPaidCents += pay;
    if (inv.amountPaidCents >= inv.amountCents) {
      inv.status = 'paid';
      inv.paidAt = new Date().toISOString();
    } else {
      inv.status = 'partially_paid';
    }
    inv.updatedAt = new Date().toISOString();

    const txn: CrmTransaction = {
      id: makeId('txn'),
      locationId,
      customerName: inv.contactName,
      customerEmail: inv.contactEmail,
      provider: method,
      method,
      source: 'invoice',
      amountCents: pay,
      currency: inv.currency,
      status: 'succeeded',
      receiptNumber: this.nextReceiptNumber(locationId),
      transactionDate: new Date().toISOString(),
    };
    this.state.transactions.unshift(txn);
    this.flushSync();
    return { invoice: inv, transaction: txn };
  }

  public convertEstimateToInvoice(locationId: string, id: string): CrmInvoice | null {
    this.ensureSeeded(locationId);
    const est = this.state.invoices.find((i) => i.locationId === locationId && i.id === id);
    if (!est) return null;
    const created = this.createInvoice(locationId, {
      kind: 'invoice',
      title: est.title,
      contactName: est.contactName,
      contactEmail: est.contactEmail,
      currency: est.currency,
      items: est.items.map((x) => ({ ...x, id: makeId('li') })),
      discountType: est.discountType,
      discountValue: est.discountValue,
      depositPct: est.depositPct,
      notes: est.notes,
      terms: est.terms,
      autoReminders: est.autoReminders,
    });
    return created;
  }

  public duplicateInvoice(locationId: string, id: string): CrmInvoice | null {
    this.ensureSeeded(locationId);
    const src = this.state.invoices.find((i) => i.locationId === locationId && i.id === id);
    if (!src) return null;
    return this.createInvoice(locationId, {
      kind: src.kind,
      title: `${src.title} (Copy)`,
      contactName: src.contactName,
      contactEmail: src.contactEmail,
      currency: src.currency,
      items: src.items.map((x) => ({ ...x, id: makeId('li') })),
      discountType: src.discountType,
      discountValue: src.discountValue,
      depositPct: src.depositPct,
      notes: src.notes,
      terms: src.terms,
    });
  }

  public deleteInvoice(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.invoices.findIndex((i) => i.locationId === locationId && i.id === id);
    if (idx === -1) return false;
    this.state.invoices.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public exportInvoicesCsv(locationId: string): string {
    const rows = this.listInvoices(locationId);
    const header = ['Number', 'Title', 'Customer', 'Email', 'Issue Date', 'Amount', 'Status'].join(',');
    const lines = rows.map((r) =>
      [
        neutralizeCsvCell(r.number),
        neutralizeCsvCell(r.title),
        neutralizeCsvCell(r.contactName),
        neutralizeCsvCell(r.contactEmail),
        neutralizeCsvCell(r.issueDate),
        neutralizeCsvCell((r.amountCents / 100).toFixed(2)),
        neutralizeCsvCell(r.status),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  }

  private pendingCheckoutSessions = new Map<string, PublicInvoiceCheckoutSession>();

  public getPublicInvoice(token: string): CrmInvoice | null {
    this.ensureLoaded();
    return this.state.invoices.find((i) => i.publicToken === token) ?? null;
  }

  /**
   * Public checkout initiation: creates a pending payment intent/checkout session
   * without prematurely marking the invoice as paid. Settlement requires either
   * authenticated staff recording or a verified HMAC gateway webhook callback.
   */
  public createPublicInvoiceCheckoutSession(
    token: string,
    method = 'card'
  ): { checkoutSession: PublicInvoiceCheckoutSession; invoice: CrmInvoice } | null {
    const inv = this.getPublicInvoice(token);
    if (!inv || inv.status === 'void' || inv.status === 'paid') return null;
    const remainingCents = Math.max(0, inv.amountCents - inv.amountPaidCents);
    if (remainingCents <= 0) return null;
    const now = Date.now();
    const session: PublicInvoiceCheckoutSession = {
      id: `chk_${crypto.randomBytes(16).toString('hex')}`,
      invoiceId: inv.id,
      invoiceToken: inv.publicToken,
      amountCents: remainingCents,
      currency: inv.currency,
      method: String(method || 'card').slice(0, 32),
      status: 'pending_confirmation',
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 30 * 60_000).toISOString(),
    };
    this.pendingCheckoutSessions.set(session.id, session);
    if (this.pendingCheckoutSessions.size > 5000) {
      const oldest = this.pendingCheckoutSessions.keys().next().value;
      if (oldest) this.pendingCheckoutSessions.delete(oldest);
    }
    return { checkoutSession: session, invoice: inv };
  }

  /**
   * Settles a public invoice exclusively after a signed gateway webhook confirms payment.
   */
  public confirmSignedInvoicePayment(params: {
    checkoutSessionId?: string;
    invoiceToken?: string;
    amountCents?: number;
    method?: string;
  }): { invoice: CrmInvoice; transaction: CrmTransaction } | null {
    let invoiceToken = params.invoiceToken?.trim() || '';
    let method = params.method || 'gateway';
    let sessionAmount: number | undefined;

    if (params.checkoutSessionId) {
      const session = this.pendingCheckoutSessions.get(params.checkoutSessionId.trim());
      if (!session) return null;
      if (Date.parse(session.expiresAt) < Date.now()) {
        this.pendingCheckoutSessions.delete(session.id);
        return null;
      }
      invoiceToken = session.invoiceToken;
      method = params.method || session.method;
      sessionAmount = session.amountCents;
      this.pendingCheckoutSessions.delete(session.id);
    }

    if (!invoiceToken) return null;
    const inv = this.getPublicInvoice(invoiceToken);
    if (!inv || inv.status === 'void' || inv.status === 'paid') return null;
    return this.recordInvoicePayment(
      inv.locationId,
      inv.id,
      typeof params.amountCents === 'number' && params.amountCents > 0
        ? params.amountCents
        : sessionAmount,
      method
    );
  }

  // ==========================================================================
  // DOCUMENTS & CONTRACTS (SHA-256 ELECTRONIC SIGNATURE)
  // ==========================================================================

  public listDocuments(
    locationId: string,
    filters: { status?: string; templatesOnly?: boolean; search?: string } = {}
  ): CrmDocumentContract[] {
    this.ensureSeeded(locationId);
    const q = (filters.search || '').trim().toLowerCase();
    return this.state.documents
      .filter((d) => d.locationId === locationId)
      .filter((d) => (filters.templatesOnly ? d.isTemplate : !d.isTemplate))
      .filter((d) => (!filters.status || filters.status === 'all' ? true : d.status === filters.status))
      .filter((d) =>
        !q
          ? true
          : d.title.toLowerCase().includes(q) || d.contactName.toLowerCase().includes(q)
      )
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  public createDocument(
    locationId: string,
    input: {
      title: string;
      isTemplate?: boolean;
      contactName?: string;
      contactEmail?: string;
      valueCents?: number;
      currency?: string;
      blocks?: DocumentBlock[];
    }
  ): CrmDocumentContract {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const doc: CrmDocumentContract = {
      id: makeId('doc'),
      locationId,
      title: input.title.trim(),
      isTemplate: Boolean(input.isTemplate),
      contactId: makeId('cnt'),
      contactName: (input.contactName || '').trim(),
      contactEmail: (input.contactEmail || '').trim(),
      status: 'draft',
      valueCents: Math.max(0, Math.round(Number(input.valueCents) || 0)),
      currency: input.currency || 'USD',
      blocks:
        input.blocks && input.blocks.length
          ? input.blocks
          : [
              { id: makeId('blk'), type: 'text', label: 'Proposal Terms', content: 'Project scope and deliverables.' },
              { id: makeId('blk'), type: 'signature', label: 'Signature', content: '', required: true },
            ],
      signers: input.contactEmail
        ? [
            {
              id: makeId('sgn'),
              name: input.contactName || input.contactEmail,
              email: input.contactEmail,
              role: 'primary',
              order: 1,
              signedAt: null,
            },
          ]
        : [],
      publicToken: `doc_${crypto.randomBytes(16).toString('hex')}`,
      sha256Hash: null,
      certificateIssuedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.documents.unshift(doc);
    this.flushSync();
    return doc;
  }

  public updateDocument(
    locationId: string,
    id: string,
    patch: Partial<
      Pick<CrmDocumentContract, 'title' | 'contactName' | 'contactEmail' | 'valueCents' | 'status' | 'blocks' | 'isTemplate'>
    >
  ): CrmDocumentContract | null {
    this.ensureSeeded(locationId);
    const doc = this.state.documents.find((d) => d.locationId === locationId && d.id === id);
    if (!doc) return null;
    // Once a document is completed and cryptographically sealed, prevent tampering with contract terms
    if (doc.status === 'completed' || doc.sha256Hash) {
      if (patch.status === 'archived') {
        doc.status = 'archived';
        doc.updatedAt = new Date().toISOString();
        this.flushSync();
      }
      return doc;
    }
    if (typeof patch.title === 'string' && patch.title.trim()) doc.title = patch.title.trim();
    if (typeof patch.contactName === 'string') doc.contactName = patch.contactName.trim();
    if (typeof patch.contactEmail === 'string') doc.contactEmail = patch.contactEmail.trim();
    if (typeof patch.valueCents === 'number') doc.valueCents = Math.max(0, Math.round(patch.valueCents));
    if (patch.status) doc.status = patch.status;
    if (typeof patch.isTemplate === 'boolean') doc.isTemplate = patch.isTemplate;
    if (Array.isArray(patch.blocks)) doc.blocks = patch.blocks;
    doc.updatedAt = new Date().toISOString();
    this.flushSync();
    return doc;
  }

  public deleteDocument(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.documents.findIndex((d) => d.locationId === locationId && d.id === id);
    if (idx === -1) return false;
    this.state.documents.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public updateDocumentStatus(
    locationId: string,
    id: string,
    status: DocumentStatus
  ): CrmDocumentContract | null {
    this.ensureSeeded(locationId);
    const doc = this.state.documents.find((d) => d.locationId === locationId && d.id === id);
    if (!doc) return null;
    if ((doc.status === 'completed' || doc.sha256Hash) && status !== 'archived') {
      return doc;
    }
    doc.status = status;
    doc.updatedAt = new Date().toISOString();
    this.flushSync();
    return doc;
  }

  public getPublicDocument(token: string): CrmDocumentContract | null {
    this.ensureLoaded();
    return this.state.documents.find((d) => d.publicToken === token) ?? null;
  }

  public signDocument(
    locationId: string,
    id: string,
    input: {
      signerName: string;
      signerEmail: string;
      signatureText: string;
      ipAddress?: string;
      allowUnassignedInternal?: boolean;
    }
  ): { ok: true; document: CrmDocumentContract } | { ok: false; status: number; error: string } {
    this.ensureSeeded(locationId);
    const doc = this.state.documents.find((d) => d.locationId === locationId && d.id === id);
    if (!doc) return { ok: false, status: 404, error: 'Document not found' };
    if (doc.isTemplate) {
      return { ok: false, status: 409, error: 'Templates cannot be signed directly' };
    }
    if (doc.status === 'completed' || doc.sha256Hash || doc.certificateIssuedAt) {
      return { ok: false, status: 409, error: 'Document is already completed and cryptographically sealed' };
    }
    const statusStr = String(doc.status);
    if (statusStr !== 'waiting_for_others' && statusStr !== 'sent') {
      return {
        ok: false,
        status: 409,
        error: 'Document is not open for signing (status must be waiting_for_others)',
      };
    }

    const now = new Date().toISOString();
    const ip = input.ipAddress || '127.0.0.1';
    const normalizedEmail = input.signerEmail.trim().toLowerCase();

    if (doc.signers.length === 0) {
      if (!input.allowUnassignedInternal) {
        return { ok: false, status: 403, error: 'No assigned signer matches this email' };
      }
      doc.signers.push({
        id: makeId('sgn'),
        name: input.signerName,
        email: input.signerEmail.trim(),
        role: 'primary',
        order: 1,
        signedAt: now,
        signatureText: input.signatureText,
        ipAddress: ip,
      });
    } else {
      const target = doc.signers.find((s) => s.email.trim().toLowerCase() === normalizedEmail);
      if (!target) {
        return { ok: false, status: 403, error: 'Signer email does not match any assigned signer' };
      }
      if (target.signedAt !== null) {
        return { ok: false, status: 409, error: 'Signer has already signed this document' };
      }
      target.name = input.signerName || target.name;
      target.signedAt = now;
      target.signatureText = input.signatureText;
      target.ipAddress = ip;
    }

    const sigBlock = doc.blocks.find((b) => b.type === 'signature');
    if (sigBlock) sigBlock.content = input.signatureText;

    const allSigned = doc.signers.every((s) => Boolean(s.signedAt));
    if (allSigned && !doc.sha256Hash && !doc.certificateIssuedAt) {
      const canonical = JSON.stringify({
        id: doc.id,
        title: doc.title,
        valueCents: doc.valueCents,
        signers: doc.signers.map((s) => ({
          email: s.email.toLowerCase(),
          signatureText: s.signatureText,
          signedAt: s.signedAt,
        })),
      });
      doc.sha256Hash = computeSha256Hex(canonical);
      doc.certificateIssuedAt = now;
      doc.status = 'completed';
    }
    doc.updatedAt = now;
    this.flushSync();
    return { ok: true, document: doc };
  }

  // ==========================================================================
  // ORDERS & ABANDONED CHECKOUTS (+ TURBO-STATIC WEBHOOKS)
  // ==========================================================================

  public listOrders(locationId: string): CrmOrder[] {
    this.ensureSeeded(locationId);
    return this.state.orders
      .filter((o) => o.locationId === locationId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  public listAbandonedCheckouts(locationId: string): CrmAbandonedCheckout[] {
    this.ensureSeeded(locationId);
    return this.state.abandonedCheckouts
      .filter((a) => a.locationId === locationId)
      .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt));
  }

  public updateOrder(
    locationId: string,
    id: string,
    patch: { status?: OrderStatus; fulfillmentStatus?: FulfillmentStatus; trackingCode?: string }
  ): CrmOrder | null {
    this.ensureSeeded(locationId);
    const order = this.state.orders.find((o) => o.locationId === locationId && o.id === id);
    if (!order) return null;
    if (patch.status) order.status = patch.status;
    if (patch.fulfillmentStatus) order.fulfillmentStatus = patch.fulfillmentStatus;
    if (typeof patch.trackingCode === 'string') {
      order.trackingCode = patch.trackingCode.trim() || null;
      if (order.trackingCode) order.fulfillmentStatus = 'fulfilled';
    }
    order.updatedAt = new Date().toISOString();
    this.flushSync();
    return order;
  }

  public deleteOrder(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.orders.findIndex((o) => o.locationId === locationId && o.id === id);
    if (idx === -1) return false;
    this.state.orders.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public markAbandonedRecovered(locationId: string, id: string): CrmAbandonedCheckout | null {
    this.ensureSeeded(locationId);
    const row = this.state.abandonedCheckouts.find(
      (a) => a.locationId === locationId && a.id === id
    );
    if (!row) return null;
    row.recovered = true;
    this.flushSync();
    return row;
  }

  public ingestTurboStaticCheckoutWebhook(
    locationId: string,
    eventType: 'checkout.step1_captured' | 'checkout.order_requested' | 'upsell.accepted',
    data: Record<string, unknown>
  ): void {
    if (!locationId) return;
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();

    if (eventType === 'checkout.step1_captured') {
      this.state.abandonedCheckouts.unshift({
        id: makeId('abd'),
        locationId,
        contactName: String(data.customer_name || data.name || 'Checkout Visitor').slice(0, 120),
        contactEmail: String(data.customer_email || data.email || '').slice(0, 120),
        contactPhone: String(data.customer_phone || data.phone || '').slice(0, 40),
        source: (data.source === 'store' ? 'store' : 'funnel') as OrderSource,
        cartValueCents: Math.max(0, Math.round(Number(data.cart_value_cents ?? data.amount_cents ?? 0))),
        currency: String(data.currency || 'USD'),
        itemsSummary: String(data.items_summary || 'Turbo-Static Checkout Step 1'),
        recovered: false,
        capturedAt: now,
      });
      this.flushSync();
      return;
    }

    if (eventType === 'checkout.order_requested') {
      const totalCents = Math.max(0, Math.round(Number(data.total_cents ?? data.amount_cents ?? 0)));
      const ordId = makeId('ord');
      const count = this.state.orders.filter((o) => o.locationId === locationId).length + 5001;
      const order: CrmOrder = {
        id: ordId,
        locationId,
        orderNumber: `ORD-${count}`,
        contactId: makeId('cnt'),
        contactName: String(data.customer_name || data.name || 'Online Customer').slice(0, 120),
        contactEmail: String(data.customer_email || data.email || '').slice(0, 120),
        source: (data.source === 'store' ? 'store' : 'funnel') as OrderSource,
        status: 'completed',
        fulfillmentStatus: 'unfulfilled',
        trackingCode: null,
        items: [
          {
            name: String(data.product_name || 'Turbo-Static Order'),
            quantity: Math.max(1, Number(data.quantity) || 1),
            unitPriceCents: totalCents,
            kind: 'main',
          },
        ],
        subtotalCents: totalCents,
        taxCents: 0,
        shippingCents: 0,
        totalCents,
        currency: String(data.currency || 'USD'),
        shippingAddress: String(data.shipping_address || 'Digital / Pending'),
        createdAt: now,
        updatedAt: now,
      };
      this.state.orders.unshift(order);
      this.state.transactions.unshift({
        id: makeId('txn'),
        locationId,
        orderId: ordId,
        customerName: order.contactName,
        customerEmail: order.contactEmail,
        provider: String(data.provider || 'turbo_static_checkout'),
        method: String(data.method || 'card'),
        source: order.source,
        amountCents: totalCents,
        currency: order.currency,
        status: 'succeeded',
        receiptNumber: this.nextReceiptNumber(locationId),
        transactionDate: now,
      });
      this.flushSync();
      return;
    }

    if (eventType === 'upsell.accepted') {
      const targetEmail = String(data.customer_email || data.email || '').toLowerCase();
      const order =
        (targetEmail
          ? this.state.orders.find(
              (o) => o.locationId === locationId && o.contactEmail.toLowerCase() === targetEmail
            )
          : undefined) || this.state.orders.find((o) => o.locationId === locationId);
      const upsellCents = Math.max(0, Math.round(Number(data.amount_cents ?? 0)));
      if (order) {
        order.items.push({
          name: String(data.upsell_name || '1-Click Upsell'),
          quantity: 1,
          unitPriceCents: upsellCents,
          kind: 'upsell',
        });
        order.subtotalCents += upsellCents;
        order.totalCents += upsellCents;
        order.updatedAt = now;
        this.flushSync();
      }
    }
  }

  // ==========================================================================
  // SUBSCRIPTIONS, PAYMENT LINKS, TRANSACTIONS
  // ==========================================================================

  public listSubscriptions(locationId: string): CrmSubscription[] {
    this.ensureSeeded(locationId);
    return this.state.subscriptions.filter((s) => s.locationId === locationId);
  }

  public createSubscription(
    locationId: string,
    input: {
      provider?: string;
      customerName: string;
      customerEmail?: string;
      planName: string;
      amountCents: number;
      currency?: string;
      interval?: BillingInterval;
    }
  ): CrmSubscription {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const sub: CrmSubscription = {
      id: makeId('sub'),
      locationId,
      provider: input.provider || 'stripe',
      customerName: input.customerName.trim(),
      customerEmail: (input.customerEmail || '').trim(),
      source: 'manual',
      planName: input.planName.trim(),
      amountCents: Math.max(0, Math.round(input.amountCents || 0)),
      currency: input.currency || 'USD',
      interval: input.interval || 'monthly',
      status: 'active',
      nextBillingDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    this.state.subscriptions.unshift(sub);
    this.flushSync();
    return sub;
  }

  public updateSubscription(
    locationId: string,
    id: string,
    patch: Partial<
      Pick<CrmSubscription, 'customerName' | 'customerEmail' | 'planName' | 'amountCents' | 'interval' | 'status' | 'nextBillingDate'>
    >
  ): CrmSubscription | null {
    this.ensureSeeded(locationId);
    const sub = this.state.subscriptions.find((s) => s.locationId === locationId && s.id === id);
    if (!sub) return null;
    if (typeof patch.customerName === 'string' && patch.customerName.trim()) {
      sub.customerName = patch.customerName.trim();
    }
    if (typeof patch.customerEmail === 'string') sub.customerEmail = patch.customerEmail.trim();
    if (typeof patch.planName === 'string' && patch.planName.trim()) {
      sub.planName = patch.planName.trim();
    }
    if (typeof patch.amountCents === 'number') {
      sub.amountCents = Math.max(0, Math.round(patch.amountCents));
    }
    if (patch.interval) sub.interval = patch.interval;
    if (patch.status) {
      sub.status = patch.status;
      if (patch.status === 'cancelled') sub.nextBillingDate = null;
    }
    if (patch.nextBillingDate !== undefined) sub.nextBillingDate = patch.nextBillingDate;
    sub.updatedAt = new Date().toISOString();
    this.flushSync();
    return sub;
  }

  public deleteSubscription(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.subscriptions.findIndex((s) => s.locationId === locationId && s.id === id);
    if (idx === -1) return false;
    this.state.subscriptions.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public updateSubscriptionStatus(
    locationId: string,
    id: string,
    status: SubscriptionStatus
  ): CrmSubscription | null {
    this.ensureSeeded(locationId);
    const sub = this.state.subscriptions.find((s) => s.locationId === locationId && s.id === id);
    if (!sub) return null;
    sub.status = status;
    if (status === 'cancelled') sub.nextBillingDate = null;
    sub.updatedAt = new Date().toISOString();
    this.flushSync();
    return sub;
  }

  public listPaymentLinks(locationId: string): CrmPaymentLink[] {
    this.ensureSeeded(locationId);
    return this.state.paymentLinks.filter((l) => l.locationId === locationId);
  }

  public createPaymentLink(
    locationId: string,
    input: {
      name: string;
      priceCents: number;
      currency?: string;
      ctaLabel?: 'Pay' | 'Book' | 'Donate' | 'Subscribe';
      allowQuantity?: boolean;
      collectAddress?: boolean;
      requirePhone?: boolean;
      allowCoupon?: boolean;
      redirectUrl?: string;
      successMessage?: string;
    }
  ): CrmPaymentLink {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const slugBase = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24);
    const link: CrmPaymentLink = {
      id: makeId('lnk'),
      locationId,
      name: input.name.trim(),
      slug: `${slugBase || 'pay'}-${crypto.randomBytes(16).toString('hex')}`,
      status: 'active',
      productIds: [],
      priceCents: Math.max(0, Math.round(input.priceCents || 0)),
      currency: input.currency || 'USD',
      ctaLabel: input.ctaLabel || 'Pay',
      allowQuantity: Boolean(input.allowQuantity),
      collectAddress: Boolean(input.collectAddress),
      requirePhone: Boolean(input.requirePhone),
      allowCoupon: input.allowCoupon ?? true,
      redirectUrl: input.redirectUrl || '',
      successMessage: input.successMessage || 'Payment completed successfully.',
      createdAt: now,
      updatedAt: now,
    };
    this.state.paymentLinks.unshift(link);
    this.flushSync();
    return link;
  }

  public updatePaymentLink(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmPaymentLink, 'name' | 'status' | 'priceCents' | 'ctaLabel'>>
  ): CrmPaymentLink | null {
    this.ensureSeeded(locationId);
    const link = this.state.paymentLinks.find((l) => l.locationId === locationId && l.id === id);
    if (!link) return null;
    if (typeof patch.name === 'string') link.name = patch.name.trim();
    if (patch.status === 'active' || patch.status === 'deactivated') link.status = patch.status;
    if (typeof patch.priceCents === 'number') link.priceCents = Math.max(0, Math.round(patch.priceCents));
    if (patch.ctaLabel) link.ctaLabel = patch.ctaLabel;
    link.updatedAt = new Date().toISOString();
    this.flushSync();
    return link;
  }

  public deletePaymentLink(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.paymentLinks.findIndex((l) => l.locationId === locationId && l.id === id);
    if (idx === -1) return false;
    this.state.paymentLinks.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public getPublicPaymentLink(slug: string): CrmPaymentLink | null {
    this.ensureLoaded();
    return this.state.paymentLinks.find((l) => l.slug === slug && l.status === 'active') ?? null;
  }

  public listTransactions(locationId: string): CrmTransaction[] {
    this.ensureSeeded(locationId);
    return this.state.transactions
      .filter((t) => t.locationId === locationId)
      .sort((a, b) => Date.parse(b.transactionDate) - Date.parse(a.transactionDate));
  }

  public refundTransaction(locationId: string, id: string): CrmTransaction | null {
    this.ensureSeeded(locationId);
    const txn = this.state.transactions.find((t) => t.locationId === locationId && t.id === id);
    if (!txn) return null;
    txn.status = 'refunded' as TransactionStatus;
    if (txn.orderId) {
      this.updateOrder(locationId, txn.orderId, { status: 'refunded' });
    }
    this.flushSync();
    return txn;
  }

  public exportTransactionsCsv(locationId: string): string {
    const rows = this.listTransactions(locationId);
    const header = ['Receipt', 'Customer', 'Provider', 'Source', 'Date', 'Amount', 'Status'].join(',');
    const lines = rows.map((r) =>
      [
        neutralizeCsvCell(r.receiptNumber),
        neutralizeCsvCell(r.customerName),
        neutralizeCsvCell(r.provider),
        neutralizeCsvCell(r.source),
        neutralizeCsvCell(r.transactionDate),
        neutralizeCsvCell((r.amountCents / 100).toFixed(2)),
        neutralizeCsvCell(r.status),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  }

  public importTransactions(
    locationId: string,
    rows: Array<{ customerName: string; customerEmail?: string; amountCents: number; provider?: string }>
  ): number {
    this.ensureSeeded(locationId);
    let added = 0;
    for (const r of rows) {
      if (!r.customerName) continue;
      this.state.transactions.unshift({
        id: makeId('txn'),
        locationId,
        customerName: String(r.customerName).slice(0, 120),
        customerEmail: String(r.customerEmail || '').slice(0, 120),
        provider: String(r.provider || 'csv_import'),
        method: 'import',
        source: 'csv',
        amountCents: Math.max(0, Math.round(Number(r.amountCents) || 0)),
        currency: 'USD',
        status: 'succeeded',
        receiptNumber: this.nextReceiptNumber(locationId),
        transactionDate: new Date().toISOString(),
      });
      added += 1;
    }
    this.flushSync();
    return added;
  }

  // ==========================================================================
  // PRODUCTS, COLLECTIONS & INVENTORY
  // ==========================================================================

  public listProducts(locationId: string): CrmProduct[] {
    this.ensureSeeded(locationId);
    return this.state.products
      .filter((p) => p.locationId === locationId)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  public listCollections(locationId: string): CrmProductCollection[] {
    this.ensureSeeded(locationId);
    const products = this.listProducts(locationId);
    return this.state.collections
      .filter((c) => c.locationId === locationId)
      .map((c) => ({
        ...c,
        productCount: products.filter((p) => p.collection === c.name).length,
      }));
  }

  public createCollection(locationId: string, name: string): CrmProductCollection {
    this.ensureSeeded(locationId);
    const col: CrmProductCollection = {
      id: makeId('col'),
      locationId,
      name: name.trim(),
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      productCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.state.collections.unshift(col);
    this.flushSync();
    return col;
  }

  public updateCollection(locationId: string, id: string, name: string): CrmProductCollection | null {
    this.ensureSeeded(locationId);
    const col = this.state.collections.find((c) => c.locationId === locationId && c.id === id);
    if (!col) return null;
    const oldName = col.name;
    const nextName = name.trim();
    if (!nextName) return col;
    col.name = nextName;
    col.slug = nextName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    for (const p of this.state.products) {
      if (p.locationId === locationId && p.collection === oldName) {
        p.collection = nextName;
      }
    }
    this.flushSync();
    return col;
  }

  public deleteCollection(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.collections.findIndex((c) => c.locationId === locationId && c.id === id);
    if (idx === -1) return false;
    const [removed] = this.state.collections.splice(idx, 1);
    for (const p of this.state.products) {
      if (p.locationId === locationId && p.collection === removed.name) {
        p.collection = '';
      }
    }
    this.flushSync();
    return true;
  }

  public updateProduct(
    locationId: string,
    id: string,
    patch: {
      title?: string;
      description?: string;
      collection?: string;
      includeInOnlineStore?: boolean;
      priceCents?: number;
      billingInterval?: BillingInterval;
      taxCategory?: string;
      statementDescriptor?: string;
      prices?: ProductPriceOption[];
      variants?: ProductVariant[];
    }
  ): CrmProduct | null {
    this.ensureSeeded(locationId);
    const p = this.state.products.find((x) => x.locationId === locationId && x.id === id);
    if (!p) return null;
    if (typeof patch.title === 'string' && patch.title.trim()) p.title = patch.title.trim();
    if (typeof patch.description === 'string') p.description = patch.description;
    if (typeof patch.collection === 'string') p.collection = patch.collection;
    if (typeof patch.includeInOnlineStore === 'boolean') {
      p.includeInOnlineStore = patch.includeInOnlineStore;
    }
    if (typeof patch.taxCategory === 'string') p.taxCategory = patch.taxCategory;
    if (typeof patch.statementDescriptor === 'string') {
      p.statementDescriptor = patch.statementDescriptor;
    }
    if (Array.isArray(patch.prices)) {
      p.prices = patch.prices;
    } else if (typeof patch.priceCents === 'number' && p.prices[0]) {
      p.prices[0].amountCents = Math.max(0, Math.round(patch.priceCents));
      if (patch.billingInterval) p.prices[0].billingInterval = patch.billingInterval;
    }
    if (Array.isArray(patch.variants)) {
      p.variants = patch.variants;
    } else if (typeof patch.priceCents === 'number' && p.variants[0]) {
      p.variants[0].priceCents = Math.max(0, Math.round(patch.priceCents));
    }
    p.updatedAt = new Date().toISOString();
    this.flushSync();
    return p;
  }

  public createProduct(
    locationId: string,
    input: {
      title: string;
      description?: string;
      collection?: string;
      includeInOnlineStore?: boolean;
      priceCents?: number;
      billingInterval?: BillingInterval;
      sku?: string;
      stock?: number;
      prices?: ProductPriceOption[];
      variants?: ProductVariant[];
    }
  ): CrmProduct {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const priceCents = Math.max(0, Math.round(input.priceCents ?? 0));
    const product: CrmProduct = {
      id: makeId('prd'),
      locationId,
      title: input.title.trim(),
      description: input.description || '',
      collection: input.collection || 'Core Plans',
      mediaUrl: '',
      includeInOnlineStore: input.includeInOnlineStore ?? true,
      taxCategory: 'digital_service',
      statementDescriptor: input.title.trim().slice(0, 18).toUpperCase(),
      prices:
        input.prices && input.prices.length
          ? input.prices
          : [
              {
                id: makeId('prc'),
                label: input.billingInterval === 'monthly' ? 'Monthly' : 'Standard',
                billingInterval: input.billingInterval || 'one_time',
                amountCents: priceCents,
                currency: 'USD',
              },
            ],
      variants:
        input.variants && input.variants.length
          ? input.variants
          : [
              {
                id: makeId('var'),
                name: 'Default',
                sku: input.sku || `SKU-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
                priceCents,
                stock: Math.max(0, Number(input.stock ?? 50)),
                trackInventory: true,
                continueWhenOutOfStock: false,
                weightGrams: 0,
              },
            ],
      syncedToTurboStaticAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.products.unshift(product);
    this.flushSync();
    return product;
  }

  public adjustVariantStock(
    locationId: string,
    productId: string,
    variantId: string,
    stock: number
  ): CrmProduct | null {
    this.ensureSeeded(locationId);
    const p = this.state.products.find((x) => x.locationId === locationId && x.id === productId);
    if (!p) return null;
    const v = p.variants.find((x) => x.id === variantId);
    if (!v) return null;
    v.stock = Math.max(0, Math.round(stock));
    p.updatedAt = new Date().toISOString();
    this.flushSync();
    return p;
  }

  public markProductsSynced(locationId: string): number {
    const now = new Date().toISOString();
    let count = 0;
    for (const p of this.state.products) {
      if (p.locationId === locationId && p.includeInOnlineStore) {
        p.syncedToTurboStaticAt = now;
        count += 1;
      }
    }
    this.flushSync();
    return count;
  }

  public deleteProduct(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.products.findIndex((p) => p.locationId === locationId && p.id === id);
    if (idx === -1) return false;
    this.state.products.splice(idx, 1);
    this.flushSync();
    return true;
  }

  // ==========================================================================
  // COUPONS & GIFT CARDS
  // ==========================================================================

  public listCoupons(locationId: string, status?: string): CrmCoupon[] {
    this.ensureSeeded(locationId);
    return this.state.coupons
      .filter((c) => c.locationId === locationId)
      .filter((c) => (!status || status === 'all' ? true : c.status === status));
  }

  public createCoupon(
    locationId: string,
    input: {
      name: string;
      code: string;
      discountType: 'percent' | 'fixed';
      discountValue: number;
      startDate?: string;
      endDate?: string | null;
      maxRedemptions?: number | null;
      limitOnePerCustomer?: boolean;
      applyToRecurring?: boolean;
    }
  ): CrmCoupon {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const start = input.startDate || now.slice(0, 10);
    const status: CrmCoupon['status'] =
      start > now.slice(0, 10)
        ? 'scheduled'
        : input.endDate && input.endDate < now.slice(0, 10)
          ? 'expired'
          : 'active';
    const coupon: CrmCoupon = {
      id: makeId('cpn'),
      locationId,
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      discountType: input.discountType === 'fixed' ? 'fixed' : 'percent',
      discountValue: Math.max(1, Number(input.discountValue) || 10),
      startDate: start,
      endDate: input.endDate ?? null,
      maxRedemptions: input.maxRedemptions ?? null,
      limitOnePerCustomer: Boolean(input.limitOnePerCustomer),
      applyToRecurring: Boolean(input.applyToRecurring),
      productScope: 'all',
      redemptionCount: 0,
      status,
      createdAt: now,
    };
    this.state.coupons.unshift(coupon);
    this.flushSync();
    return coupon;
  }

  public updateCoupon(
    locationId: string,
    id: string,
    patch: Partial<
      Pick<
        CrmCoupon,
        'name' | 'code' | 'discountType' | 'discountValue' | 'startDate' | 'endDate' | 'maxRedemptions' | 'limitOnePerCustomer' | 'applyToRecurring' | 'status'
      >
    >
  ): CrmCoupon | null {
    this.ensureSeeded(locationId);
    const coupon = this.state.coupons.find((c) => c.locationId === locationId && c.id === id);
    if (!coupon) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) coupon.name = patch.name.trim();
    if (typeof patch.code === 'string' && patch.code.trim()) {
      coupon.code = patch.code.trim().toUpperCase();
    }
    if (patch.discountType === 'fixed' || patch.discountType === 'percent') {
      coupon.discountType = patch.discountType;
    }
    if (typeof patch.discountValue === 'number') {
      coupon.discountValue = Math.max(1, Number(patch.discountValue));
    }
    if (typeof patch.startDate === 'string') coupon.startDate = patch.startDate;
    if (patch.endDate !== undefined) coupon.endDate = patch.endDate;
    if (patch.maxRedemptions !== undefined) coupon.maxRedemptions = patch.maxRedemptions;
    if (typeof patch.limitOnePerCustomer === 'boolean') {
      coupon.limitOnePerCustomer = patch.limitOnePerCustomer;
    }
    if (typeof patch.applyToRecurring === 'boolean') {
      coupon.applyToRecurring = patch.applyToRecurring;
    }
    if (patch.status) coupon.status = patch.status;
    this.flushSync();
    return coupon;
  }

  public deleteCoupon(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.coupons.findIndex((c) => c.locationId === locationId && c.id === id);
    if (idx === -1) return false;
    this.state.coupons.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listGiftCards(locationId: string): CrmGiftCard[] {
    this.ensureSeeded(locationId);
    return this.state.giftCards.filter((g) => g.locationId === locationId);
  }

  public createGiftCard(
    locationId: string,
    input: {
      name: string;
      recipientEmail: string;
      amountCents: number;
      currency?: string;
      expiresAt?: string | null;
      scheduledSendAt?: string | null;
    }
  ): CrmGiftCard {
    this.ensureSeeded(locationId);
    const cents = Math.max(100, Math.round(input.amountCents || 2500));
    const card: CrmGiftCard = {
      id: makeId('gc'),
      locationId,
      name: input.name.trim(),
      code: makeHighEntropyCode('GC'),
      recipientEmail: input.recipientEmail.trim(),
      initialAmountCents: cents,
      balanceCents: cents,
      currency: input.currency || 'USD',
      expiresAt: input.expiresAt ?? null,
      scheduledSendAt: input.scheduledSendAt ?? null,
      status: 'active',
      redemptions: [],
      createdAt: new Date().toISOString(),
    };
    this.state.giftCards.unshift(card);
    this.flushSync();
    return card;
  }

  public updateGiftCard(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmGiftCard, 'name' | 'recipientEmail' | 'balanceCents' | 'expiresAt' | 'status'>>
  ): CrmGiftCard | null {
    this.ensureSeeded(locationId);
    const card = this.state.giftCards.find((g) => g.locationId === locationId && g.id === id);
    if (!card) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) card.name = patch.name.trim();
    if (typeof patch.recipientEmail === 'string' && patch.recipientEmail.trim()) {
      card.recipientEmail = patch.recipientEmail.trim();
    }
    if (typeof patch.balanceCents === 'number') {
      card.balanceCents = Math.max(0, Math.round(patch.balanceCents));
      if (card.balanceCents === 0) card.status = 'depleted';
    }
    if (patch.expiresAt !== undefined) card.expiresAt = patch.expiresAt;
    if (patch.status) card.status = patch.status;
    this.flushSync();
    return card;
  }

  public deleteGiftCard(locationId: string, id: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.giftCards.findIndex((g) => g.locationId === locationId && g.id === id);
    if (idx === -1) return false;
    this.state.giftCards.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public redeemGiftCard(
    locationId: string,
    id: string,
    amountCents: number,
    note = 'Checkout redemption'
  ): CrmGiftCard | null {
    this.ensureSeeded(locationId);
    const card = this.state.giftCards.find((g) => g.locationId === locationId && g.id === id);
    if (!card || card.status !== 'active') return null;
    const redeem = Math.max(1, Math.round(amountCents || 0));
    if (redeem > card.balanceCents) return null;
    card.balanceCents -= redeem;
    card.redemptions.unshift({ amountCents: redeem, note, at: new Date().toISOString() });
    if (card.balanceCents === 0) card.status = 'depleted';
    this.flushSync();
    return card;
  }

  // ==========================================================================
  // SETTINGS (ALL 7 SECTIONS) & INTEGRATIONS (AES-256-GCM)
  // ==========================================================================

  public getSettings(locationId: string): CrmPaymentsSettings {
    this.ensureSeeded(locationId);
    return this.state.settings.find((s) => s.locationId === locationId)!;
  }

  public updateSettings(
    locationId: string,
    patch: Partial<CrmPaymentsSettings>
  ): CrmPaymentsSettings {
    const current = this.getSettings(locationId);
    if (patch.receipts) current.receipts = { ...current.receipts, ...patch.receipts };
    if (patch.paymentLinks) current.paymentLinks = { ...current.paymentLinks, ...patch.paymentLinks };
    if (patch.miscellaneousCharges) {
      current.miscellaneousCharges = {
        ...current.miscellaneousCharges,
        ...patch.miscellaneousCharges,
      };
    }
    if (patch.subscriptions) {
      current.subscriptions = { ...current.subscriptions, ...patch.subscriptions };
    }
    if (patch.taxes) current.taxes = { ...current.taxes, ...patch.taxes };
    if (patch.shippingOrigin) {
      current.shippingOrigin = { ...current.shippingOrigin, ...patch.shippingOrigin };
    }
    if (patch.shippingDelivery) {
      current.shippingDelivery = { ...current.shippingDelivery, ...patch.shippingDelivery };
    }
    current.updatedAt = new Date().toISOString();
    this.flushSync();
    return current;
  }

  public listIntegrations(locationId: string): CrmPaymentIntegrationView[] {
    this.ensureSeeded(locationId);
    return this.state.integrations
      .filter((i) => i.locationId === locationId)
      .map((i) => ({
        provider: i.provider,
        label: i.label,
        region: i.region,
        enabled: i.enabled,
        mode: i.mode,
        hasCredentials: Boolean(i.encryptedApiKey),
        maskedKey: i.maskedKey,
        methods: i.methods,
        manualInstructions: i.manualInstructions,
        updatedAt: i.updatedAt,
      }));
  }

  public updateIntegration(
    locationId: string,
    provider: PaymentGatewayProvider | 'manual',
    patch: {
      enabled?: boolean;
      mode?: 'test' | 'live';
      apiKey?: string;
      manualInstructions?: string;
    }
  ): CrmPaymentIntegrationView | null {
    this.ensureSeeded(locationId);
    const item = this.state.integrations.find(
      (i) => i.locationId === locationId && i.provider === provider
    );
    if (!item) return null;
    if (typeof patch.enabled === 'boolean') item.enabled = patch.enabled;
    if (patch.mode === 'test' || patch.mode === 'live') item.mode = patch.mode;
    if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
      item.encryptedApiKey = encryptSecretAtRest(
        patch.apiKey.trim(),
        env.ENCRYPTION_MASTER_KEY,
        'payments'
      );
      item.maskedKey = maskSecret(patch.apiKey);
    }
    if (typeof patch.manualInstructions === 'string') {
      item.manualInstructions = patch.manualInstructions;
    }
    item.updatedAt = new Date().toISOString();
    this.flushSync();
    return {
      provider: item.provider,
      label: item.label,
      region: item.region,
      enabled: item.enabled,
      mode: item.mode,
      hasCredentials: Boolean(item.encryptedApiKey),
      maskedKey: item.maskedKey,
      methods: item.methods,
      manualInstructions: item.manualInstructions,
      updatedAt: item.updatedAt,
    };
  }
}

export const crmS07Store = new CrmS07Store();
