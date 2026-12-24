import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
  DocumentStatus,
  Locale,
  PaymentsTabKey,
  getCrmS07Translations,
} from '@kore-base/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';
import {
  PaymentsCouponsTab,
  PaymentsGiftCardsTab,
  PaymentsIntegrationsTab,
  PaymentsProductsTab,
  PaymentsSettingsTab,
  formatMoney,
} from './PaymentsCatalogAndSettings';

interface PaymentsModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  activeSubPath: string;
  onNavigateSubPath: (subPath: string) => void;
}

function resolveTabFromPath(subPath: string): PaymentsTabKey {
  if (subPath.startsWith('/payments/proposals-estimates')) return 'documents';
  if (subPath.startsWith('/payments/v2/orders')) return 'orders';
  if (subPath.startsWith('/payments/v2/subscriptions')) return 'subscriptions';
  if (subPath.startsWith('/payments/v2/paymentlinks')) return 'payment_links';
  if (subPath.startsWith('/payments/v2/transactions')) return 'transactions';
  if (subPath.startsWith('/payments/products')) return 'products';
  if (subPath.startsWith('/payments/coupons')) return 'coupons';
  if (subPath.startsWith('/payments/gift-cards')) return 'gift_cards';
  if (subPath.startsWith('/payments/settings')) return 'settings';
  if (subPath.startsWith('/payments/integrations')) return 'integrations';
  return 'invoices';
}

