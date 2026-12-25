import { Request, RequestHandler, Response, Router } from 'express';
import {
  DOCUMENT_STATUSES,
  DocumentStatus,
  PaymentGatewayProvider,
  SubscriptionStatus,
} from '@kore-base/shared';
import {
  crmS07Store,
  toPublicDocumentDto,
  toPublicInvoiceDto,
  toPublicPaymentLinkDto,
} from '../db/crm-s07-store';
import { dbRepo } from '../db/repository';
import { env } from '../config/env';
import { ReplayGuard, verifyWebhookSignature } from '../security/crypto-shield';
import { CrmAuthenticatedRequest, requireLocationAccess } from '../security/crm-rbac';
import {
  createPublicRouteRateLimitMiddleware,
  createResourceRateLimitMiddleware,
  registerReplayGuardForRedis,
} from '../security/rate-limit-layers';
import { turboStaticBridge } from '../services/turbo-static-bridge';
import { asyncHandler } from '../utils/async-handler';

const DOC_STATUS_SET = new Set<string>(DOCUMENT_STATUSES);
const SUB_STATUS_SET = new Set<string>([
  'active',
  'trialing',
  'past_due',
  'paused',
  'cancelled',
  'expired',
]);

function auditS07(
  req: CrmAuthenticatedRequest,
  start: number,
  action: string,
  resource: string,
  metadata: Record<string, string | number | boolean | null> = {}
): void {
  dbRepo.appendAuditLog({
    actorId: req.auth?.sub ?? null,
    actorEmail: req.auth?.email ?? 'unknown',
    actorRole: req.auth?.role ?? 'unknown',
    action,
    category: 'crm',
    resource,
    status: 'success',
    ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1',
    latencyMs: Math.max(1, Date.now() - start),
    metadata,
  });
}

