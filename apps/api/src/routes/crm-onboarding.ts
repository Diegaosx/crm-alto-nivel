import crypto from 'node:crypto';
import { RequestHandler, Response, Router } from 'express';
import { asyncHandler } from '../utils/async-handler';
import {
  DEFAULT_PIPELINE_STAGES_BY_LOCALE,
  LLMProviderId,
  Locale,
  ONBOARDING_CALL_BONUS_CENTS,
  ONBOARDING_CLIENT_VOLUMES,
  ONBOARDING_INDUSTRIES,
  ONBOARDING_QUICK_WIN_BONUS_CENTS,
  ONBOARDING_TOOL_OPTIONS,
  ONBOARDING_TRIAL_SKIP_BONUS_CENTS,
  ONBOARDING_USAGE_MODELS,
  ONBOARDING_WELCOME_CREDIT_CENTS,
  OnboardingAnswers,
  OnboardingAssetsManifest,
  OnboardingChatMessage,
  OnboardingClientVolumeKey,
  OnboardingIndustryKey,
  OnboardingQuickWinRecords,
  OnboardingUsageModelKey,
  buildOnboardingAssetsManifest,
  buildWalletChecklist,
  getCrmOnboardingTranslations,
  normalizeCrmLocale,
} from '@kore-base/shared';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { sanitizeInput } from '../security/crypto-shield';
import { createAiGuardMiddleware } from '../security/rate-limit-layers';
import { CrmAuthenticatedRequest, requireLocationAccess } from '../security/crm-rbac';
import { executeLlmPrompt } from '../services/llm-gateway';
import { turboStaticBridge } from '../services/turbo-static-bridge';

const USAGE_MODEL_SET = new Set<string>(ONBOARDING_USAGE_MODELS);
const INDUSTRY_SET = new Set<string>(ONBOARDING_INDUSTRIES);
const VOLUME_SET = new Set<string>(ONBOARDING_CLIENT_VOLUMES);
const TOOL_ID_SET = new Set<string>(ONBOARDING_TOOL_OPTIONS.map((t) => t.id));

function getReqLocale(req: CrmAuthenticatedRequest): Locale {
  const q = req.query?.locale;
  if (typeof q === 'string' && q.trim()) return normalizeCrmLocale(q);
  const bodyLoc = req.body?.locale;
  if (typeof bodyLoc === 'string' && bodyLoc.trim()) return normalizeCrmLocale(bodyLoc);
  const accept = req.headers['accept-language'];
  if (typeof accept === 'string' && accept.trim()) {
    return normalizeCrmLocale(accept.split(',')[0]);
  }
  return req.crmLocation?.platformLocale ?? 'pt-BR';
}