export function PaymentsModuleView({
  token,
  locationId,
  locale,
  activeSubPath,
  onNavigateSubPath,
}: PaymentsModuleViewProps) {
  const t = getCrmS07Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const activeTab = useMemo(() => resolveTabFromPath(activeSubPath), [activeSubPath]);
  const base = `/api/v1/locations/${encodeURIComponent(locationId)}/payments`;

  const [invoices, setInvoices] = useState<CrmInvoice[]>([]);
  const [kpis, setKpis] = useState<CrmPaymentsKpiSummary>({
    draftCount: 0,
    draftCents: 0,
    dueCount: 0,
    dueCents: 0,
    receivedCount: 0,
    receivedCents: 0,
    overdueCount: 0,
    overdueCents: 0,
    hasActiveGateway: false,
  });
  const [documents, setDocuments] = useState<CrmDocumentContract[]>([]);
  const [docCounts, setDocCounts] = useState<Record<DocumentStatus, number>>({
    draft: 0,
    waiting_for_others: 0,
    completed: 0,
    declined_void: 0,
    archived: 0,
  });
  const [orders, setOrders] = useState<CrmOrder[]>([]);
  const [abandoned, setAbandoned] = useState<CrmAbandonedCheckout[]>([]);
  const [subscriptions, setSubscriptions] = useState<CrmSubscription[]>([]);
  const [paymentLinks, setPaymentLinks] = useState<CrmPaymentLink[]>([]);
  const [transactions, setTransactions] = useState<CrmTransaction[]>([]);
  const [products, setProducts] = useState<CrmProduct[]>([]);
  const [collections, setCollections] = useState<CrmProductCollection[]>([]);
  const [coupons, setCoupons] = useState<CrmCoupon[]>([]);
  const [giftCards, setGiftCards] = useState<CrmGiftCard[]>([]);
  const [settings, setSettings] = useState<CrmPaymentsSettings | null>(null);
  const [integrations, setIntegrations] = useState<CrmPaymentIntegrationView[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Invoices UI state
  const [invoiceKind, setInvoiceKind] = useState<'all' | 'invoice' | 'recurring_invoice' | 'estimate'>(() => {
    if (activeSubPath.includes('/recurring')) return 'recurring_invoice';
    if (activeSubPath.includes('/estimates')) return 'estimate';
    return 'all';
  });
  const [invSearch, setInvSearch] = useState('');
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [invForm, setInvForm] = useState({
    kind: 'invoice' as 'invoice' | 'recurring_invoice' | 'estimate',
    title: '',
    contactName: '',
    contactEmail: '',
    amountDollars: '500',
    dueDate: '',
    notes: '',
  });

  // Documents UI state
  const [docTemplatesOnly, setDocTemplatesOnly] = useState(activeSubPath.includes('/templates'));
  const [docStatusFilter, setDocStatusFilter] = useState<string>('all');
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [docForm, setDocForm] = useState({
    title: '',
    contactName: '',
    contactEmail: '',
    valueDollars: '1490',
    isTemplate: false,
  });
  const [signingDoc, setSigningDoc] = useState<CrmDocumentContract | null>(null);
  const [signForm, setSignForm] = useState({ signerName: '', signerEmail: '', signatureText: '' });

  // Orders UI state
  const [ordersSubTab, setOrdersSubTab] = useState<'orders' | 'abandoned'>('orders');
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});

  // Subscriptions UI state
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [subForm, setSubForm] = useState({
    customerName: '',
    customerEmail: '',
    planName: 'Growth Retainer Plan',
    amountDollars: '149',
    interval: 'monthly' as 'monthly' | 'quarterly' | 'yearly',
  });

  // Payment Links UI state
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [linkForm, setLinkForm] = useState({
    name: '',
    priceDollars: '99',
    ctaLabel: 'Pay' as 'Pay' | 'Book' | 'Donate' | 'Subscribe',
    allowCoupon: true,
    requirePhone: true,
  });
  const [selectedLink, setSelectedLink] = useState<CrmPaymentLink | null>(null);

  // Sync internal toggles when top-nav dropdown navigates subPath
  useEffect(() => {
    if (activeSubPath.includes('/payments/invoices/recurring')) setInvoiceKind('recurring_invoice');
    else if (activeSubPath.includes('/payments/estimates')) setInvoiceKind('estimate');
    else if (activeSubPath === '/payments/invoices') setInvoiceKind('all');
    if (activeSubPath.includes('/proposals-estimates/templates')) setDocTemplatesOnly(true);
    else if (activeSubPath === '/payments/proposals-estimates') setDocTemplatesOnly(false);
  }, [activeSubPath]);

  const loadAll = useCallback(async () => {
    const h = { Authorization: `Bearer ${token}` };
    const [
      invRes,
      docRes,
      ordRes,
      subRes,
      lnkRes,
      txnRes,
      prdRes,
      cpnRes,
      gcRes,
      setRes,
      intRes,
    ] = await Promise.all([
      apiFetch(`${base}/invoices`, { headers: h }),
      apiFetch(`${base}/documents?templatesOnly=${docTemplatesOnly}`, { headers: h }),
      apiFetch(`${base}/orders`, { headers: h }),
      apiFetch(`${base}/subscriptions`, { headers: h }),
      apiFetch(`${base}/links`, { headers: h }),
      apiFetch(`${base}/transactions`, { headers: h }),
      apiFetch(`${base}/products`, { headers: h }),
      apiFetch(`${base}/coupons`, { headers: h }),
      apiFetch(`${base}/gift-cards`, { headers: h }),
      apiFetch(`${base}/settings`, { headers: h }),
      apiFetch(`${base}/integrations`, { headers: h }),
    ]);

    if (invRes.ok) {
      const d = (await invRes.json()) as { invoices: CrmInvoice[]; kpis: CrmPaymentsKpiSummary };
      setInvoices(d.invoices || []);
      if (d.kpis) setKpis(d.kpis);
    }
    if (docRes.ok) {
      const d = (await docRes.json()) as {
        documents: CrmDocumentContract[];
        counts: Record<DocumentStatus, number>;
      };
      setDocuments(d.documents || []);
      if (d.counts) setDocCounts(d.counts);
    }
    if (ordRes.ok) {
      const d = (await ordRes.json()) as {
        orders: CrmOrder[];
        abandonedCheckouts: CrmAbandonedCheckout[];
      };
      setOrders(d.orders || []);
      setAbandoned(d.abandonedCheckouts || []);
    }
    if (subRes.ok) {
      const d = (await subRes.json()) as { subscriptions: CrmSubscription[] };
      setSubscriptions(d.subscriptions || []);
    }
    if (lnkRes.ok) {
      const d = (await lnkRes.json()) as { paymentLinks: CrmPaymentLink[] };
      const list = d.paymentLinks || [];
      setPaymentLinks(list);
      setSelectedLink((prev) => prev ?? list[0] ?? null);
    }
    if (txnRes.ok) {
      const d = (await txnRes.json()) as { transactions: CrmTransaction[] };
      setTransactions(d.transactions || []);
    }
    if (prdRes.ok) {
      const d = (await prdRes.json()) as {
        products: CrmProduct[];
        collections: CrmProductCollection[];
      };
      setProducts(d.products || []);
      setCollections(d.collections || []);
    }
    if (cpnRes.ok) {
      const d = (await cpnRes.json()) as { coupons: CrmCoupon[] };
      setCoupons(d.coupons || []);
    }
    if (gcRes.ok) {
      const d = (await gcRes.json()) as { giftCards: CrmGiftCard[] };
      setGiftCards(d.giftCards || []);
    }
    if (setRes.ok) {
      const d = (await setRes.json()) as { settings: CrmPaymentsSettings };
      setSettings(d.settings || null);
    }
    if (intRes.ok) {
      const d = (await intRes.json()) as { integrations: CrmPaymentIntegrationView[] };
      setIntegrations(d.integrations || []);
    }
  }, [base, docTemplatesOnly, token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const copyText = (id: string, value: string) => {
    try {
      void navigator.clipboard.writeText(value);
    } catch {
      // clipboard unavailable
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const downloadCsv = async (path: string, filename: string) => {
    const res = await apiFetch(path, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredInvoices = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return invoices
      .filter((i) => (invoiceKind === 'all' ? true : i.kind === invoiceKind))
      .filter((i) =>
        !q
          ? true
          : i.title.toLowerCase().includes(q) ||
            i.number.toLowerCase().includes(q) ||
            i.contactName.toLowerCase().includes(q)
      );
  }, [invoices, invoiceKind, invSearch]);

  const filteredDocuments = useMemo(
    () =>
      documents.filter((d) =>
        docStatusFilter === 'all' ? true : d.status === docStatusFilter
      ),
    [documents, docStatusFilter]
  );

  // Invoice actions
  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = Math.max(0, Math.round(Number(invForm.amountDollars || 0) * 100));
    const url = editingInvoiceId
      ? `${base}/invoices/${encodeURIComponent(editingInvoiceId)}`
      : `${base}/invoices`;
    const res = await apiFetch(url, {
      method: editingInvoiceId ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        kind: invForm.kind,
        title: invForm.title,
        contactName: invForm.contactName,
        contactEmail: invForm.contactEmail,
        dueDate: invForm.dueDate || undefined,
        notes: invForm.notes,
        items: [{ id: `li_${Date.now()}`, name: invForm.title, quantity: 1, unitPriceCents: cents, taxPct: 0 }],
      }),
    });
    if (!res.ok) return;
    setInvModalOpen(false);
    setEditingInvoiceId(null);
    setInvForm({
      kind: 'invoice',
      title: '',
      contactName: '',
      contactEmail: '',
      amountDollars: '500',
      dueDate: '',
      notes: '',
    });
    await loadAll();
  };

  const handleDeleteInvoice = async (id: string) => {
    const res = await apiFetch(`${base}/invoices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      setConfirmDeleteKey(null);
      await loadAll();
    }
  };

  const handleInvoiceAction = async (
    inv: CrmInvoice,
    action: 'send' | 'record_payment' | 'convert' | 'duplicate' | 'void'
  ) => {
    if (action === 'send') {
      await apiFetch(`${base}/invoices/${encodeURIComponent(inv.id)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ status: 'sent' }),
      });
    } else if (action === 'void') {
      await apiFetch(`${base}/invoices/${encodeURIComponent(inv.id)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ status: 'void' }),
      });
    } else if (action === 'record_payment') {
      await apiFetch(`${base}/invoices/${encodeURIComponent(inv.id)}/record-payment`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ amountCents: inv.amountCents - inv.amountPaidCents, method: 'manual' }),
      });
    } else if (action === 'convert') {
      await apiFetch(`${base}/invoices/${encodeURIComponent(inv.id)}/convert`, {
        method: 'POST',
        headers: authHeaders,
      });
    } else if (action === 'duplicate') {
      await apiFetch(`${base}/invoices/${encodeURIComponent(inv.id)}/duplicate`, {
        method: 'POST',
        headers: authHeaders,
      });
    }
    await loadAll();
  };

  // Document actions
  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingDocId
      ? `${base}/documents/${encodeURIComponent(editingDocId)}`
      : `${base}/documents`;
    const res = await apiFetch(url, {
      method: editingDocId ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: docForm.title,
        contactName: docForm.contactName,
        contactEmail: docForm.contactEmail,
        valueCents: Math.max(0, Math.round(Number(docForm.valueDollars || 0) * 100)),
        isTemplate: docForm.isTemplate,
      }),
    });
    if (!res.ok) return;
    setDocModalOpen(false);
    setEditingDocId(null);
    setDocForm({ title: '', contactName: '', contactEmail: '', valueDollars: '1490', isTemplate: false });
    await loadAll();
  };

  const handleDeleteDocument = async (id: string) => {
    const res = await apiFetch(`${base}/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      setConfirmDeleteKey(null);
      await loadAll();
    }
  };

  const handleSendDocument = async (doc: CrmDocumentContract) => {
    await apiFetch(`${base}/documents/${encodeURIComponent(doc.id)}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'waiting_for_others' }),
    });
    await loadAll();
  };

  const handleSignDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingDoc) return;
    const res = await apiFetch(`${base}/documents/${encodeURIComponent(signingDoc.id)}/sign`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(signForm),
    });
    if (!res.ok) return;
    setSigningDoc(null);
    await loadAll();
  };

  // Orders & Abandoned actions
  const handleFulfillOrder = async (ord: CrmOrder) => {
    await apiFetch(`${base}/orders/${encodeURIComponent(ord.id)}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        fulfillmentStatus: 'fulfilled',
        trackingCode: trackingDraft[ord.id] || ord.trackingCode || `TRK-${Date.now().toString().slice(-6)}`,
      }),
    });
    await loadAll();
  };

  const handleRefundOrder = async (ord: CrmOrder) => {
    await apiFetch(`${base}/orders/${encodeURIComponent(ord.id)}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'refunded' }),
    });
    await loadAll();
  };

  const handleDeleteOrder = async (id: string) => {
    const res = await apiFetch(`${base}/orders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      setConfirmDeleteKey(null);
      await loadAll();
    }
  };

  const handleRecoverAbandoned = async (id: string) => {
    await apiFetch(`${base}/abandoned-checkouts/${encodeURIComponent(id)}/recover`, {
      method: 'POST',
      headers: authHeaders,
    });
    await loadAll();
  };

  // Subscription actions
  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingSubId
      ? `${base}/subscriptions/${encodeURIComponent(editingSubId)}`
      : `${base}/subscriptions`;
    const res = await apiFetch(url, {
      method: editingSubId ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerName: subForm.customerName,
        customerEmail: subForm.customerEmail,
        planName: subForm.planName,
        amountCents: Math.max(100, Math.round(Number(subForm.amountDollars || 0) * 100)),
        interval: subForm.interval,
      }),
    });
    if (!res.ok) return;
    setSubModalOpen(false);
    setEditingSubId(null);
    setSubForm({
      customerName: '',
      customerEmail: '',
      planName: 'Growth Retainer Plan',
      amountDollars: '149',
      interval: 'monthly',
    });
    await loadAll();
  };

  const handleDeleteSubscription = async (id: string) => {
    const res = await apiFetch(`${base}/subscriptions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      setConfirmDeleteKey(null);
      await loadAll();
    }
  };

  const handleSubStatus = async (id: string, status: 'active' | 'paused' | 'cancelled') => {
    await apiFetch(`${base}/subscriptions/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status }),
    });
    await loadAll();
  };

  // Payment Link actions
  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingLinkId
      ? `${base}/links/${encodeURIComponent(editingLinkId)}`
      : `${base}/links`;
    const res = await apiFetch(url, {
      method: editingLinkId ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: linkForm.name,
        priceCents: Math.max(100, Math.round(Number(linkForm.priceDollars || 0) * 100)),
        ctaLabel: linkForm.ctaLabel,
        allowCoupon: linkForm.allowCoupon,
        requirePhone: linkForm.requirePhone,
      }),
    });
    if (!res.ok) return;
    setLinkModalOpen(false);
    setEditingLinkId(null);
    setLinkForm({ name: '', priceDollars: '99', ctaLabel: 'Pay', allowCoupon: true, requirePhone: true });
    await loadAll();
  };

  const handleDeleteLink = async (id: string) => {
    const res = await apiFetch(`${base}/links/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      setConfirmDeleteKey(null);
      if (selectedLink?.id === id) setSelectedLink(null);
      await loadAll();
    }
  };

  const handleToggleLink = async (lnk: CrmPaymentLink) => {
    await apiFetch(`${base}/links/${encodeURIComponent(lnk.id)}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: lnk.status === 'active' ? 'deactivated' : 'active' }),
    });
    await loadAll();
  };

  // Transactions actions
  const handleRefundTxn = async (id: string) => {
    await apiFetch(`${base}/transactions/${encodeURIComponent(id)}/refund`, {
      method: 'POST',
      headers: authHeaders,
    });
    await loadAll();
  };

  const handleImportSampleCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      return {
        customerName: cols[0] || 'Imported Customer',
        customerEmail: cols[1] || 'imported@example.com',
        amountCents: Math.max(0, Math.round(Number(cols[2] || 0) * 100)),
        provider: cols[3] || 'manual',
        method: cols[4] || 'transfer',
      };
    });
    if (rows.length > 0) {
      await apiFetch(`${base}/transactions/import`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ rows }),
      });
      await loadAll();
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* TAB 1: INVOICES & ESTIMATES */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          {!kpis.hasActiveGateway && (
            <div className="px-4 py-3 rounded-xl border border-amber-200 bg-amber-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-amber-900 font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{t.invoices.gatewayBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSubPath('/payments/integrations')}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
              >
                {t.invoices.integrateBtn}
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: t.invoices.draftKpi, count: kpis.draftCount, cents: kpis.draftCents, tone: 'text-slate-900' },
              { label: t.invoices.dueKpi, count: kpis.dueCount, cents: kpis.dueCents, tone: 'text-blue-700' },
              { label: t.invoices.receivedKpi, count: kpis.receivedCount, cents: kpis.receivedCents, tone: 'text-emerald-700' },
              { label: t.invoices.overdueKpi, count: kpis.overdueCount, cents: kpis.overdueCents, tone: 'text-rose-700' },
            ].map((card) => (
              <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-[11px] font-medium text-slate-500">{card.label}</div>
                <div className={`mt-1 text-xl font-bold ${card.tone}`}>{formatMoney(card.cents)}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {card.count} {L('registro(s)', 'registro(s)', 'record(s)')}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              {(
                [
                  ['all', t.invoices.allInvoices],
                  ['recurring_invoice', t.invoices.recurringInvoices],
                  ['estimate', t.invoices.estimates],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setInvoiceKind(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    invoiceKind === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder={t.common.search}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white w-48"
              />
              <button
                type="button"
                onClick={() => void downloadCsv(`${base}/invoices/export`, 'invoices.csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.invoices.exportCsv}
              </button>
              <button
                type="button"
                onClick={() => setInvModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.invoices.newBtn.replace(/^\+\s*/, '')}
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{L('Número / Título', 'Número / Título', 'Number / Title')}</th>
                    <th className="px-4 py-2.5 font-medium">{t.common.customer}</th>
                    <th className="px-4 py-2.5 font-medium">{L('Vencimento', 'Vencimiento', 'Due')}</th>
                    <th className="px-4 py-2.5 font-medium">{t.common.amount}</th>
                    <th className="px-4 py-2.5 font-medium">{t.common.status}</th>
                    <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="font-mono text-[11px] text-blue-700">{inv.number}</div>
                        <div className="font-semibold text-slate-900">{inv.title}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="text-slate-900">{inv.contactName}</div>
                        <div className="text-[11px] text-slate-400">{inv.contactEmail}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                        {inv.dueDate}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {formatMoney(inv.amountCents, inv.currency)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            inv.status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : inv.status === 'overdue'
                                ? 'bg-rose-50 text-rose-700'
                                : inv.status === 'sent'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          {inv.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => void handleInvoiceAction(inv, 'send')}
                              className="px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-medium cursor-pointer"
                            >
                              {t.invoices.send}
                            </button>
                          )}
                          {inv.status !== 'paid' && inv.status !== 'void' && (
                            <button
                              type="button"
                              onClick={() => void handleInvoiceAction(inv, 'record_payment')}
                              className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-medium cursor-pointer"
                            >
                              {t.invoices.recordPayment}
                            </button>
                          )}
                          {inv.kind === 'estimate' && (
                            <button
                              type="button"
                              onClick={() => void handleInvoiceAction(inv, 'convert')}
                              className="px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-medium cursor-pointer"
                            >
                              {t.invoices.convertToInvoice}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleInvoiceAction(inv, 'duplicate')}
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                            title={t.invoices.duplicate}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingInvoiceId(inv.id);
                              setInvForm({
                                kind: inv.kind,
                                title: inv.title,
                                contactName: inv.contactName,
                                contactEmail: inv.contactEmail,
                                amountDollars: String((inv.amountCents / 100).toFixed(2)),
                                dueDate: inv.dueDate || '',
                                notes: inv.notes || '',
                              });
                              setInvModalOpen(true);
                            }}
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                            title={L('Editar', 'Editar', 'Edit')}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(inv.id, `${window.location.origin}/api/public/pay/invoice/${inv.publicToken}`)
                            }
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                            title={t.invoices.copyLink}
                          >
                            {copiedId === inv.id ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <ExternalLink className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {confirmDeleteKey === `inv:${inv.id}` ? (
                            <span className="inline-flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteInvoice(inv.id)}
                                className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                {L('Confirmar', 'Confirmar', 'Confirm')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                              >
                                {t.common.cancel}
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(`inv:${inv.id}`)}
                              className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title={t.common.delete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredInvoices.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        {t.common.empty}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DOCUMENTS & CONTRACTS */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500">{t.documents.subtitle}</p>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <button
                  type="button"
                  onClick={() => setDocTemplatesOnly(false)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border ${
                    !docTemplatesOnly
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {t.documents.allTab}
                </button>
                <button
                  type="button"
                  onClick={() => setDocTemplatesOnly(true)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border ${
                    docTemplatesOnly
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {t.documents.templatesTab}
                </button>
                {!docTemplatesOnly &&
                  (
                    ['all', 'draft', 'waiting_for_others', 'completed', 'declined_void', 'archived'] as const
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setDocStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer border ${
                        docStatusFilter === st
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {st === 'all'
                        ? L('Todos', 'Todos', 'All')
                        : `${t.documents.statuses[st]} (${docCounts[st] ?? 0})`}
                    </button>
                  ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDocModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
            >
              <FileSignature className="w-3.5 h-3.5" />
              {t.documents.newBtn}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{L('Documento', 'Documento', 'Document')}</th>
                  <th className="px-4 py-2.5 font-medium">{t.common.customer}</th>
                  <th className="px-4 py-2.5 font-medium">{t.common.amount}</th>
                  <th className="px-4 py-2.5 font-medium">{t.common.status}</th>
                  <th className="px-4 py-2.5 font-medium">{t.documents.certLabel}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900 flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-slate-400" />
                      {doc.title}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{doc.contactName || '-'}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {formatMoney(doc.valueCents, doc.currency)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          doc.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : doc.status === 'waiting_for_others'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {t.documents.statuses[doc.status]}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500">
                      {doc.sha256Hash ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {doc.sha256Hash.slice(0, 14)}...
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {doc.status === 'draft' && !doc.isTemplate && (
                          <button
                            type="button"
                            onClick={() => void handleSendDocument(doc)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-medium cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            {t.documents.sendBtn}
                          </button>
                        )}
                        {doc.status !== 'completed' && !doc.isTemplate && (
                          <button
                            type="button"
                            onClick={() => {
                              setSigningDoc(doc);
                              setSignForm({
                                signerName: doc.contactName || '',
                                signerEmail: doc.contactEmail || '',
                                signatureText: doc.contactName || '',
                              });
                            }}
                            className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-medium cursor-pointer"
                          >
                            {t.documents.signBtn}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDocId(doc.id);
                            setDocForm({
                              title: doc.title,
                              contactName: doc.contactName || '',
                              contactEmail: doc.contactEmail || '',
                              valueDollars: String((doc.valueCents / 100).toFixed(2)),
                              isTemplate: doc.isTemplate,
                            });
                            setDocModalOpen(true);
                          }}
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                          title={L('Editar', 'Editar', 'Edit')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteKey === `doc:${doc.id}` ? (
                          <span className="inline-flex items-center gap-1 ml-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteDocument(doc.id)}
                              className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                            >
                              {t.common.cancel}
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(`doc:${doc.id}`)}
                            className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title={t.common.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredDocuments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      {t.common.empty}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ORDERS & ABANDONED CHECKOUTS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setOrdersSubTab('orders')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                ordersSubTab === 'orders' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              {t.orders.ordersTab} ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setOrdersSubTab('abandoned')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                ordersSubTab === 'abandoned' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              {t.orders.abandonedTab} ({abandoned.length})
            </button>
          </div>

          {ordersSubTab === 'orders' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{L('Pedido', 'Pedido', 'Order')}</th>
                    <th className="px-4 py-2.5 font-medium">{t.common.customer}</th>
                    <th className="px-4 py-2.5 font-medium">{L('Origem', 'Fuente', 'Source')}</th>
                    <th className="px-4 py-2.5 font-medium">Total</th>
                    <th className="px-4 py-2.5 font-medium">{L('Entrega', 'Envío', 'Fulfillment')}</th>
                    <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                        {ord.orderNumber}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="text-slate-900">{ord.contactName}</div>
                        <div className="text-[11px] text-slate-400">{ord.contactEmail}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{ord.source}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {formatMoney(ord.totalCents, ord.currency)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            ord.fulfillmentStatus === 'fulfilled'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {ord.fulfillmentStatus}
                        </span>
                        {ord.trackingCode && (
                          <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                            {ord.trackingCode}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {ord.fulfillmentStatus !== 'fulfilled' && (
                            <>
                              <input
                                value={trackingDraft[ord.id] ?? ''}
                                onChange={(e) =>
                                  setTrackingDraft({ ...trackingDraft, [ord.id]: e.target.value })
                                }
                                placeholder={t.orders.trackingPlaceholder}
                                className="w-28 px-2 py-1 rounded border border-slate-200 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => void handleFulfillOrder(ord)}
                                className="px-2 py-1 rounded bg-blue-50 text-blue-700 text-[11px] font-medium cursor-pointer"
                              >
                                {t.orders.fulfillBtn}
                              </button>
                            </>
                          )}
                          {ord.status !== 'refunded' && (
                            <button
                              type="button"
                              onClick={() => void handleRefundOrder(ord)}
                              className="px-2 py-1 rounded bg-rose-50 text-rose-700 text-[11px] font-medium cursor-pointer"
                            >
                              {t.orders.refundBtn}
                            </button>
                          )}
                          {confirmDeleteKey === `ord:${ord.id}` ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteOrder(ord.id)}
                                className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                {L('Confirmar', 'Confirmar', 'Confirm')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                              >
                                {t.common.cancel}
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(`ord:${ord.id}`)}
                              className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title={t.common.delete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{t.common.customer}</th>
                    <th className="px-4 py-2.5 font-medium">{L('Resumo', 'Resumen', 'Summary')}</th>
                    <th className="px-4 py-2.5 font-medium">{L('Valor', 'Valor', 'Value')}</th>
                    <th className="px-4 py-2.5 font-medium">{t.common.status}</th>
                    <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {abandoned.map((ab) => (
                    <tr key={ab.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{ab.contactName}</div>
                        <div className="text-[11px] text-slate-400">{ab.contactEmail}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{ab.itemsSummary}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {formatMoney(ab.cartValueCents, ab.currency)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            ab.recovered
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {ab.recovered
                            ? L('Recuperado', 'Recuperado', 'Recovered')
                            : L('Abandonado', 'Abandonado', 'Abandoned')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {!ab.recovered && (
                          <button
                            type="button"
                            onClick={() => void handleRecoverAbandoned(ab.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 text-[11px] font-medium cursor-pointer"
                          >
                            <ShoppingCart className="w-3 h-3" />
                            {t.orders.recoverBtn}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SUBSCRIPTIONS */}
      {activeTab === 'subscriptions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">{t.subscriptions.subtitle}</p>
            <button
              type="button"
              onClick={() => setSubModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.subscriptions.addBtn.replace(/^\+\s*/, '')}
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{t.common.customer}</th>
                  <th className="px-4 py-2.5 font-medium">{L('Plano', 'Plan', 'Plan')}</th>
                  <th className="px-4 py-2.5 font-medium">{t.common.amount}</th>
                  <th className="px-4 py-2.5 font-medium">{t.common.status}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscriptions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{sub.customerName}</div>
                      <div className="text-[11px] text-slate-400">{sub.customerEmail}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{sub.planName}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {formatMoney(sub.amountCents, sub.currency)} / {sub.interval}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          sub.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : sub.status === 'paused'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {sub.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-1">
                      {sub.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleSubStatus(sub.id, 'paused')}
                          className="px-2 py-1 rounded bg-amber-50 text-amber-700 text-[11px] font-medium cursor-pointer"
                        >
                          {t.subscriptions.pauseBtn}
                        </button>
                      )}
                      {sub.status === 'paused' && (
                        <button
                          type="button"
                          onClick={() => void handleSubStatus(sub.id, 'active')}
                          className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 text-[11px] font-medium cursor-pointer"
                        >
                          {t.subscriptions.resumeBtn}
                        </button>
                      )}
                      {sub.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => void handleSubStatus(sub.id, 'cancelled')}
                          className="px-2 py-1 rounded bg-rose-50 text-rose-700 text-[11px] font-medium cursor-pointer"
                        >
                          {t.subscriptions.cancelBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubId(sub.id);
                          setSubForm({
                            customerName: sub.customerName,
                            customerEmail: sub.customerEmail || '',
                            planName: sub.planName,
                            amountDollars: String((sub.amountCents / 100).toFixed(2)),
                            interval:
                              sub.interval === 'quarterly' || sub.interval === 'yearly'
                                ? sub.interval
                                : 'monthly',
                          });
                          setSubModalOpen(true);
                        }}
                        className="p-1 rounded hover:bg-slate-100 text-slate-500 inline-flex align-middle cursor-pointer"
                        title={L('Editar', 'Editar', 'Edit')}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteKey === `sub:${sub.id}` ? (
                        <span className="inline-flex items-center gap-1 align-middle ml-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteSubscription(sub.id)}
                            className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            {L('Confirmar', 'Confirmar', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(`sub:${sub.id}`)}
                          className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 inline-flex align-middle cursor-pointer"
                          title={t.common.delete}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: PAYMENT LINKS */}
      {activeTab === 'payment_links' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">{t.paymentLinks.subtitle}</p>
            <button
              type="button"
              onClick={() => setLinkModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              {t.paymentLinks.createBtn}
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Link</th>
                    <th className="px-4 py-2.5 font-medium">{t.common.amount}</th>
                    <th className="px-4 py-2.5 font-medium">{t.common.status}</th>
                    <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paymentLinks.map((lnk) => (
                    <tr
                      key={lnk.id}
                      onClick={() => setSelectedLink(lnk)}
                      className={`hover:bg-slate-50 cursor-pointer ${
                        selectedLink?.id === lnk.id ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{lnk.name}</div>
                        <div className="font-mono text-[10px] text-slate-400">
                          /api/public/pay/link/{lnk.slug}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {formatMoney(lnk.priceCents, lnk.currency)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            lnk.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {lnk.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleLink(lnk);
                          }}
                          className="px-2 py-1 rounded border border-slate-200 text-[11px] hover:bg-slate-100 cursor-pointer"
                        >
                          {t.paymentLinks.toggleActive}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingLinkId(lnk.id);
                            setLinkForm({
                              name: lnk.name,
                              priceDollars: String((lnk.priceCents / 100).toFixed(2)),
                              ctaLabel: lnk.ctaLabel,
                              allowCoupon: lnk.allowCoupon,
                              requirePhone: lnk.requirePhone,
                            });
                            setLinkModalOpen(true);
                          }}
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 inline-flex align-middle cursor-pointer"
                          title={L('Editar', 'Editar', 'Edit')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteKey === `lnk:${lnk.id}` ? (
                          <span
                            className="inline-flex items-center gap-1 align-middle ml-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => void handleDeleteLink(lnk.id)}
                              className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              {L('Confirmar', 'Confirmar', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                            >
                              {t.common.cancel}
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteKey(`lnk:${lnk.id}`);
                            }}
                            className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 inline-flex align-middle cursor-pointer"
                            title={t.common.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 h-fit">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.paymentLinks.previewTitle}
              </div>
              {selectedLink ? (
                <div
                  className="rounded-xl border border-slate-200 p-4 space-y-3"
                  style={{ backgroundColor: settings?.paymentLinks.backgroundColor || '#FFFFFF' }}
                >
                  <div className="text-sm font-bold text-slate-900">{selectedLink.name}</div>
                  <div className="text-2xl font-extrabold text-slate-900">
                    {formatMoney(selectedLink.priceCents, selectedLink.currency)}
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-8 rounded border border-slate-200 bg-white px-2 flex items-center text-[11px] text-slate-400">
                      customer@example.com
                    </div>
                    {selectedLink.requirePhone && (
                      <div className="h-8 rounded border border-slate-200 bg-white px-2 flex items-center text-[11px] text-slate-400">
                        +55 11 99999-0000
                      </div>
                    )}
                    {selectedLink.allowCoupon && (
                      <div className="h-8 rounded border border-dashed border-slate-300 bg-white px-2 flex items-center text-[11px] text-slate-400">
                        Promo code
                      </div>
                    )}
                  </div>
                  <div
                    className="w-full py-2 text-center rounded-lg text-white text-xs font-semibold"
                    style={{ backgroundColor: settings?.paymentLinks.buttonColor || '#155EEF' }}
                  >
                    {selectedLink.ctaLabel}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400">{t.common.empty}</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: TRANSACTIONS */}
      {activeTab === 'transactions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">{t.transactions.subtitle}</p>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {t.transactions.importCsv}
                <input type="file" accept=".csv" className="hidden" onChange={(e) => void handleImportSampleCsv(e)} />
              </label>
              <button
                type="button"
                onClick={() => void downloadCsv(`${base}/transactions/export`, 'transactions.csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.transactions.exportCsv}
              </button>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{L('Recibo', 'Recibo', 'Receipt')}</th>
                  <th className="px-4 py-2.5 font-medium">{t.common.customer}</th>
                  <th className="px-4 py-2.5 font-medium">{L('Provedor / Método', 'Proveedor / Método', 'Provider / Method')}</th>
                  <th className="px-4 py-2.5 font-medium">{t.common.amount}</th>
                  <th className="px-4 py-2.5 font-medium">{t.common.status}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((txn) => (
                  <tr key={txn.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700">
                      {txn.receiptNumber}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{txn.customerName}</div>
                      <div className="text-[11px] text-slate-400">{txn.customerEmail}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {txn.provider} · {txn.method}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {formatMoney(txn.amountCents, txn.currency)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          txn.status === 'succeeded'
                            ? 'bg-emerald-50 text-emerald-700'
                            : txn.status === 'refunded'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {txn.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {txn.status === 'succeeded' && (
                        <button
                          type="button"
                          onClick={() => void handleRefundTxn(txn.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-700 text-[11px] font-medium cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {t.transactions.refundBtn}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TABS 7-11 */}
      {activeTab === 'products' && (
        <PaymentsProductsTab
          token={token}
          locationId={locationId}
          locale={locale}
          products={products}
          collections={collections}
          onReload={loadAll}
        />
      )}

      {activeTab === 'coupons' && (
        <PaymentsCouponsTab
          token={token}
          locationId={locationId}
          locale={locale}
          coupons={coupons}
          onReload={loadAll}
        />
      )}

      {activeTab === 'gift_cards' && (
        <PaymentsGiftCardsTab
          token={token}
          locationId={locationId}
          locale={locale}
          giftCards={giftCards}
          onReload={loadAll}
        />
      )}

      {activeTab === 'settings' && (
        <PaymentsSettingsTab
          token={token}
          locationId={locationId}
          locale={locale}
          settings={settings}
          onReload={loadAll}
        />
      )}

      {activeTab === 'integrations' && (
        <PaymentsIntegrationsTab
          token={token}
          locationId={locationId}
          locale={locale}
          integrations={integrations}
          onReload={loadAll}
        />
      )}

      {/* MODALS */}
      {invModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateInvoice(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingInvoiceId ? L('Editar Fatura / Orçamento', 'Editar Factura / Presupuesto', 'Edit Invoice / Estimate') : t.invoices.newBtn}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setInvModalOpen(false);
                  setEditingInvoiceId(null);
                }}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={invForm.kind}
              onChange={(e) =>
                setInvForm({
                  ...invForm,
                  kind: e.target.value as 'invoice' | 'recurring_invoice' | 'estimate',
                })
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
            >
              <option value="invoice">{L('Fatura', 'Factura', 'Invoice')}</option>
              <option value="recurring_invoice">{L('Fatura Recorrente', 'Factura Recurrente', 'Recurring Invoice')}</option>
              <option value="estimate">{L('Orçamento', 'Presupuesto', 'Estimate')}</option>
            </select>
            <input
              required
              value={invForm.title}
              onChange={(e) => setInvForm({ ...invForm, title: e.target.value })}
              placeholder={L('Título', 'Título', 'Title')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={invForm.contactName}
                onChange={(e) => setInvForm({ ...invForm, contactName: e.target.value })}
                placeholder={L('Nome do Cliente', 'Nombre del Cliente', 'Customer Name')}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <input
                type="email"
                value={invForm.contactEmail}
                onChange={(e) => setInvForm({ ...invForm, contactEmail: e.target.value })}
                placeholder="customer@example.com"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                required
                value={invForm.amountDollars}
                onChange={(e) => setInvForm({ ...invForm, amountDollars: e.target.value })}
                placeholder="Amount ($)"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <input
                type="date"
                value={invForm.dueDate}
                onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <textarea
              rows={2}
              value={invForm.notes}
              onChange={(e) => setInvForm({ ...invForm, notes: e.target.value })}
              placeholder={L('Notas', 'Notas', 'Notes')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInvModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {docModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateDocument(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingDocId ? L('Editar Documento', 'Editar Documento', 'Edit Document') : t.documents.newBtn}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDocModalOpen(false);
                  setEditingDocId(null);
                }}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={docForm.title}
              onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
              placeholder={L(
                'Título da proposta / contrato',
                'Título de propuesta / contrato',
                'Proposal / Contract title'
              )}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={docForm.contactName}
                onChange={(e) => setDocForm({ ...docForm, contactName: e.target.value })}
                placeholder={L('Nome do signatário', 'Nombre del firmante', 'Signer Name')}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <input
                type="email"
                value={docForm.contactEmail}
                onChange={(e) => setDocForm({ ...docForm, contactEmail: e.target.value })}
                placeholder="signer@example.com"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <input
              type="number"
              step="0.01"
              value={docForm.valueDollars}
              onChange={(e) => setDocForm({ ...docForm, valueDollars: e.target.value })}
              placeholder="Value ($)"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={docForm.isTemplate}
                onChange={(e) => setDocForm({ ...docForm, isTemplate: e.target.checked })}
              />
              {L('Salvar como Modelo', 'Guardar como Plantilla', 'Save as Template')}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {signingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSignDocument(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                {t.documents.signBtn} — {signingDoc.title}
              </h3>
              <button type="button" onClick={() => setSigningDoc(null)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={signForm.signerName}
              onChange={(e) => setSignForm({ ...signForm, signerName: e.target.value })}
              placeholder={L('Nome completo', 'Nombre completo', 'Full Name')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <input
              type="email"
              required
              value={signForm.signerEmail}
              onChange={(e) => setSignForm({ ...signForm, signerEmail: e.target.value })}
              placeholder={L('E-mail', 'Correo', 'Email')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <input
              required
              value={signForm.signatureText}
              onChange={(e) => setSignForm({ ...signForm, signatureText: e.target.value })}
              placeholder={L('Assinatura digitada', 'Firma escrita', 'Typed Signature')}
              className="w-full px-3 py-2 text-base italic rounded-lg border border-slate-300 bg-slate-50"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSigningDoc(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white cursor-pointer"
              >
                {t.documents.signBtn} (SHA-256)
              </button>
            </div>
          </form>
        </div>
      )}

      {subModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateSubscription(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingSubId ? L('Editar Assinatura', 'Editar Suscripción', 'Edit Subscription') : t.subscriptions.addBtn}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setSubModalOpen(false);
                  setEditingSubId(null);
                }}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={subForm.customerName}
              onChange={(e) => setSubForm({ ...subForm, customerName: e.target.value })}
              placeholder={L('Nome do cliente', 'Nombre del cliente', 'Customer Name')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <input
              type="email"
              value={subForm.customerEmail}
              onChange={(e) => setSubForm({ ...subForm, customerEmail: e.target.value })}
              placeholder="customer@example.com"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <input
              required
              value={subForm.planName}
              onChange={(e) => setSubForm({ ...subForm, planName: e.target.value })}
              placeholder={L('Nome do plano', 'Nombre del plan', 'Plan Name')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                value={subForm.amountDollars}
                onChange={(e) => setSubForm({ ...subForm, amountDollars: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <select
                value={subForm.interval}
                onChange={(e) =>
                  setSubForm({
                    ...subForm,
                    interval: e.target.value as 'monthly' | 'quarterly' | 'yearly',
                  })
                }
                className="px-2 py-2 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="monthly">{L('Mensal', 'Mensual', 'Monthly')}</option>
                <option value="quarterly">{L('Trimestral', 'Trimestral', 'Quarterly')}</option>
                <option value="yearly">{L('Anual', 'Anual', 'Yearly')}</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {linkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateLink(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingLinkId ? L('Editar Link de Pagamento', 'Editar Enlace de Pago', 'Edit Payment Link') : t.paymentLinks.createBtn}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setLinkModalOpen(false);
                  setEditingLinkId(null);
                }}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={linkForm.name}
              onChange={(e) => setLinkForm({ ...linkForm, name: e.target.value })}
              placeholder="Payment link name"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                value={linkForm.priceDollars}
                onChange={(e) => setLinkForm({ ...linkForm, priceDollars: e.target.value })}
                placeholder="Price ($)"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <select
                value={linkForm.ctaLabel}
                onChange={(e) =>
                  setLinkForm({
                    ...linkForm,
                    ctaLabel: e.target.value as 'Pay' | 'Book' | 'Donate' | 'Subscribe',
                  })
                }
                className="px-2 py-2 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="Pay">Pay</option>
                <option value="Book">Book</option>
                <option value="Donate">Donate</option>
                <option value="Subscribe">Subscribe</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={linkForm.allowCoupon}
                onChange={(e) => setLinkForm({ ...linkForm, allowCoupon: e.target.checked })}
              />
              Allow promo codes
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={linkForm.requirePhone}
                onChange={(e) => setLinkForm({ ...linkForm, requirePhone: e.target.checked })}
              />
              Require phone number
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLinkModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