export function createCrmS07Router(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/locations/:locationId/payments', requireAuth);

  // ==========================================================================
  // INVOICES & ESTIMATES
  // ==========================================================================
  router.get(
    '/locations/:locationId/payments/invoices/kpis',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ kpis: crmS07Store.getInvoicesKpi(req.crmLocation!.id) });
    }
  );

  router.get(
    '/locations/:locationId/payments/invoices/export',
    requireLocationAccess('payments', 'read'),
    createResourceRateLimitMiddleware('export'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const csv = crmS07Store.exportInvoicesCsv(req.crmLocation!.id);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="invoices.csv"');
      res.send(csv);
    }
  );

  router.get(
    '/locations/:locationId/payments/invoices',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const invoices = crmS07Store.listInvoices(req.crmLocation!.id, {
        kind: typeof req.query.kind === 'string' ? req.query.kind : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      res.json({
        invoices,
        kpis: crmS07Store.getInvoicesKpi(req.crmLocation!.id),
      });
    }
  );

  router.post(
    '/locations/:locationId/payments/invoices',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const title = String(req.body?.title || '').trim();
      const contactName = String(req.body?.contactName || '').trim();
      if (!title || !contactName) {
        res.status(400).json({ error: 'title and contactName are required' });
        return;
      }
      const invoice = crmS07Store.createInvoice(req.crmLocation!.id, req.body ?? {});
      auditS07(req, start, 'PAYMENT_INVOICE_CREATED', req.originalUrl, {
        invoiceId: invoice.id,
        kind: invoice.kind,
        amountCents: invoice.amountCents,
      });
      res.status(201).json({ invoice });
    }
  );

  router.patch(
    '/locations/:locationId/payments/invoices/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const updated = crmS07Store.updateInvoice(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: 'Invoice not found' });
        return;
      }
      res.json({ invoice: updated });
    }
  );

  router.post(
    '/locations/:locationId/payments/invoices/:id/record-payment',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const result = crmS07Store.recordInvoicePayment(
        req.crmLocation!.id,
        req.params.id,
        typeof req.body?.amountCents === 'number' ? req.body.amountCents : undefined,
        typeof req.body?.method === 'string' ? req.body.method : 'manual'
      );
      if (!result) {
        res.status(404).json({ error: 'Invoice not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_INVOICE_PAID', req.originalUrl, {
        invoiceId: result.invoice.id,
        amountCents: result.transaction.amountCents,
      });
      res.json(result);
    }
  );

  router.post(
    '/locations/:locationId/payments/invoices/:id/convert',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const invoice = crmS07Store.convertEstimateToInvoice(req.crmLocation!.id, req.params.id);
      if (!invoice) {
        res.status(404).json({ error: 'Estimate not found' });
        return;
      }
      res.status(201).json({ invoice });
    }
  );

  router.post(
    '/locations/:locationId/payments/invoices/:id/duplicate',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const invoice = crmS07Store.duplicateInvoice(req.crmLocation!.id, req.params.id);
      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found' });
        return;
      }
      res.status(201).json({ invoice });
    }
  );

  router.delete(
    '/locations/:locationId/payments/invoices/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deleteInvoice(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Invoice not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_INVOICE_DELETED', req.originalUrl, {
        invoiceId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  // ==========================================================================
  // DOCUMENTS & CONTRACTS
  // ==========================================================================
  router.get(
    '/locations/:locationId/payments/documents',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const documents = crmS07Store.listDocuments(req.crmLocation!.id, {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        templatesOnly: req.query.templatesOnly === 'true',
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      const allNonTpl = crmS07Store.listDocuments(req.crmLocation!.id, { templatesOnly: false });
      res.json({
        documents,
        counts: {
          draft: allNonTpl.filter((d) => d.status === 'draft').length,
          waiting_for_others: allNonTpl.filter((d) => d.status === 'waiting_for_others').length,
          completed: allNonTpl.filter((d) => d.status === 'completed').length,
          declined_void: allNonTpl.filter((d) => d.status === 'declined_void').length,
          archived: allNonTpl.filter((d) => d.status === 'archived').length,
        },
      });
    }
  );

  router.post(
    '/locations/:locationId/payments/documents',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'title is required' });
        return;
      }
      const doc = crmS07Store.createDocument(req.crmLocation!.id, req.body ?? {});
      res.status(201).json({ document: doc });
    }
  );

  router.patch(
    '/locations/:locationId/payments/documents/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const body = req.body ?? {};
      if (body.status !== undefined && !DOC_STATUS_SET.has(String(body.status))) {
        res.status(400).json({ error: 'Invalid document status' });
        return;
      }
      const updated = crmS07Store.updateDocument(req.crmLocation!.id, req.params.id, body);
      if (!updated) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_DOCUMENT_UPDATED', req.originalUrl, {
        documentId: updated.id,
      });
      res.json({ document: updated });
    }
  );

  router.delete(
    '/locations/:locationId/payments/documents/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deleteDocument(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_DOCUMENT_DELETED', req.originalUrl, {
        documentId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  router.patch(
    '/locations/:locationId/payments/documents/:id/status',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const status = String(req.body?.status || '');
      if (!DOC_STATUS_SET.has(status)) {
        res.status(400).json({ error: 'Invalid document status' });
        return;
      }
      const updated = crmS07Store.updateDocumentStatus(
        req.crmLocation!.id,
        req.params.id,
        status as DocumentStatus
      );
      if (!updated) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      res.json({ document: updated });
    }
  );

  router.post(
    '/locations/:locationId/payments/documents/:id/sign',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const signerName = String(req.body?.signerName || '').trim();
      const signerEmail = String(req.body?.signerEmail || '').trim();
      const signatureText = String(req.body?.signatureText || signerName).trim();
      if (!signerName || !signerEmail) {
        res.status(400).json({ error: 'signerName and signerEmail are required' });
        return;
      }
      const signedResult = crmS07Store.signDocument(req.crmLocation!.id, req.params.id, {
        signerName,
        signerEmail,
        signatureText,
        ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1',
        allowUnassignedInternal: true,
      });
      if (signedResult.ok === false) {
        res.status(signedResult.status).json({ error: signedResult.error });
        return;
      }
      auditS07(req, start, 'PAYMENT_DOCUMENT_SIGNED', req.originalUrl, {
        documentId: signedResult.document.id,
        sha256Hash: signedResult.document.sha256Hash,
      });
      res.json({ document: signedResult.document });
    }
  );

  // ==========================================================================
  // ORDERS & ABANDONED CHECKOUTS
  // ==========================================================================
  router.get(
    '/locations/:locationId/payments/orders',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        orders: crmS07Store.listOrders(req.crmLocation!.id),
        abandonedCheckouts: crmS07Store.listAbandonedCheckouts(req.crmLocation!.id),
      });
    }
  );

  router.patch(
    '/locations/:locationId/payments/orders/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const updated = crmS07Store.updateOrder(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_ORDER_UPDATED', req.originalUrl, {
        orderId: updated.id,
      });
      res.json({ order: updated });
    }
  );

  router.delete(
    '/locations/:locationId/payments/orders/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deleteOrder(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_ORDER_DELETED', req.originalUrl, {
        orderId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/payments/abandoned-checkouts/:id/recover',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const row = crmS07Store.markAbandonedRecovered(req.crmLocation!.id, req.params.id);
      if (!row) {
        res.status(404).json({ error: 'Abandoned checkout not found' });
        return;
      }
      res.json({ abandonedCheckout: row });
    }
  );

  // ==========================================================================
  // SUBSCRIPTIONS, PAYMENT LINKS, TRANSACTIONS
  // ==========================================================================
  router.get(
    '/locations/:locationId/payments/subscriptions',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ subscriptions: crmS07Store.listSubscriptions(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/payments/subscriptions',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const customerName = String(req.body?.customerName || '').trim();
      const planName = String(req.body?.planName || '').trim();
      if (!customerName || !planName) {
        res.status(400).json({ error: 'customerName and planName are required' });
        return;
      }
      const subscription = crmS07Store.createSubscription(req.crmLocation!.id, req.body ?? {});
      res.status(201).json({ subscription });
    }
  );

  router.patch(
    '/locations/:locationId/payments/subscriptions/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const body = req.body ?? {};
      if (body.status !== undefined && !SUB_STATUS_SET.has(String(body.status))) {
        res.status(400).json({ error: 'Invalid subscription status' });
        return;
      }
      const updated = crmS07Store.updateSubscription(req.crmLocation!.id, req.params.id, body);
      if (!updated) {
        res.status(404).json({ error: 'Subscription not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_SUBSCRIPTION_UPDATED', req.originalUrl, {
        subscriptionId: updated.id,
      });
      res.json({ subscription: updated });
    }
  );

  router.delete(
    '/locations/:locationId/payments/subscriptions/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deleteSubscription(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Subscription not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_SUBSCRIPTION_DELETED', req.originalUrl, {
        subscriptionId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  router.patch(
    '/locations/:locationId/payments/subscriptions/:id/status',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const status = String(req.body?.status || '');
      if (!SUB_STATUS_SET.has(status)) {
        res.status(400).json({ error: 'Invalid subscription status' });
        return;
      }
      const updated = crmS07Store.updateSubscriptionStatus(
        req.crmLocation!.id,
        req.params.id,
        status as SubscriptionStatus
      );
      if (!updated) {
        res.status(404).json({ error: 'Subscription not found' });
        return;
      }
      res.json({ subscription: updated });
    }
  );

  router.get(
    '/locations/:locationId/payments/links',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ paymentLinks: crmS07Store.listPaymentLinks(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/payments/links',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const paymentLink = crmS07Store.createPaymentLink(req.crmLocation!.id, req.body ?? {});
      res.status(201).json({ paymentLink });
    }
  );

  router.patch(
    '/locations/:locationId/payments/links/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const updated = crmS07Store.updatePaymentLink(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: 'Payment link not found' });
        return;
      }
      res.json({ paymentLink: updated });
    }
  );

  router.delete(
    '/locations/:locationId/payments/links/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deletePaymentLink(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Payment link not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_LINK_DELETED', req.originalUrl, {
        paymentLinkId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/payments/transactions/export',
    requireLocationAccess('payments', 'read'),
    createResourceRateLimitMiddleware('export'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const csv = crmS07Store.exportTransactionsCsv(req.crmLocation!.id);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="transactions.csv"');
      res.send(csv);
    }
  );

  router.get(
    '/locations/:locationId/payments/transactions',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ transactions: crmS07Store.listTransactions(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/payments/transactions/import',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      const imported = crmS07Store.importTransactions(req.crmLocation!.id, rows);
      res.status(201).json({ imported });
    }
  );

  router.post(
    '/locations/:locationId/payments/transactions/:id/refund',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const refunded = crmS07Store.refundTransaction(req.crmLocation!.id, req.params.id);
      if (!refunded) {
        res.status(404).json({ error: 'Transaction not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_TRANSACTION_REFUNDED', req.originalUrl, {
        transactionId: refunded.id,
        amountCents: refunded.amountCents,
      });
      res.json({ transaction: refunded });
    }
  );

  // ==========================================================================
  // PRODUCTS, COLLECTIONS, INVENTORY & TURBO-STATIC STORE SYNC
  // ==========================================================================
  router.get(
    '/locations/:locationId/payments/products',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        products: crmS07Store.listProducts(req.crmLocation!.id),
        collections: crmS07Store.listCollections(req.crmLocation!.id),
      });
    }
  );

  router.post(
    '/locations/:locationId/payments/products',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'title is required' });
        return;
      }
      const product = crmS07Store.createProduct(req.crmLocation!.id, req.body ?? {});
      res.status(201).json({ product });
    }
  );

  router.patch(
    '/locations/:locationId/payments/products/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const updated = crmS07Store.updateProduct(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_PRODUCT_UPDATED', req.originalUrl, {
        productId: updated.id,
      });
      res.json({ product: updated });
    }
  );

  router.delete(
    '/locations/:locationId/payments/products/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deleteProduct(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_PRODUCT_DELETED', req.originalUrl, {
        productId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/payments/collections',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const collection = crmS07Store.createCollection(req.crmLocation!.id, name);
      auditS07(req, start, 'PAYMENT_COLLECTION_CREATED', req.originalUrl, {
        collectionId: collection.id,
      });
      res.status(201).json({ collection });
    }
  );

  router.patch(
    '/locations/:locationId/payments/collections/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = String(req.body?.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'name is required' });
        return;
      }
      const collection = crmS07Store.updateCollection(req.crmLocation!.id, req.params.id, name);
      if (!collection) {
        res.status(404).json({ error: 'Collection not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_COLLECTION_UPDATED', req.originalUrl, {
        collectionId: collection.id,
      });
      res.json({ collection });
    }
  );

  router.delete(
    '/locations/:locationId/payments/collections/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deleteCollection(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Collection not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_COLLECTION_DELETED', req.originalUrl, {
        collectionId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  router.patch(
    '/locations/:locationId/payments/products/:productId/variants/:variantId/stock',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const product = crmS07Store.adjustVariantStock(
        req.crmLocation!.id,
        req.params.productId,
        req.params.variantId,
        Number(req.body?.stock) || 0
      );
      if (!product) {
        res.status(404).json({ error: 'Product or variant not found' });
        return;
      }
      res.json({ product });
    }
  );

  router.post(
    '/locations/:locationId/payments/products/sync-turbo-static',
    requireLocationAccess('payments', 'write'),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const start = Date.now();
      const locId = req.crmLocation!.id;
      const storeProducts = crmS07Store
        .listProducts(locId)
        .filter((p) => p.includeInOnlineStore)
        .map((p) => ({
          external_id: p.id,
          title: p.title,
          description: p.description,
          collection: p.collection,
          prices: p.prices,
          variants: p.variants,
        }));

      let remoteStatus: 'synced' | 'queued_local_fallback' = 'synced';
      try {
        await turboStaticBridge.syncCommerceCatalog(locId, { products: storeProducts });
      } catch {
        remoteStatus = 'queued_local_fallback';
      }
      const syncedCount = crmS07Store.markProductsSynced(locId);
      auditS07(req, start, 'PAYMENT_PRODUCTS_SYNCED_TURBO_STATIC', req.originalUrl, {
        syncedCount,
        remoteStatus,
      });
      res.json({ syncedCount, remoteStatus });
    })
  );

  // ==========================================================================
  // COUPONS & GIFT CARDS
  // ==========================================================================
  router.get(
    '/locations/:locationId/payments/coupons',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({
        coupons: crmS07Store.listCoupons(
          req.crmLocation!.id,
          typeof req.query.status === 'string' ? req.query.status : undefined
        ),
      });
    }
  );

  router.post(
    '/locations/:locationId/payments/coupons',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const code = String(req.body?.code || '').trim();
      if (!name || !code) {
        res.status(400).json({ error: 'name and code are required' });
        return;
      }
      const coupon = crmS07Store.createCoupon(req.crmLocation!.id, req.body ?? {});
      res.status(201).json({ coupon });
    }
  );

  router.patch(
    '/locations/:locationId/payments/coupons/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const coupon = crmS07Store.updateCoupon(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!coupon) {
        res.status(404).json({ error: 'Coupon not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_COUPON_UPDATED', req.originalUrl, {
        couponId: coupon.id,
      });
      res.json({ coupon });
    }
  );

  router.delete(
    '/locations/:locationId/payments/coupons/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deleteCoupon(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Coupon not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_COUPON_DELETED', req.originalUrl, {
        couponId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  router.get(
    '/locations/:locationId/payments/gift-cards',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ giftCards: crmS07Store.listGiftCards(req.crmLocation!.id) });
    }
  );

  router.post(
    '/locations/:locationId/payments/gift-cards',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '').trim();
      const recipientEmail = String(req.body?.recipientEmail || '').trim();
      if (!name || !recipientEmail) {
        res.status(400).json({ error: 'name and recipientEmail are required' });
        return;
      }
      const giftCard = crmS07Store.createGiftCard(req.crmLocation!.id, req.body ?? {});
      res.status(201).json({ giftCard });
    }
  );

  router.patch(
    '/locations/:locationId/payments/gift-cards/:id',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const giftCard = crmS07Store.updateGiftCard(req.crmLocation!.id, req.params.id, req.body ?? {});
      if (!giftCard) {
        res.status(404).json({ error: 'Gift card not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_GIFT_CARD_UPDATED', req.originalUrl, {
        giftCardId: giftCard.id,
      });
      res.json({ giftCard });
    }
  );

  router.delete(
    '/locations/:locationId/payments/gift-cards/:id',
    requireLocationAccess('payments', 'delete'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (!crmS07Store.deleteGiftCard(req.crmLocation!.id, req.params.id)) {
        res.status(404).json({ error: 'Gift card not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_GIFT_CARD_DELETED', req.originalUrl, {
        giftCardId: req.params.id,
      });
      res.json({ deleted: true });
    }
  );

  router.post(
    '/locations/:locationId/payments/gift-cards/:id/redeem',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const card = crmS07Store.redeemGiftCard(
        req.crmLocation!.id,
        req.params.id,
        Number(req.body?.amountCents) || 0,
        typeof req.body?.note === 'string' ? req.body.note : 'Checkout redemption'
      );
      if (!card) {
        res.status(400).json({ error: 'Insufficient gift card balance or card inactive' });
        return;
      }
      res.json({ giftCard: card });
    }
  );

  // ==========================================================================
  // SETTINGS (ALL 7 SUB-SCREENS) & INTEGRATIONS (AES-256-GCM)
  // ==========================================================================
  router.get(
    '/locations/:locationId/payments/settings',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ settings: crmS07Store.getSettings(req.crmLocation!.id) });
    }
  );

  router.patch(
    '/locations/:locationId/payments/settings',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const settings = crmS07Store.updateSettings(req.crmLocation!.id, req.body ?? {});
      auditS07(req, start, 'PAYMENT_SETTINGS_UPDATED', req.originalUrl, {});
      res.json({ settings });
    }
  );

  router.get(
    '/locations/:locationId/payments/integrations',
    requireLocationAccess('payments', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      res.json({ integrations: crmS07Store.listIntegrations(req.crmLocation!.id) });
    }
  );

  router.patch(
    '/locations/:locationId/payments/integrations/:provider',
    requireLocationAccess('payments', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const updated = crmS07Store.updateIntegration(
        req.crmLocation!.id,
        req.params.provider as PaymentGatewayProvider | 'manual',
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Payment gateway not found' });
        return;
      }
      auditS07(req, start, 'PAYMENT_INTEGRATION_UPDATED', req.originalUrl, {
        provider: updated.provider,
        enabled: updated.enabled,
        mode: updated.mode,
      });
      res.json({ integration: updated });
    }
  );

  return router;
}

