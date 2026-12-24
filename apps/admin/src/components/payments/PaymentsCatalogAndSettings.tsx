import React, { useMemo, useState } from 'react';
import {
  BillingInterval,
  CrmCoupon,
  CrmGiftCard,
  CrmPaymentIntegrationView,
  CrmPaymentsSettings,
  CrmProduct,
  CrmProductCollection,
  Locale,
  PAYMENTS_SETTINGS_SECTIONS,
  PaymentsSettingsSection,
  PickupLocation,
  ShippingZone,
  getCrmS07Translations,
} from '@kore-base/shared';
import {
  Check,
  CreditCard,
  FolderPlus,
  Gift,
  KeyRound,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';

export function formatMoney(cents: number, currency = 'USD'): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
    }).format(safe / 100);
  } catch {
    return `$${(safe / 100).toFixed(2)}`;
  }
}

interface ProductsTabProps {
  token: string;
  locationId: string;
  locale: Locale;
  products: CrmProduct[];
  collections: CrmProductCollection[];
  onReload: () => Promise<void>;
}

export function PaymentsProductsTab({
  token,
  locationId,
  locale,
  products,
  collections,
  onReload,
}: ProductsTabProps) {
  const t = getCrmS07Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const [subTab, setSubTab] = useState<'products' | 'collections' | 'inventory'>('products');
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [editingCollectionId, setEditingCollectionId] = useState<string | null>(null);
  const [editingCollectionName, setEditingCollectionName] = useState('');
  const [colName, setColName] = useState('');
  const [productForm, setProductForm] = useState({
    title: '',
    description: '',
    collection: 'Core Plans',
    priceDollars: '99',
    billingInterval: 'one_time' as BillingInterval,
    sku: '',
    stock: '25',
    includeInOnlineStore: true,
  });

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.collection.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
    );
  }, [products, search]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.title.trim()) return;
    const priceCents = Math.max(0, Math.round(Number(productForm.priceDollars || 0) * 100));
    const url = editingProductId
      ? `/api/v1/locations/${encodeURIComponent(locationId)}/payments/products/${encodeURIComponent(editingProductId)}`
      : `/api/v1/locations/${encodeURIComponent(locationId)}/payments/products`;
    const res = await apiFetch(url, {
      method: editingProductId ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: productForm.title.trim(),
        description: productForm.description.trim(),
        collection: productForm.collection.trim() || 'Core Plans',
        priceCents,
        billingInterval: productForm.billingInterval,
        sku: productForm.sku.trim() || undefined,
        stock: Number(productForm.stock) || 0,
        includeInOnlineStore: productForm.includeInOnlineStore,
      }),
    });
    if (!res.ok) return;
    setModalOpen(false);
    setEditingProductId(null);
    setProductForm({
      title: '',
      description: '',
      collection: 'Core Plans',
      priceDollars: '99',
      billingInterval: 'one_time',
      sku: '',
      stock: '25',
      includeInOnlineStore: true,
    });
    await onReload();
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/products/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) {
      setConfirmDeleteKey(null);
      await onReload();
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/collections`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: colName.trim() }),
      }
    );
    if (!res.ok) return;
    setColName('');
    await onReload();
  };

  const handleUpdateCollection = async (id: string) => {
    if (!editingCollectionName.trim()) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/collections/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ name: editingCollectionName.trim() }),
      }
    );
    if (res.ok) {
      setEditingCollectionId(null);
      setEditingCollectionName('');
      await onReload();
    }
  };

  const handleDeleteCollection = async (id: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/collections/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) {
      setConfirmDeleteKey(null);
      await onReload();
    }
  };

  const handleAdjustStock = async (productId: string, variantId: string, stock: number) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/products/${encodeURIComponent(
        productId
      )}/variants/${encodeURIComponent(variantId)}/stock`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ stock: Math.max(0, stock) }),
      }
    );
    if (res.ok) await onReload();
  };

  const handleSyncTurboStatic = async () => {
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await apiFetch(
        `/api/v1/locations/${encodeURIComponent(locationId)}/payments/products/sync-turbo-static`,
        { method: 'POST', headers: authHeaders }
      );
      if (res.ok) {
        const d = (await res.json()) as { syncedCount: number; remoteStatus: string };
        setSyncBanner(`${t.products.syncedMsg} (${d.syncedCount} / ${d.remoteStatus})`);
        await onReload();
      }
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(['products', 'collections', 'inventory'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition cursor-pointer ${
                subTab === key ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {key === 'products'
                ? t.products.productsTab
                : key === 'collections'
                  ? t.products.collectionsTab
                  : t.products.inventoryTab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white w-48 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncTurboStatic()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {t.products.syncStoreBtn}
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.products.createBtn.replace(/^\+\s*/, '')}
          </button>
        </div>
      </div>

      {syncBanner && (
        <div className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{syncBanner}</span>
        </div>
      )}

      {subTab === 'products' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{L('Produto', 'Producto', 'Product')}</th>
                  <th className="px-4 py-2.5 font-medium">{L('Coleção', 'Colección', 'Collection')}</th>
                  <th className="px-4 py-2.5 font-medium">{L('Preços', 'Precios', 'Prices')}</th>
                  <th className="px-4 py-2.5 font-medium">{L('Sincronização Loja', 'Sincronización Tienda', 'Store Sync')}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <Package className="w-3.5 h-3.5 text-slate-400" />
                        {p.title}
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">
                        {p.description || p.taxCategory}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.collection}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.prices.map((pr) => (
                          <span
                            key={pr.id}
                            className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]"
                          >
                            {pr.label}: {formatMoney(pr.amountCents, pr.currency)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          p.includeInOnlineStore && p.syncedToTurboStaticAt
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : p.includeInOnlineStore
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {p.includeInOnlineStore && p.syncedToTurboStaticAt
                          ? L('Sincronizado', 'Sincronizado', 'Synced')
                          : p.includeInOnlineStore
                            ? L('Pendente', 'Pendiente', 'Pending Sync')
                            : L('Apenas CRM', 'Solo CRM', 'CRM Only')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProductId(p.id);
                            setProductForm({
                              title: p.title,
                              description: p.description || '',
                              collection: p.collection || 'Core Plans',
                              priceDollars: String(((p.prices[0]?.amountCents ?? 0) / 100).toFixed(2)),
                              billingInterval: p.prices[0]?.billingInterval ?? 'one_time',
                              sku: p.variants[0]?.sku || '',
                              stock: String(p.variants[0]?.stock ?? 0),
                              includeInOnlineStore: p.includeInOnlineStore,
                            });
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                          title={L('Editar', 'Editar', 'Edit')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteKey === `prd:${p.id}` ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(p.id)}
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
                            onClick={() => setConfirmDeleteKey(`prd:${p.id}`)}
                            className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title={t.common.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                      {t.common.empty}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'collections' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCreateCollection(e)} className="flex gap-2">
            <input
              type="text"
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder={L('Nome da coleção...', 'Nombre de la colección...', 'Collection name...')}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white w-64"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              {L('Adicionar Coleção', 'Añadir Colección', 'Add Collection')}
            </button>
          </form>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {collections.map((c) => (
              <div
                key={c.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-2"
              >
                {editingCollectionId === c.id ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      value={editingCollectionName}
                      onChange={(e) => setEditingCollectionName(e.target.value)}
                      className="flex-1 px-2 py-1 text-xs rounded border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => void handleUpdateCollection(c.id)}
                      className="px-2 py-1 rounded bg-blue-600 text-white text-[10px] font-semibold cursor-pointer"
                    >
                      {t.common.save}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCollectionId(null)}
                      className="px-2 py-1 rounded bg-slate-100 text-slate-600 text-[10px] cursor-pointer"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{c.name}</div>
                    <div className="text-[11px] font-mono text-slate-400">/{c.slug}</div>
                  </div>
                )}
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                    {c.productCount}
                  </span>
                  {editingCollectionId !== c.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCollectionId(c.id);
                        setEditingCollectionName(c.name);
                      }}
                      className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title={L('Editar', 'Editar', 'Edit')}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {confirmDeleteKey === `col:${c.id}` ? (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteCollection(c.id)}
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
                      onClick={() => setConfirmDeleteKey(`col:${c.id}`)}
                      className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title={t.common.delete}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'inventory' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">{L('Produto / Variante', 'Producto / Variante', 'Product / Variant')}</th>
                <th className="px-4 py-2.5 font-medium">SKU</th>
                <th className="px-4 py-2.5 font-medium">{L('Preço', 'Precio', 'Price')}</th>
                <th className="px-4 py-2.5 font-medium">{L('Estoque', 'Stock', 'Stock')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.flatMap((p) =>
                p.variants.map((v) => (
                  <tr key={`${p.id}-${v.id}`} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{p.title}</div>
                      <div className="text-[11px] text-slate-500">{v.name}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">{v.sku}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {formatMoney(v.priceCents)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleAdjustStock(p.id, v.id, v.stock - 1)}
                          className="w-6 h-6 rounded border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-10 text-center font-mono font-semibold text-slate-900">
                          {v.stock}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleAdjustStock(p.id, v.id, v.stock + 1)}
                          className="w-6 h-6 rounded border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateProduct(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingProductId ? L('Editar Produto', 'Editar Producto', 'Edit Product') : t.products.createBtn}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingProductId(null);
                }}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={productForm.title}
              onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
              placeholder={L('Título do produto', 'Título del producto', 'Product title')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <textarea
              rows={2}
              value={productForm.description}
              onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
              placeholder={L('Descrição', 'Descripción', 'Description')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={productForm.collection}
                onChange={(e) => setProductForm({ ...productForm, collection: e.target.value })}
                placeholder={L('Coleção', 'Colección', 'Collection')}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <input
                value={productForm.sku}
                onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                placeholder={L('SKU (opcional)', 'SKU (opcional)', 'SKU (optional)')}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                step="0.01"
                value={productForm.priceDollars}
                onChange={(e) => setProductForm({ ...productForm, priceDollars: e.target.value })}
                placeholder={L('Preço ($)', 'Precio ($)', 'Price ($)')}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <select
                value={productForm.billingInterval}
                onChange={(e) =>
                  setProductForm({
                    ...productForm,
                    billingInterval: e.target.value as BillingInterval,
                  })
                }
                className="px-2 py-2 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="one_time">One-time</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
              <input
                type="number"
                value={productForm.stock}
                onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                placeholder="Stock"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={productForm.includeInOnlineStore}
                onChange={(e) =>
                  setProductForm({ ...productForm, includeInOnlineStore: e.target.checked })
                }
              />
              {t.products.includeInStore}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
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

interface CouponsTabProps {
  token: string;
  locationId: string;
  locale: Locale;
  coupons: CrmCoupon[];
  onReload: () => Promise<void>;
}

export function PaymentsCouponsTab({
  token,
  locationId,
  locale,
  coupons,
  onReload,
}: CouponsTabProps) {
  const t = getCrmS07Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'scheduled' | 'expired'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: '15',
    endDate: '',
    maxRedemptions: '100',
    limitOnePerCustomer: true,
    applyToRecurring: false,
  });

  const filtered = coupons.filter((c) =>
    statusFilter === 'all' ? true : c.status === statusFilter
  );

  const generateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'SAVE';
    for (let i = 0; i < 6; i += 1) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setForm((prev) => ({ ...prev, code: out }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingCouponId
      ? `/api/v1/locations/${encodeURIComponent(locationId)}/payments/coupons/${encodeURIComponent(editingCouponId)}`
      : `/api/v1/locations/${encodeURIComponent(locationId)}/payments/coupons`;
    const res = await apiFetch(url, {
      method: editingCouponId ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: form.name,
        code: form.code,
        discountType: form.discountType,
        discountValue: Number(form.discountValue) || 10,
        endDate: form.endDate || null,
        maxRedemptions: form.maxRedemptions ? Number(form.maxRedemptions) : null,
        limitOnePerCustomer: form.limitOnePerCustomer,
        applyToRecurring: form.applyToRecurring,
      }),
    });
    if (!res.ok) return;
    setModalOpen(false);
    setEditingCouponId(null);
    setForm({
      name: '',
      code: '',
      discountType: 'percent',
      discountValue: '15',
      endDate: '',
      maxRedemptions: '100',
      limitOnePerCustomer: true,
      applyToRecurring: false,
    });
    await onReload();
  };

  const handleDelete = async (id: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/coupons/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) {
      setConfirmDeleteKey(null);
      await onReload();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">{t.coupons.subtitle}</p>
          <div className="inline-flex mt-2 rounded-lg border border-slate-200 bg-white p-0.5">
            {(['all', 'active', 'scheduled', 'expired'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  statusFilter === st ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.coupons[st]}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
        >
          <Tag className="w-3.5 h-3.5" />
          {t.coupons.createBtn}
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-4 py-2.5 font-medium">{L('Nome / Código', 'Nombre / Código', 'Name / Code')}</th>
              <th className="px-4 py-2.5 font-medium">{L('Desconto', 'Descuento', 'Discount')}</th>
              <th className="px-4 py-2.5 font-medium">{L('Resgates', 'Canjes', 'Redemptions')}</th>
              <th className="px-4 py-2.5 font-medium">{t.common.status}</th>
              <th className="px-4 py-2.5 font-medium text-right">{t.common.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5">
                  <div className="font-semibold text-slate-900">{c.name}</div>
                  <div className="font-mono text-[11px] text-blue-700">{c.code}</div>
                </td>
                <td className="px-4 py-2.5 font-medium text-slate-900">
                  {c.discountType === 'percent' ? `${c.discountValue}%` : formatMoney(c.discountValue * 100)}
                </td>
                <td className="px-4 py-2.5 text-slate-600">
                  {c.redemptionCount} / {c.maxRedemptions ?? 'Inf'}
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      c.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700'
                        : c.status === 'scheduled'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c.status}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCouponId(c.id);
                        setForm({
                          name: c.name,
                          code: c.code,
                          discountType: c.discountType,
                          discountValue: String(c.discountValue),
                          endDate: c.endDate || '',
                          maxRedemptions: c.maxRedemptions != null ? String(c.maxRedemptions) : '',
                          limitOnePerCustomer: c.limitOnePerCustomer,
                          applyToRecurring: c.applyToRecurring,
                        });
                        setModalOpen(true);
                      }}
                      className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title={L('Editar', 'Editar', 'Edit')}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteKey === `cpn:${c.id}` ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDelete(c.id)}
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
                        onClick={() => setConfirmDeleteKey(`cpn:${c.id}`)}
                        className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title={t.common.delete}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  {t.common.empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingCouponId ? L('Editar Cupom', 'Editar Cupón', 'Edit Coupon') : t.coupons.createBtn}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingCouponId(null);
                }}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={L('Nome do cupom', 'Nombre del cupón', 'Coupon name')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="flex gap-2">
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="CODE20"
                className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200"
              />
              <button
                type="button"
                onClick={generateCode}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
              >
                {t.coupons.generateCode}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.discountType}
                onChange={(e) =>
                  setForm({ ...form, discountType: e.target.value as 'percent' | 'fixed' })
                }
                className="px-2 py-2 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Fixed ($)</option>
              </select>
              <input
                type="number"
                required
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <input
                type="number"
                value={form.maxRedemptions}
                onChange={(e) => setForm({ ...form, maxRedemptions: e.target.value })}
                placeholder="Max uses"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={form.limitOnePerCustomer}
                onChange={(e) => setForm({ ...form, limitOnePerCustomer: e.target.checked })}
              />
              Limit one per customer
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={form.applyToRecurring}
                onChange={(e) => setForm({ ...form, applyToRecurring: e.target.checked })}
              />
              Apply to recurring payments
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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

interface GiftCardsTabProps {
  token: string;
  locationId: string;
  locale: Locale;
  giftCards: CrmGiftCard[];
  onReload: () => Promise<void>;
}

export function PaymentsGiftCardsTab({
  token,
  locationId,
  locale,
  giftCards,
  onReload,
}: GiftCardsTabProps) {
  const t = getCrmS07Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [redeemCard, setRedeemCard] = useState<CrmGiftCard | null>(null);
  const [redeemDollars, setRedeemDollars] = useState('25');
  const [redeemNote, setRedeemNote] = useState('');
  const [form, setForm] = useState({
    name: '',
    recipientEmail: '',
    amountDollars: '100',
    expiresAt: '',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingCardId
      ? `/api/v1/locations/${encodeURIComponent(locationId)}/payments/gift-cards/${encodeURIComponent(editingCardId)}`
      : `/api/v1/locations/${encodeURIComponent(locationId)}/payments/gift-cards`;
    const body = editingCardId
      ? {
          name: form.name,
          recipientEmail: form.recipientEmail,
          balanceCents: Math.max(0, Math.round(Number(form.amountDollars || 0) * 100)),
          expiresAt: form.expiresAt || null,
        }
      : {
          name: form.name,
          recipientEmail: form.recipientEmail,
          amountCents: Math.max(100, Math.round(Number(form.amountDollars || 0) * 100)),
          expiresAt: form.expiresAt || null,
        };
    const res = await apiFetch(url, {
      method: editingCardId ? 'PATCH' : 'POST',
      headers: authHeaders,
      body: JSON.stringify(body),
    });
    if (!res.ok) return;
    setModalOpen(false);
    setEditingCardId(null);
    setForm({ name: '', recipientEmail: '', amountDollars: '100', expiresAt: '' });
    await onReload();
  };

  const handleDeleteCard = async (id: string) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/gift-cards/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: authHeaders }
    );
    if (res.ok) {
      setConfirmDeleteKey(null);
      await onReload();
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCard) return;
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/gift-cards/${encodeURIComponent(
        redeemCard.id
      )}/redeem`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amountCents: Math.max(1, Math.round(Number(redeemDollars || 0) * 100)),
          note: redeemNote.trim() || 'Checkout redemption',
        }),
      }
    );
    if (!res.ok) return;
    setRedeemCard(null);
    setRedeemNote('');
    await onReload();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">{t.giftCards.subtitle}</p>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
        >
          <Gift className="w-3.5 h-3.5" />
          {t.giftCards.createBtn}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {giftCards.map((gc) => (
          <div
            key={gc.id}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{gc.name}</div>
                  <div className="text-[11px] text-slate-500">{gc.recipientEmail}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                    gc.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {gc.status}
                </span>
              </div>
              <div className="mt-3 px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800 tracking-wider">
                {gc.code}
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-[11px] text-slate-500">{t.giftCards.balanceLabel}</span>
                <span className="text-base font-bold text-slate-900">
                  {formatMoney(gc.balanceCents, gc.currency)}
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((gc.balanceCents / Math.max(1, gc.initialAmountCents)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {gc.status === 'active' && (
                <button
                  type="button"
                  onClick={() => {
                    setRedeemCard(gc);
                    setRedeemDollars(String(Math.min(25, gc.balanceCents / 100)));
                  }}
                  className="flex-1 py-1.5 text-xs font-medium rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                >
                  {t.giftCards.redeemBtn}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingCardId(gc.id);
                  setForm({
                    name: gc.name,
                    recipientEmail: gc.recipientEmail,
                    amountDollars: String((gc.balanceCents / 100).toFixed(2)),
                    expiresAt: gc.expiresAt || '',
                  });
                  setModalOpen(true);
                }}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                title={L('Editar', 'Editar', 'Edit')}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              {confirmDeleteKey === `gc:${gc.id}` ? (
                <span className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleDeleteCard(gc.id)}
                    className="px-1.5 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                  >
                    {L('Confirmar', 'Confirmar', 'Confirm')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteKey(null)}
                    className="px-1.5 py-1 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteKey(`gc:${gc.id}`)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title={t.common.delete}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
        {giftCards.length === 0 && (
          <div className="col-span-full bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            {t.common.empty}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingCardId ? L('Editar Vale-Presente', 'Editar Tarjeta de Regalo', 'Edit Gift Card') : t.giftCards.createBtn}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingCardId(null);
                }}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Gift card title"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <input
              type="email"
              required
              value={form.recipientEmail}
              onChange={(e) => setForm({ ...form, recipientEmail: e.target.value })}
              placeholder="recipient@example.com"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                min="1"
                value={form.amountDollars}
                onChange={(e) => setForm({ ...form, amountDollars: e.target.value })}
                placeholder={L('Valor ($)', 'Monto ($)', 'Amount ($)')}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <input
                type="date"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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

      {redeemCard && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleRedeem(e)}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t.giftCards.redeemBtn}</h3>
              <button type="button" onClick={() => setRedeemCard(null)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600">
              {redeemCard.name} ({formatMoney(redeemCard.balanceCents, redeemCard.currency)})
            </div>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={redeemCard.balanceCents / 100}
              required
              value={redeemDollars}
              onChange={(e) => setRedeemDollars(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <input
              value={redeemNote}
              onChange={(e) => setRedeemNote(e.target.value)}
              placeholder={L('Referência do pedido / nota', 'Referencia del pedido / nota', 'Order reference / note')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRedeemCard(null)}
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

interface SettingsTabProps {
  token: string;
  locationId: string;
  locale: Locale;
  settings: CrmPaymentsSettings | null;
  onReload: () => Promise<void>;
}

export function PaymentsSettingsTab({
  token,
  locationId,
  locale,
  settings,
  onReload,
}: SettingsTabProps) {
  const t = getCrmS07Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const [section, setSection] = useState<PaymentsSettingsSection>('receipts');
  const [draft, setDraft] = useState<CrmPaymentsSettings | null>(settings);
  const [saved, setSaved] = useState(false);

  React.useEffect(() => {
    setDraft(settings);
  }, [settings]);

  if (!draft) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        {t.common.empty}
      </div>
    );
  }

  const saveSettings = async (next: CrmPaymentsSettings) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/settings`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(next),
      }
    );
    if (res.ok) {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
      await onReload();
    }
  };

  const addZone = () => {
    const z: ShippingZone = {
      id: `zn_${Date.now()}`,
      name: 'Express Region',
      regions: 'BR-SP, BR-RJ',
      rateCents: 2500,
      minOrderCents: 0,
    };
    setDraft({
      ...draft,
      shippingDelivery: {
        ...draft.shippingDelivery,
        zones: [...draft.shippingDelivery.zones, z],
      },
    });
  };

  const addPickup = () => {
    const pk: PickupLocation = {
      id: `pk_${Date.now()}`,
      name: 'Branch Pickup',
      address: 'Av. Paulista 1000, Sao Paulo',
      prepTimeLabel: 'Ready in 1 hour',
      instructions: 'Show order number at reception.',
    };
    setDraft({
      ...draft,
      shippingDelivery: {
        ...draft.shippingDelivery,
        pickupLocations: [...draft.shippingDelivery.pickupLocations, pk],
      },
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
      <aside className="bg-white border border-slate-200 rounded-xl p-2 h-fit space-y-0.5">
        {PAYMENTS_SETTINGS_SECTIONS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition ${
              section === key
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {t.settingsNav[key]}
          </button>
        ))}
      </aside>

      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">{t.settingsNav[section]}</h3>
          <button
            type="button"
            onClick={() => void saveSettings(draft)}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
          >
            {t.common.save}
          </button>
        </div>

        {saved && (
          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
            <Check className="w-3.5 h-3.5" />
            <span>{t.settings.savedMsg}</span>
          </div>
        )}

        {section === 'receipts' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="sm:col-span-2 flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={draft.receipts.enabled}
                onChange={(e) =>
                  setDraft({ ...draft, receipts: { ...draft.receipts, enabled: e.target.checked } })
                }
              />
              {L('Enviar recibos por e-mail automaticamente', 'Enviar recibos por correo automáticamente', 'Auto-send email receipts')}
            </label>
            <input
              value={draft.receipts.title}
              onChange={(e) =>
                setDraft({ ...draft, receipts: { ...draft.receipts, title: e.target.value } })
              }
              placeholder={L('Título', 'Título', 'Title')}
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
            <div className="flex gap-2">
              <input
                value={draft.receipts.prefix}
                onChange={(e) =>
                  setDraft({ ...draft, receipts: { ...draft.receipts, prefix: e.target.value } })
                }
                placeholder="REC-"
                className="w-28 px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
              <input
                type="number"
                value={draft.receipts.nextNumber}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    receipts: { ...draft.receipts, nextNumber: Number(e.target.value) || 1 },
                  })
                }
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <input
              value={draft.receipts.fromName}
              onChange={(e) =>
                setDraft({ ...draft, receipts: { ...draft.receipts, fromName: e.target.value } })
              }
              placeholder={L('Nome do Remetente', 'Nombre del Remitente', 'From Name')}
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
            <input
              value={draft.receipts.fromEmail}
              onChange={(e) =>
                setDraft({ ...draft, receipts: { ...draft.receipts, fromEmail: e.target.value } })
              }
              placeholder={L('E-mail do Remetente', 'Correo del Remitente', 'From Email')}
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
            <input
              value={draft.receipts.subject}
              onChange={(e) =>
                setDraft({ ...draft, receipts: { ...draft.receipts, subject: e.target.value } })
              }
              placeholder={L('Assunto do E-mail', 'Asunto del Correo', 'Email Subject')}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200"
            />
            <textarea
              rows={3}
              value={draft.receipts.notes}
              onChange={(e) =>
                setDraft({ ...draft, receipts: { ...draft.receipts, notes: e.target.value } })
              }
              placeholder={L('Notas do rodapé', 'Notas del pie', 'Footer notes')}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200"
            />
          </div>
        )}

        {section === 'payment_links' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-3">
              <label className="block">
                <span className="text-slate-600 font-medium">
                  {L('Tema', 'Tema', 'Theme')}
                </span>
                <select
                  value={draft.paymentLinks.theme}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      paymentLinks: {
                        ...draft.paymentLinks,
                        theme: e.target.value as 'light' | 'slate' | 'brand',
                      },
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="light">{L('Claro', 'Claro', 'Light')}</option>
                  <option value="slate">{L('Ardósia', 'Pizarra', 'Slate')}</option>
                  <option value="brand">{L('Identidade da Marca', 'Identidad de Marca', 'Brand Board')}</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-slate-600 font-medium">
                    {L('Fundo', 'Fondo', 'Background')}
                  </span>
                  <input
                    type="color"
                    value={draft.paymentLinks.backgroundColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        paymentLinks: { ...draft.paymentLinks, backgroundColor: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-9 rounded border border-slate-200"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600 font-medium">
                    {L('Botão', 'Botón', 'Button')}
                  </span>
                  <input
                    type="color"
                    value={draft.paymentLinks.buttonColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        paymentLinks: { ...draft.paymentLinks, buttonColor: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-9 rounded border border-slate-200"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.paymentLinks.useBrandBoard}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      paymentLinks: { ...draft.paymentLinks, useBrandBoard: e.target.checked },
                    })
                  }
                />
                {t.settings.useBrandBoard}
              </label>
              <textarea
                rows={3}
                value={draft.paymentLinks.customTerms}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    paymentLinks: { ...draft.paymentLinks, customTerms: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>

            <div
              className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4"
              style={{ backgroundColor: draft.paymentLinks.backgroundColor }}
            >
              <div className="space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {t.paymentLinks.previewTitle}
                </div>
                <div className="text-sm font-bold text-slate-900">Growth Retainer Plan</div>
                <div className="text-lg font-extrabold text-slate-900">$1,490.00</div>
                <div className="h-8 rounded border border-slate-200 bg-white/80" />
                <div className="h-8 rounded border border-slate-200 bg-white/80" />
              </div>
              <div className="space-y-2">
                <div
                  className="w-full py-2 text-center rounded-lg text-white font-semibold"
                  style={{ backgroundColor: draft.paymentLinks.buttonColor }}
                >
                  Pay Now
                </div>
                <p className="text-[10px] text-slate-500">{draft.paymentLinks.customTerms}</p>
              </div>
            </div>
          </div>
        )}

        {section === 'miscellaneous_charges' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="sm:col-span-3 flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={draft.miscellaneousCharges.enabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    miscellaneousCharges: {
                      ...draft.miscellaneousCharges,
                      enabled: e.target.checked,
                    },
                  })
                }
              />
              {L(
                'Ativar taxa de processamento / conveniência',
                'Activar cargo de procesamiento / conveniencia',
                'Enable processing / convenience fee'
              )}
            </label>
            <input
              value={draft.miscellaneousCharges.label}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  miscellaneousCharges: { ...draft.miscellaneousCharges, label: e.target.value },
                })
              }
              placeholder={L('Rótulo da taxa', 'Etiqueta del cargo', 'Fee label')}
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
            <input
              type="number"
              step="0.1"
              value={draft.miscellaneousCharges.percentFee}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  miscellaneousCharges: {
                    ...draft.miscellaneousCharges,
                    percentFee: Number(e.target.value) || 0,
                  },
                })
              }
              placeholder="%"
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
            <input
              type="number"
              value={draft.miscellaneousCharges.fixedFeeCents}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  miscellaneousCharges: {
                    ...draft.miscellaneousCharges,
                    fixedFeeCents: Number(e.target.value) || 0,
                  },
                })
              }
              placeholder="Fixed cents"
              className="px-3 py-2 rounded-lg border border-slate-200"
            />
          </div>
        )}

        {section === 'subscriptions' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="text-slate-600">
                {L('Número de tentativas', 'Número de reintentos', 'Retry count')}
              </span>
              <input
                type="number"
                value={draft.subscriptions.retryCount}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    subscriptions: {
                      ...draft.subscriptions,
                      retryCount: Number(e.target.value) || 1,
                    },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </label>
            <label className="block">
              <span className="text-slate-600">
                {L('Intervalo entre tentativas (dias)', 'Intervalo entre reintentos (días)', 'Retry interval (days)')}
              </span>
              <input
                type="number"
                value={draft.subscriptions.retryIntervalDays}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    subscriptions: {
                      ...draft.subscriptions,
                      retryIntervalDays: Number(e.target.value) || 1,
                    },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-slate-600">
                {L('Ação final em caso de falha', 'Acción final en caso de fallo', 'Final failure action')}
              </span>
              <select
                value={draft.subscriptions.finalFailureAction}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    subscriptions: {
                      ...draft.subscriptions,
                      finalFailureAction: e.target.value as 'cancel' | 'mark_unpaid' | 'leave_active',
                    },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
              >
                <option value="cancel">{L('Cancelar assinatura', 'Cancelar suscripción', 'Cancel subscription')}</option>
                <option value="mark_unpaid">{L('Marcar como não paga', 'Marcar como impaga', 'Mark unpaid')}</option>
                <option value="leave_active">{L('Manter ativa', 'Dejar activa', 'Leave active')}</option>
              </select>
            </label>
            <label className="sm:col-span-2 flex items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={draft.subscriptions.autoCreateInvoiceOnFailure}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    subscriptions: {
                      ...draft.subscriptions,
                      autoCreateInvoiceOnFailure: e.target.checked,
                    },
                  })
                }
              />
              {L(
                'Gerar fatura automaticamente em cobrança recusada',
                'Crear factura automáticamente en cobro fallido',
                'Auto-create invoice on failed charge'
              )}
            </label>
          </div>
        )}

        {section === 'taxes' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={draft.taxes.taxId}
                onChange={(e) =>
                  setDraft({ ...draft, taxes: { ...draft.taxes, taxId: e.target.value } })
                }
                placeholder="Tax ID / CNPJ / VAT"
                className="px-3 py-2 rounded-lg border border-slate-200"
              />
              <input
                type="number"
                step="0.1"
                value={draft.taxes.defaultRatePct}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    taxes: { ...draft.taxes, defaultRatePct: Number(e.target.value) || 0 },
                  })
                }
                placeholder={L('Alíquota padrão (%)', 'Tasa predeterminada (%)', 'Default Rate (%)')}
                className="px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <label className="flex items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={draft.taxes.pricesIncludeTax}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    taxes: { ...draft.taxes, pricesIncludeTax: e.target.checked },
                  })
                }
              />
              {L('Os preços já incluem impostos', 'Los precios ya incluyen impuestos', 'Prices already include tax')}
            </label>
          </div>
        )}

        {section === 'shipping_origin' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {(
              [
                ['businessName', 'Business Name'],
                ['phone', 'Phone'],
                ['email', 'Email'],
                ['street1', 'Street 1'],
                ['street2', 'Street 2'],
                ['city', 'City'],
                ['state', 'State'],
                ['country', 'Country'],
                ['zip', 'ZIP / CEP'],
              ] as const
            ).map(([k, label]) => (
              <input
                key={k}
                value={draft.shippingOrigin[k]}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    shippingOrigin: { ...draft.shippingOrigin, [k]: e.target.value },
                  })
                }
                placeholder={label}
                className="px-3 py-2 rounded-lg border border-slate-200"
              />
            ))}
          </div>
        )}

        {section === 'shipping_delivery' && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" /> Shipping Zones
              </div>
              <button
                type="button"
                onClick={addZone}
                className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
              >
                + {t.settings.addZone}
              </button>
            </div>
            <div className="space-y-2">
              {draft.shippingDelivery.zones.map((z, idx) => (
                <div
                  key={z.id}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                >
                  <input
                    value={z.name}
                    onChange={(e) => {
                      const zones = [...draft.shippingDelivery.zones];
                      zones[idx] = { ...z, name: e.target.value };
                      setDraft({ ...draft, shippingDelivery: { ...draft.shippingDelivery, zones } });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                  <input
                    value={z.regions}
                    onChange={(e) => {
                      const zones = [...draft.shippingDelivery.zones];
                      zones[idx] = { ...z, regions: e.target.value };
                      setDraft({ ...draft, shippingDelivery: { ...draft.shippingDelivery, zones } });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                  <input
                    type="number"
                    value={z.rateCents}
                    onChange={(e) => {
                      const zones = [...draft.shippingDelivery.zones];
                      zones[idx] = { ...z, rateCents: Number(e.target.value) || 0 };
                      setDraft({ ...draft, shippingDelivery: { ...draft.shippingDelivery, zones } });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="font-semibold text-slate-800">{t.settings.pickupTitle}</div>
              <button
                type="button"
                onClick={addPickup}
                className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
              >
                + {t.settings.addPickup}
              </button>
            </div>
            <div className="space-y-2">
              {draft.shippingDelivery.pickupLocations.map((pk, idx) => (
                <div
                  key={pk.id}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                >
                  <input
                    value={pk.name}
                    onChange={(e) => {
                      const pickupLocations = [...draft.shippingDelivery.pickupLocations];
                      pickupLocations[idx] = { ...pk, name: e.target.value };
                      setDraft({
                        ...draft,
                        shippingDelivery: { ...draft.shippingDelivery, pickupLocations },
                      });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                  <input
                    value={pk.prepTimeLabel}
                    onChange={(e) => {
                      const pickupLocations = [...draft.shippingDelivery.pickupLocations];
                      pickupLocations[idx] = { ...pk, prepTimeLabel: e.target.value };
                      setDraft({
                        ...draft,
                        shippingDelivery: { ...draft.shippingDelivery, pickupLocations },
                      });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                  <input
                    value={pk.address}
                    onChange={(e) => {
                      const pickupLocations = [...draft.shippingDelivery.pickupLocations];
                      pickupLocations[idx] = { ...pk, address: e.target.value };
                      setDraft({
                        ...draft,
                        shippingDelivery: { ...draft.shippingDelivery, pickupLocations },
                      });
                    }}
                    className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface IntegrationsTabProps {
  token: string;
  locationId: string;
  locale: Locale;
  integrations: CrmPaymentIntegrationView[];
  onReload: () => Promise<void>;
}

export function PaymentsIntegrationsTab({
  token,
  locationId,
  locale,
  integrations,
  onReload,
}: IntegrationsTabProps) {
  const t = getCrmS07Translations(locale);
  const L = (pt: string, es: string, en: string) =>
    locale === 'pt-BR' ? pt : locale === 'es' ? es : en;
  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const [apiKeys, setApiKeys] = useState<Record<string, string>>({});
  const [modes, setModes] = useState<Record<string, 'test' | 'live'>>({});
  const [manualText, setManualText] = useState<Record<string, string>>({});

  const updateGateway = async (
    provider: string,
    payload: {
      enabled?: boolean;
      mode?: 'test' | 'live';
      apiKey?: string;
      manualInstructions?: string;
    }
  ) => {
    const res = await apiFetch(
      `/api/v1/locations/${encodeURIComponent(locationId)}/payments/integrations/${encodeURIComponent(
        provider
      )}`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(payload),
      }
    );
    if (res.ok) {
      setApiKeys((prev) => ({ ...prev, [provider]: '' }));
      await onReload();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">{t.integrations.subtitle}</p>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          AES-256-GCM
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {integrations.map((g) => {
          const modeVal = modes[g.provider] ?? g.mode;
          return (
            <div
              key={g.provider}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      {g.label}
                      {g.region === 'latam_br' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          BR / LATAM
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">{g.methods.join(' · ')}</div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                    g.enabled
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {g.enabled ? 'Connected' : 'Disabled'}
                </span>
              </div>

              {g.provider !== 'manual' ? (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setModes({ ...modes, [g.provider]: 'test' })}
                      className={`px-2.5 py-1 rounded border cursor-pointer ${
                        modeVal === 'test'
                          ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {t.integrations.testMode}
                    </button>
                    <button
                      type="button"
                      onClick={() => setModes({ ...modes, [g.provider]: 'live' })}
                      className={`px-2.5 py-1 rounded border cursor-pointer ${
                        modeVal === 'live'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {t.integrations.liveMode}
                    </button>
                    {g.maskedKey && (
                      <span className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                        <KeyRound className="w-3 h-3" />
                        {g.maskedKey}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={apiKeys[g.provider] ?? ''}
                    onChange={(e) => setApiKeys({ ...apiKeys, [g.provider]: e.target.value })}
                    placeholder={t.integrations.apiKeyPlaceholder}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono text-[11px]"
                  />
                </div>
              ) : (
                <textarea
                  rows={2}
                  value={manualText[g.provider] ?? g.manualInstructions}
                  onChange={(e) => setManualText({ ...manualText, [g.provider]: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                {g.enabled && (
                  <button
                    type="button"
                    onClick={() => void updateGateway(g.provider, { enabled: false })}
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {t.integrations.disconnectBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void updateGateway(g.provider, {
                      enabled: true,
                      mode: modeVal,
                      apiKey: apiKeys[g.provider] || undefined,
                      manualInstructions: manualText[g.provider],
                    })
                  }
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  {t.integrations.connectBtn}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