function getClientIp(req: CrmAuthenticatedRequest): string {
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function auditOnboarding(
  req: CrmAuthenticatedRequest,
  start: number,
  entry: {
    action: string;
    category: 'crm' | 'wallet' | 'turbo_static' | 'llm';
    resource: string;
    status: 'success' | 'warning' | 'error';
    metadata?: Record<string, string | number | boolean | null>;
  }
): void {
  dbRepo.appendAuditLog({
    actorId: req.auth?.sub ?? null,
    actorEmail: req.auth?.email ?? 'unknown',
    actorRole: req.auth?.role ?? 'unknown',
    action: entry.action,
    category: entry.category,
    resource: entry.resource,
    status: entry.status,
    ipAddress: getClientIp(req),
    latencyMs: Math.max(1, Date.now() - start),
    agencyId: req.crmAgency?.id ?? req.crmLocation?.agencyId ?? null,
    locationId: req.crmLocation?.id ?? null,
    metadata: entry.metadata ?? {},
  });
}

function readQuickWinRecords(provisionedAssets: Record<string, unknown>): OnboardingQuickWinRecords {
  const raw = provisionedAssets?.quickWinRecords;
  if (raw && typeof raw === 'object') {
    const obj = raw as Partial<OnboardingQuickWinRecords>;
    return {
      contacts: Array.isArray(obj.contacts) ? obj.contacts : [],
      calendars: Array.isArray(obj.calendars) ? obj.calendars : [],
      pipelines: Array.isArray(obj.pipelines) ? obj.pipelines : [],
      skippedWins: Array.isArray(obj.skippedWins) ? obj.skippedWins : [],
    };
  }
  return { contacts: [], calendars: [], pipelines: [], skippedWins: [] };
}

function readChatHistory(provisionedAssets: Record<string, unknown>): OnboardingChatMessage[] {
  const raw = provisionedAssets?.chatHistory;
  return Array.isArray(raw) ? (raw as OnboardingChatMessage[]) : [];
}

function readManifest(provisionedAssets: Record<string, unknown>): OnboardingAssetsManifest | null {
  const raw = provisionedAssets?.assetsManifest;
  if (raw && typeof raw === 'object' && 'categories' in raw && Array.isArray((raw as OnboardingAssetsManifest).categories)) {
    return raw as OnboardingAssetsManifest;
  }
  return null;
}

function extractLocationDomain(website: string, email: string): string {
  const cleanWeb = website.trim();
  if (cleanWeb) {
    try {
      const normalized = cleanWeb.startsWith('http') ? cleanWeb : `https://${cleanWeb}`;
      return new URL(normalized).hostname.replace(/^www\./, '');
    } catch {
      return cleanWeb.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    }
  }
  const emailParts = email.split('@');
  if (emailParts.length === 2 && emailParts[1]) {
    return emailParts[1].toLowerCase();
  }
  return '';
}

function generateShortId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function createCrmOnboardingRouter(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use('/locations/:locationId/onboarding', requireAuth);

  // --------------------------------------------------------------------------
  // GET /api/v1/locations/:locationId/onboarding/blueprint
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/onboarding/blueprint',
    requireLocationAccess('launchpad', 'read'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const loc = req.crmLocation!;
      const onboarding = crmStore.getOrCreateOnboardingState(loc.id)!;
      const wallet = crmStore.getOrCreateLocationWallet(loc.id)!;
      const transactions = crmStore.listWalletTransactions(loc.id, 50);

      // Sync walletStepsCompleted with actual wallet transactions defensively
      const txTypes = new Set(transactions.map((tx) => tx.type));
      const mergedSteps = new Set(onboarding.quickWins.walletStepsCompleted);
      if (txTypes.has('welcome_credit')) mergedSteps.add('welcome_credit');
      if (txTypes.has('quick_win_bonus')) mergedSteps.add('quick_win_bonus');
      if (txTypes.has('onboarding_call_bonus')) mergedSteps.add('onboarding_call_bonus');
      if (txTypes.has('trial_skip_bonus')) mergedSteps.add('trial_skip_bonus');

      const normalizedSteps = Array.from(mergedSteps);
      const manifest = readManifest(onboarding.provisionedAssets);
      const createdRecords = readQuickWinRecords(onboarding.provisionedAssets);
      const chatHistory = readChatHistory(onboarding.provisionedAssets);
      const walletChecklist = buildWalletChecklist(normalizedSteps);

      const actorUser = req.auth?.sub ? dbRepo.findUserById(req.auth.sub) : null;
      const fullName = actorUser?.name || req.auth?.email?.split('@')[0] || 'User';
      const userFirstName = fullName.split(/\s+/)[0] || fullName;
      const userInitials = fullName
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join('');

      res.json({
        onboarding: {
          ...onboarding,
          quickWins: {
            ...onboarding.quickWins,
            walletStepsCompleted: normalizedSteps,
          },
        },
        wallet,
        transactions,
        assetsManifest: manifest,
        walletChecklist,
        createdRecords,
        chatHistory,
        locationDomain: extractLocationDomain(loc.website, loc.email || req.auth?.email || ''),
        userFirstName,
        userInitials: userInitials || 'U',
        turboStaticConnected: turboStaticBridge.isConfigured(),
      });
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/v1/locations/:locationId/onboarding/answers (supports Change)
  // --------------------------------------------------------------------------
  router.post(
    '/locations/:locationId/onboarding/answers',
    requireLocationAccess('launchpad', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const loc = req.crmLocation!;
      const patch: OnboardingAnswers = {};

      if (req.body?.usageModel !== undefined) {
        const val = String(req.body.usageModel);
        if (!USAGE_MODEL_SET.has(val)) {
          res.status(400).json({ error: 'Invalid usageModel option' });
          return;
        }
        patch.usageModel = val as OnboardingUsageModelKey;
      }

      if (req.body?.industry !== undefined) {
        const val = String(req.body.industry);
        if (!INDUSTRY_SET.has(val)) {
          res.status(400).json({ error: 'Invalid industry option' });
          return;
        }
        patch.industry = val as OnboardingIndustryKey;
      }

      if (req.body?.clientVolume !== undefined) {
        const val = String(req.body.clientVolume);
        if (!VOLUME_SET.has(val)) {
          res.status(400).json({ error: 'Invalid clientVolume option' });
          return;
        }
        patch.clientVolume = val as OnboardingClientVolumeKey;
      }

      if (req.body?.currentTools !== undefined) {
        if (!Array.isArray(req.body.currentTools)) {
          res.status(400).json({ error: 'currentTools must be an array' });
          return;
        }
        patch.currentTools = req.body.currentTools
          .map((t: unknown) => sanitizeInput(t, 48).toLowerCase())
          .filter((id: string) => TOOL_ID_SET.has(id));
        patch.toolsSkipped = false;
      }

      if (req.body?.toolsSkipped === true) {
        patch.toolsSkipped = true;
        patch.currentTools = [];
      }

      const updated = crmStore.updateOnboardingState(loc.id, {
        answers: patch as Record<string, unknown>,
      });

      if (patch.industry) {
        crmStore.updateLocation(loc.id, { niche: patch.industry });
      }

      auditOnboarding(req, start, {
        action: 'ONBOARDING_ANSWER_UPDATED',
        category: 'crm',
        resource: `/api/v1/locations/${loc.id}/onboarding/answers`,
        status: 'success',
        metadata: {
          locationId: loc.id,
          updatedKeys: Object.keys(patch).join(','),
        },
      });

      res.json({ onboarding: updated });
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/v1/locations/:locationId/onboarding/provision (63 Assets + $2)
  // --------------------------------------------------------------------------
  router.post(
    '/locations/:locationId/onboarding/provision',
    requireLocationAccess('launchpad', 'write'),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const start = Date.now();
      const loc = req.crmLocation!;
      const locale = getReqLocale(req);
      const existing = crmStore.getOrCreateOnboardingState(loc.id)!;
      const answers = existing.answers as OnboardingAnswers;

      const requestedIndustry =
        typeof req.body?.industry === 'string' && INDUSTRY_SET.has(req.body.industry)
          ? (req.body.industry as OnboardingIndustryKey)
          : answers.industry && INDUSTRY_SET.has(answers.industry)
            ? answers.industry
            : 'other';

      let turboStaticSynced = false;
      let turboStaticSiteId: string | null = loc.turboStaticSiteId;

      if (turboStaticBridge.isConfigured()) {
        try {
          const bridgeResult = await turboStaticBridge.provisionOnboardingSites({
            locationId: loc.id,
            industry: requestedIndustry,
            locale,
            ownerEmail: req.auth?.email,
            agencyId: loc.agencyId,
          });
          turboStaticSynced = true;
          const returnedSiteId =
            typeof bridgeResult?.site_id === 'string'
              ? bridgeResult.site_id
              : typeof bridgeResult?.siteId === 'string'
                ? bridgeResult.siteId
                : null;
          if (returnedSiteId) {
            turboStaticSiteId = returnedSiteId;
            crmStore.updateLocation(loc.id, { turboStaticSiteId: returnedSiteId });
          }
        } catch {
          // Graceful fallback when Turbo-Static service is offline during standalone dev/tests
          turboStaticSynced = false;
        }
      }

      const manifest = buildOnboardingAssetsManifest({
        industry: requestedIndustry,
        locale,
        turboStaticSynced,
        turboStaticSiteId,
      });

      // Ensure $2.00 welcome credit is credited idempotently (never double-credit)
      const existingTxs = crmStore.listWalletTransactions(loc.id, 100);
      const hasWelcomeTx = existingTxs.some((tx) => tx.type === 'welcome_credit');
      let wallet = crmStore.getOrCreateLocationWallet(loc.id)!;
      if (!hasWelcomeTx) {
        const creditRes = crmStore.recordWalletTransaction({
          locationId: loc.id,
          type: 'welcome_credit',
          amountCents: ONBOARDING_WELCOME_CREDIT_CENTS,
          description: 'Starter welcome credit applied during onboarding provisioning',
          metadata: { source: 'onboarding_provision', assetsCount: manifest.totalCount },
        });
        if (creditRes.ok) {
          wallet = creditRes.wallet;
        }
      }

      const stepsSet = new Set(existing.quickWins.walletStepsCompleted);
      stepsSet.add('welcome_credit');

      const updated = crmStore.updateOnboardingState(loc.id, {
        answers: { ...existing.answers, industry: requestedIndustry },
        provisionedAssets: {
          ...existing.provisionedAssets,
          assetsManifest: manifest,
          provisionedAt: manifest.provisionedAt,
          totalAssetsCount: manifest.totalCount,
          turboStaticSynced,
          turboStaticSiteId,
        },
        quickWins: {
          ...existing.quickWins,
          walletStepsCompleted: Array.from(stepsSet),
        },
      })!;

      crmStore.updateLocation(loc.id, { niche: requestedIndustry });

      auditOnboarding(req, start, {
        action: 'ONBOARDING_ASSETS_PROVISIONED',
        category: turboStaticSynced ? 'turbo_static' : 'crm',
        resource: `/api/v1/locations/${loc.id}/onboarding/provision`,
        status: 'success',
        metadata: {
          locationId: loc.id,
          industry: requestedIndustry,
          totalAssets: manifest.totalCount,
          categories: manifest.categoriesCount,
          turboStaticSynced,
        },
      });

      res.json({
        onboarding: updated,
        wallet,
        transactions: crmStore.listWalletTransactions(loc.id, 50),
        assetsManifest: manifest,
        walletChecklist: buildWalletChecklist(updated.quickWins.walletStepsCompleted),
        turboStaticSynced,
      });
    })
  );

  // --------------------------------------------------------------------------
  // POST /api/v1/locations/:locationId/onboarding/quick-win (+$15 idempotent)
  // --------------------------------------------------------------------------
  router.post(
    '/locations/:locationId/onboarding/quick-win',
    requireLocationAccess('launchpad', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const loc = req.crmLocation!;
      const locale = getReqLocale(req);
      const t = getCrmOnboardingTranslations(locale);
      const type = String(req.body?.type || '');
      const action = req.body?.action === 'skip' ? 'skip' : 'complete';

      if (type !== 'contact' && type !== 'calendar' && type !== 'pipeline') {
        res.status(400).json({ error: 'type must be contact, calendar, or pipeline' });
        return;
      }

      const existing = crmStore.getOrCreateOnboardingState(loc.id)!;
      const records = readQuickWinRecords(existing.provisionedAssets);
      const nextQuickWins = { ...existing.quickWins };
      const payload = (req.body?.payload && typeof req.body.payload === 'object'
        ? req.body.payload
        : {}) as Record<string, unknown>;

      let createdRecord: unknown = null;

      if (action === 'skip') {
        if (!records.skippedWins.includes(type)) {
          records.skippedWins.push(type);
        }
        if (type === 'contact') nextQuickWins.contactDone = false;
        if (type === 'calendar') nextQuickWins.calendarDone = false;
        if (type === 'pipeline') nextQuickWins.pipelineDone = false;
      } else {
        if (type === 'contact') {
          const importTool = sanitizeInput(payload.importFromTool, 48);
          if (importTool) {
            const toolMeta = ONBOARDING_TOOL_OPTIONS.find((item) => item.id === importTool);
            const toolLabel = toolMeta?.name || importTool;
            const item = {
              id: generateShortId('cnt'),
              name: `${toolLabel} Import Batch`,
              email: `import+${importTool}@${extractLocationDomain(loc.website, loc.email) || 'crm.local'}`,
              source: `import_${importTool}`,
              createdAt: new Date().toISOString(),
            };
            records.contacts.unshift(item);
            createdRecord = item;
          } else {
            const name = sanitizeInput(payload.name, 140);
            const email = sanitizeInput(payload.email, 180);
            const phone = sanitizeInput(payload.phone, 48);
            if (!name || (!email && !phone)) {
              res.status(400).json({ error: t.quickWins.win1ValidationError });
              return;
            }
            const item = {
              id: generateShortId('cnt'),
              name,
              ...(email ? { email } : {}),
              ...(phone ? { phone } : {}),
              source: 'onboarding_manual',
              createdAt: new Date().toISOString(),
            };
            records.contacts.unshift(item);
            createdRecord = item;
          }
          nextQuickWins.contactDone = true;
          records.skippedWins = records.skippedWins.filter((w) => w !== 'contact');
        } else if (type === 'calendar') {
          const name = sanitizeInput(payload.name, 120) || t.quickWins.win2DefaultName;
          const id = generateShortId('cal');
          const item = {
            id,
            name,
            durationMinutes: 30,
            type: 'personal' as const,
            bookingPath: `/widget/booking/${id}`,
            createdAt: new Date().toISOString(),
          };
          records.calendars.unshift(item);
          createdRecord = item;
          nextQuickWins.calendarDone = true;
          records.skippedWins = records.skippedWins.filter((w) => w !== 'calendar');
        } else {
          const name = sanitizeInput(payload.name, 120) || t.quickWins.win3DefaultName;
          const item = {
            id: generateShortId('pip'),
            name,
            stages: DEFAULT_PIPELINE_STAGES_BY_LOCALE[locale],
            createdAt: new Date().toISOString(),
          };
          records.pipelines.unshift(item);
          createdRecord = item;
          nextQuickWins.pipelineDone = true;
          records.skippedWins = records.skippedWins.filter((w) => w !== 'pipeline');
        }
      }

      // Idempotent +$15.00 Quick Win bonus on FIRST real completed action
      let unlockedBonusCents = 0;
      let wallet = crmStore.getOrCreateLocationWallet(loc.id)!;
      const stepsSet = new Set(nextQuickWins.walletStepsCompleted);

      if (action === 'complete') {
        const txs = crmStore.listWalletTransactions(loc.id, 100);
        const alreadyCredited =
          stepsSet.has('quick_win_bonus') || txs.some((tx) => tx.type === 'quick_win_bonus');
        if (!alreadyCredited) {
          const txRes = crmStore.recordWalletTransaction({
            locationId: loc.id,
            type: 'quick_win_bonus',
            amountCents: ONBOARDING_QUICK_WIN_BONUS_CENTS,
            description: 'Quick win unlocked bonus (+$15)',
            metadata: { source: 'onboarding_quick_win', firstWin: type },
          });
          if (txRes.ok) {
            wallet = txRes.wallet;
            unlockedBonusCents = ONBOARDING_QUICK_WIN_BONUS_CENTS;
            stepsSet.add('quick_win_bonus');
          }
        }
      }
      nextQuickWins.walletStepsCompleted = Array.from(stepsSet);

      const resolvedContact = nextQuickWins.contactDone || records.skippedWins.includes('contact');
      const resolvedCalendar = nextQuickWins.calendarDone || records.skippedWins.includes('calendar');
      const resolvedPipeline = nextQuickWins.pipelineDone || records.skippedWins.includes('pipeline');
      const allResolved = resolvedContact && resolvedCalendar && resolvedPipeline;

      const updated = crmStore.updateOnboardingState(loc.id, {
        provisionedAssets: {
          ...existing.provisionedAssets,
          quickWinRecords: records,
        },
        quickWins: nextQuickWins,
        completedAt: allResolved ? existing.completedAt || new Date().toISOString() : null,
      })!;

      auditOnboarding(req, start, {
        action: action === 'skip' ? 'ONBOARDING_QUICK_WIN_SKIPPED' : 'ONBOARDING_QUICK_WIN_COMPLETED',
        category: unlockedBonusCents > 0 ? 'wallet' : 'crm',
        resource: `/api/v1/locations/${loc.id}/onboarding/quick-win`,
        status: 'success',
        metadata: {
          locationId: loc.id,
          winType: type,
          action,
          unlockedBonusCents,
          allResolved,
        },
      });

      res.json({
        onboarding: updated,
        wallet,
        transactions: crmStore.listWalletTransactions(loc.id, 50),
        createdRecords: records,
        createdRecord,
        walletChecklist: buildWalletChecklist(updated.quickWins.walletStepsCompleted),
        unlockedBonusCents,
      });
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/v1/locations/:locationId/onboarding/wallet-action (+$25 / +$50)
  // --------------------------------------------------------------------------
  router.post(
    '/locations/:locationId/onboarding/wallet-action',
    requireLocationAccess('launchpad', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const loc = req.crmLocation!;
      const action = String(req.body?.action || '');

      if (action !== 'join_call' && action !== 'skip_trial') {
        res.status(400).json({ error: 'action must be join_call or skip_trial' });
        return;
      }

      const stepKey = action === 'join_call' ? 'onboarding_call_bonus' : 'trial_skip_bonus';
      const bonusCents =
        action === 'join_call' ? ONBOARDING_CALL_BONUS_CENTS : ONBOARDING_TRIAL_SKIP_BONUS_CENTS;

      const existing = crmStore.getOrCreateOnboardingState(loc.id)!;
      const txs = crmStore.listWalletTransactions(loc.id, 100);
      const alreadyClaimed =
        existing.quickWins.walletStepsCompleted.includes(stepKey) ||
        txs.some((tx) => tx.type === stepKey);

      let wallet = crmStore.getOrCreateLocationWallet(loc.id)!;
      let unlockedBonusCents = 0;
      const stepsSet = new Set(existing.quickWins.walletStepsCompleted);

      if (!alreadyClaimed) {
        const txRes = crmStore.recordWalletTransaction({
          locationId: loc.id,
          type: stepKey,
          amountCents: bonusCents,
          description:
            action === 'join_call'
              ? 'Onboarding live call bonus (+$25)'
              : 'Skip trial activation bonus (+$50)',
          metadata: { source: 'onboarding_wallet_action', action },
        });
        if (txRes.ok) {
          wallet = txRes.wallet;
          unlockedBonusCents = bonusCents;
          stepsSet.add(stepKey);
        }
      }

      const updated = crmStore.updateOnboardingState(loc.id, {
        quickWins: {
          ...existing.quickWins,
          walletStepsCompleted: Array.from(stepsSet),
        },
      })!;

      auditOnboarding(req, start, {
        action: 'ONBOARDING_WALLET_BONUS_CLAIMED',
        category: 'wallet',
        resource: `/api/v1/locations/${loc.id}/onboarding/wallet-action`,
        status: 'success',
        metadata: {
          locationId: loc.id,
          stepKey,
          unlockedBonusCents,
          alreadyClaimed,
        },
      });

      res.json({
        onboarding: updated,
        wallet,
        transactions: crmStore.listWalletTransactions(loc.id, 50),
        walletChecklist: buildWalletChecklist(updated.quickWins.walletStepsCompleted),
        unlockedBonusCents,
        alreadyClaimed,
      });
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/v1/locations/:locationId/onboarding/chat (HubAgy / OpenRouter / Multi-LLM)
  // --------------------------------------------------------------------------
  router.post(
    '/locations/:locationId/onboarding/chat',
    requireLocationAccess('launchpad', 'write'),
    createAiGuardMiddleware({
      endpointTag: 'onboarding_chat',
      estimatedCostCents: 1,
    }),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      const start = Date.now();
      const loc = req.crmLocation!;
      const locale = getReqLocale(req);
      const t = getCrmOnboardingTranslations(locale);
      const message = sanitizeInput(req.body?.message, 1500);
      if (!message) {
        res.status(400).json({ error: 'message is required' });
        return;
      }

      const existing = crmStore.getOrCreateOnboardingState(loc.id)!;
      const history = readChatHistory(existing.provisionedAssets);
      const manifest = readManifest(existing.provisionedAssets);
      const answers = existing.answers as OnboardingAnswers;

      const engineCfg = dbRepo.getSafePlatformAiSettings();
      const requestedProvider = String(req.body?.provider || 'auto');
      const allowedProviders: LLMProviderId[] = ['hubagy', 'openrouter', 'gemini', 'llama'];
      const selectedProvider: LLMProviderId | 'auto' =
        engineCfg.allowUserProviderOverride &&
        allowedProviders.includes(requestedProvider as LLMProviderId)
          ? (requestedProvider as LLMProviderId)
          : 'auto';

      const questionsCompleted = Boolean(
        answers.usageModel &&
          answers.industry &&
          answers.clientVolume &&
          (answers.toolsSkipped || (answers.currentTools && answers.currentTools.length > 0))
      );
      const nextPendingQuestion: 1 | 2 | 3 | 4 | null = !answers.usageModel
        ? 1
        : !answers.industry
          ? 2
          : !answers.clientVolume
            ? 3
            : !answers.toolsSkipped && !(answers.currentTools && answers.currentTools.length > 0)
              ? 4
              : null;
      const provisioned = Boolean(manifest);
      const allQuickWinsDone = Boolean(
        existing.quickWins.contactDone &&
          existing.quickWins.calendarDone &&
          existing.quickWins.pipelineDone
      );
      const phase: 'questions' | 'provisioning_needed' | 'quick_wins' | 'completed' =
        !questionsCompleted
          ? 'questions'
          : !provisioned
            ? 'provisioning_needed'
            : allQuickWinsDone
              ? 'completed'
              : 'quick_wins';
      const langName =
        locale === 'pt-BR'
          ? 'Português do Brasil (com acentuação correta)'
          : locale === 'es'
            ? 'Español natural'
            : 'English';

      const systemInstruction = [
        `You are Ask AI, the onboarding & CRM copilot inside CRM Alto Nível (GoHighLevel v2 compatible).`,
        `Always respond in ${langName}, concisely and practically.`,
        `Sub-Account: "${loc.friendlyName}" (niche: ${answers.industry || loc.niche || 'not set yet'}).`,
        `Onboarding phase: ${phase}, nextPendingQuestion=${nextPendingQuestion ?? 'none'}.`,
        `Onboarding progress: usageModel=${answers.usageModel || 'pending'}, industry=${answers.industry || 'pending'}, clientVolume=${answers.clientVolume || 'pending'}, tools=${answers.currentTools?.join(', ') || (answers.toolsSkipped ? 'skipped' : 'pending')}, assetsProvisioned=${provisioned ? `${manifest?.totalCount ?? 63} assets ready` : 'not provisioned yet'}.`,
        `Quick wins done: contact=${existing.quickWins.contactDone}, calendar=${existing.quickWins.calendarDone}, pipeline=${existing.quickWins.pipelineDone}.`,
        !questionsCompleted
          ? `Do NOT mention the "3 quick wins" yet. Guide the user to complete question ${nextPendingQuestion} of 4 above while directly answering their question.`
          : !provisioned
            ? 'Do NOT claim 63 assets are already installed yet. Tell the user to click "Finish and set up account" on question 4 to provision their 63 starter assets, while answering their question.'
            : 'Help the user complete their quick wins (add contact, create calendar, create pipeline) or operate any CRM module.',
      ].join(' ');

      const existingConvId =
        typeof (existing.provisionedAssets as Record<string, unknown>)?.hubagyConversationId === 'string'
          ? String((existing.provisionedAssets as Record<string, unknown>).hubagyConversationId)
          : undefined;
      const requestedModel =
        typeof req.body?.model === 'string' && req.body.model.trim()
          ? req.body.model.trim().slice(0, 120)
          : undefined;
      const requestedMode: 'chat' | 'agent' = req.body?.mode === 'agent' ? 'agent' : 'chat';

      const llmRes = await executeLlmPrompt({
        provider: selectedProvider,
        prompt: message,
        systemInstruction,
        messages: history.slice(-10).map((m) => ({
          role: m.role,
          content: m.text,
        })),
        modelOverride: requestedModel,
        conversationId: existingConvId,
        mode: requestedMode,
      });

      let reply = llmRes.output;
      if (!llmRes.liveApiUsed) {
        const lower = message.toLowerCase();
        if (!questionsCompleted) {
          const stepHint = t.chatResponses.pendingQuestionsTemplate.replace(
            '{step}',
            String(nextPendingQuestion ?? 1)
          );
          reply =
            locale === 'pt-BR'
              ? `Entendi sua dúvida sobre "${message}". ${stepHint} Assim que concluirmos as 4 perguntas, vou gerar seus 63 ativos e liberar as próximas ações.`
              : locale === 'es'
                ? `Entendí tu consulta sobre "${message}". ${stepHint} En cuanto completemos las 4 preguntas, generaré tus 63 activos y habilitaré los siguientes pasos.`
                : `I understand your question about "${message}". ${stepHint} Once the 4 questions are done, I'll provision your 63 starter assets and unlock the next steps.`;
        } else if (!provisioned) {
          reply = t.chatResponses.pendingProvisioningTemplate;
        } else if (lower.includes('contact') || lower.includes('contato') || lower.includes('contacto') || lower.includes('lead') || lower.includes('import')) {
          reply = t.chatResponses.contactHint;
        } else if (lower.includes('calendar') || lower.includes('agenda') || lower.includes('book') || lower.includes('calendario')) {
          reply = t.chatResponses.calendarHint;
        } else if (lower.includes('pipeline') || lower.includes('funil') || lower.includes('embudo') || lower.includes('sales') || lower.includes('oportunidade')) {
          reply = t.chatResponses.pipelineHint;
        } else if (lower.includes('asset') || lower.includes('ativo') || lower.includes('activo') || lower.includes('template') || lower.includes('63')) {
          const indKey = answers.industry || 'other';
          reply = t.chatResponses.assetsHintTemplate
            .replace('{count}', String(manifest?.totalCount ?? 63))
            .replace('{industry}', t.questions.q2Options[indKey]);
        } else {
          reply = t.chatResponses.genericReply;
        }
      }

      const now = new Date().toISOString();
      const userMsg: OnboardingChatMessage = {
        id: generateShortId('msg'),
        role: 'user',
        text: message,
        createdAt: now,
      };
      const assistantMsg: OnboardingChatMessage = {
        id: generateShortId('msg'),
        role: 'assistant',
        text: reply,
        createdAt: new Date(Date.now() + 10).toISOString(),
        provider: llmRes.provider,
        model: llmRes.model,
        liveApiUsed: llmRes.liveApiUsed,
      };

      const updatedHistory = [...history, userMsg, assistantMsg].slice(-40);
      crmStore.updateOnboardingState(loc.id, {
        provisionedAssets: {
          ...existing.provisionedAssets,
          chatHistory: updatedHistory,
          ...(llmRes.conversationId ? { hubagyConversationId: llmRes.conversationId } : {}),
        },
      });

      auditOnboarding(req, start, {
        action: 'ONBOARDING_ASK_AI_CHAT',
        category: 'llm',
        resource: `/api/v1/locations/${loc.id}/onboarding/chat`,
        status: 'success',
        metadata: {
          locationId: loc.id,
          provider: llmRes.provider,
          model: llmRes.model,
          liveApiUsed: llmRes.liveApiUsed,
          mode: requestedMode,
        },
      });

      res.json({
        reply: assistantMsg,
        chatHistory: updatedHistory,
        onboardingContext: {
          phase,
          questionsCompleted,
          provisioned,
          nextPendingQuestion,
        },
        aiMeta: {
          provider: llmRes.provider,
          model: llmRes.model,
          liveApiUsed: llmRes.liveApiUsed,
          latencyMs: llmRes.latencyMs,
          conversationId: llmRes.conversationId || existingConvId,
          mode: requestedMode,
        },
      });
    })
  );

  // --------------------------------------------------------------------------
  // DELETE /api/v1/locations/:locationId/onboarding/chat (reset conversation)
  // --------------------------------------------------------------------------
  router.delete(
    '/locations/:locationId/onboarding/chat',
    requireLocationAccess('launchpad', 'write'),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const loc = req.crmLocation!;
      const existing = crmStore.getOrCreateOnboardingState(loc.id)!;
      const nextAssets = { ...existing.provisionedAssets };
      nextAssets.chatHistory = [];
      delete nextAssets.hubagyConversationId;

      crmStore.updateOnboardingState(loc.id, {
        provisionedAssets: nextAssets,
      });

      auditOnboarding(req, start, {
        action: 'ONBOARDING_ASK_AI_CHAT_CLEARED',
        category: 'llm',
        resource: `/api/v1/locations/${loc.id}/onboarding/chat`,
        status: 'success',
        metadata: { locationId: loc.id },
      });

      res.json({ cleared: true, chatHistory: [] });
    }
  );

  return router;
}