// Public invoice, document signing & payment link endpoints (/api/public/pay)
export function createPublicPaymentsRouter(options?: { webhookSecret?: string }): Router {
  const router = Router();
  const paymentWebhookReplayGuard = new ReplayGuard(300_000, 10_000);
  registerReplayGuardForRedis(paymentWebhookReplayGuard, 'kore:replay:pay_wh');
  const publicPayLimiter = createPublicRouteRateLimitMiddleware('pay');

  router.use((req: Request, res: Response, next) => {
    if (req.path === '/webhook/confirm') {
      next();
      return;
    }
    publicPayLimiter(req, res, next);
  });

  router.get('/invoice/:token', (req: Request, res: Response) => {
    const inv = crmS07Store.getPublicInvoice(req.params.token);
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    res.json({ invoice: toPublicInvoiceDto(inv) });
  });

  /**
   * Public checkout initiation ONLY — creates a pending checkout session/intent.
   * Never marks an invoice as paid without signed payment gateway settlement.
   */
  router.post('/invoice/:token/pay', (req: Request, res: Response) => {
    const result = crmS07Store.createPublicInvoiceCheckoutSession(
      req.params.token,
      typeof req.body?.method === 'string' ? req.body.method : 'card'
    );
    if (!result) {
      res.status(400).json({ error: 'Invoice cannot be paid' });
      return;
    }
    res.status(202).json({
      status: 'checkout_session_created',
      checkoutSession: result.checkoutSession,
      invoice: toPublicInvoiceDto(result.invoice),
    });
  });

  /**
   * Signed gateway settlement webhook (HMAC-SHA256 + anti-replay).
   */
  router.post(
    '/webhook/confirm',
    asyncHandler<Request & { rawBody?: Buffer }>(async (req, res: Response) => {
    const secret = options?.webhookSecret || env.WEBHOOK_SECRET;
    const rawBody =
      req.rawBody ??
      Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}), 'utf8');
    const timestamp = String(req.headers['x-webhook-timestamp'] || '');
    const signature = String(req.headers['x-webhook-signature'] || '');
    const verified = verifyWebhookSignature(rawBody, signature, secret, Number(timestamp), 300);
    if (!verified.valid) {
      res.status(401).json({ error: verified.reason || 'Invalid payment webhook signature' });
      return;
    }
    if (!(await paymentWebhookReplayGuard.checkAndRememberAsync(`pay:${timestamp}:${signature}`))) {
      res.status(409).json({ error: 'Payment webhook replay detected' });
      return;
    }
    const settled = crmS07Store.confirmSignedInvoicePayment({
      checkoutSessionId:
        typeof req.body?.checkoutSessionId === 'string' ? req.body.checkoutSessionId : undefined,
      invoiceToken: typeof req.body?.invoiceToken === 'string' ? req.body.invoiceToken : undefined,
      amountCents: typeof req.body?.amountCents === 'number' ? req.body.amountCents : undefined,
      method: typeof req.body?.method === 'string' ? req.body.method : undefined,
    });
    if (!settled) {
      res.status(400).json({ error: 'Invoice checkout session invalid, expired, or already paid' });
      return;
    }
    res.status(200).json({
      invoice: toPublicInvoiceDto(settled.invoice),
      transaction: {
        id: settled.transaction.id,
        receiptNumber: settled.transaction.receiptNumber,
        amountCents: settled.transaction.amountCents,
        currency: settled.transaction.currency,
        method: settled.transaction.method,
        status: settled.transaction.status,
        transactionDate: settled.transaction.transactionDate,
      },
    });
    })
  );

  router.get('/document/:token', (req: Request, res: Response) => {
    const doc = crmS07Store.getPublicDocument(req.params.token);
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    res.json({ document: toPublicDocumentDto(doc) });
  });

  router.post('/document/:token/sign', (req: Request, res: Response) => {
    const doc = crmS07Store.getPublicDocument(req.params.token);
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    const signerName = String(req.body?.signerName || '').trim();
    const signerEmail = String(req.body?.signerEmail || '').trim();
    if (!signerName || !signerEmail) {
      res.status(400).json({ error: 'signerName and signerEmail are required' });
      return;
    }
    const signedResult = crmS07Store.signDocument(doc.locationId, doc.id, {
      signerName,
      signerEmail,
      signatureText: String(req.body?.signatureText || signerName),
      ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1',
      allowUnassignedInternal: false,
    });
    if (signedResult.ok === false) {
      res.status(signedResult.status).json({ error: signedResult.error });
      return;
    }
    res.json({ document: toPublicDocumentDto(signedResult.document) });
  });

  router.get('/link/:slug', (req: Request, res: Response) => {
    const link = crmS07Store.getPublicPaymentLink(req.params.slug);
    if (!link) {
      res.status(404).json({ error: 'Payment link not found' });
      return;
    }
    res.json({ paymentLink: toPublicPaymentLinkDto(link) });
  });

  return router;
}
