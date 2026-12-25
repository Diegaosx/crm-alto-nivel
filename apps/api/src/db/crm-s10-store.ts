import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CHAT_WIDGET_MODES,
  ChatWidgetMode,
  CrmAdCampaign,
  CrmAffiliateCampaign,
  CrmAffiliatePayout,
  CrmAffiliateRecord,
  CrmBlogPost,
  CrmBrandBoard,
  CrmCaptureAsset,
  CrmCaptureSubmission,
  CrmChatWidgetConfig,
  CrmClientPortalConfig,
  CrmCountdownTimer,
  CrmCustomDomain,
  CrmEmailCampaign,
  CrmEmailStats,
  CrmEmailTemplate,
  CrmFunnelStep,
  CrmMarketingSnippet,
  CrmMarketingTriggerLink,
  CrmProspectAudit,
  CrmQrCode,
  CrmSiteAsset,
  CrmSocialAccount,
  CrmSocialPost,
  CrmUrlRedirect,
  CrmWordpressSite,
  Locale,
  SOCIAL_PLATFORMS,
  SocialPlatform,
} from '@kore-base/shared';
import { turboStaticBridge } from '../services/turbo-static-bridge';
import { sanitizeCsvCell as unifiedSanitizeCsvCell } from '../security/crypto-shield';
import { isSafeLogoUrl } from '../security/ssrf-guard';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,6}$/;

function escapeHtmlAttr(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function sanitizeEmailHtml(rawHtml: string): string {
  let clean = String(rawHtml ?? '');
  // Strip executable/embedding elements and their contents
  clean = clean.replace(/<(script|iframe|object|embed|form|style|base|meta|link)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  clean = clean.replace(/<(script|iframe|object|embed|form|base|meta|link)\b[^>]*\/?>/gi, '');
  // Strip inline event handlers (onclick=, onerror=, onload=, etc.)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // Neutralize dangerous URI schemes inside href/src/action attributes
  clean = clean.replace(
    /\b(href|src|action|formaction|xlink:href)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi,
    '$1=$2#$2'
  );
  clean = clean.replace(
    /\b(href|src|action|formaction|xlink:href)\s*=\s*(?:javascript|vbscript|data:text\/html)[^\s>]*/gi,
    '$1="#"'
  );
  return clean;
}

export function toPublicProspectAuditDto(audit: CrmProspectAudit) {
  const { locationId: _loc, ...publicView } = audit;
  return publicView;
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function isSafeTargetUrl(url: string, allowRelative = false): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeCsvCell(value: unknown): string {
  return unifiedSanitizeCsvCell(value);
}

function buildChatWidgetSnippet(locationId: string, cfg: Pick<CrmChatWidgetConfig, 'mode' | 'brandColor' | 'position'>): string {
  const safeLoc = escapeHtmlAttr(locationId);
  const safeMode = escapeHtmlAttr(CHAT_WIDGET_MODES.includes(cfg.mode) ? cfg.mode : 'live_chat');
  const safeColor = escapeHtmlAttr(HEX_COLOR_RE.test(cfg.brandColor) ? cfg.brandColor : '#2563eb');
  const safePos = escapeHtmlAttr(cfg.position === 'bottom_left' ? 'bottom_left' : 'bottom_right');
  return `<script src="https://cdn.turbo-static.app/widget.js" data-location-id="${safeLoc}" data-mode="${safeMode}" data-color="${safeColor}" data-position="${safePos}" async></script>`;
}

export function generateSimpleQrSvg(code: string, fgColor = '#0f172a'): string {
  const safeColor = /^#[0-9a-fA-F]{3,6}$/.test(fgColor) ? fgColor : '#0f172a';
  const hash = crypto.createHash('sha256').update(code).digest();
  const size = 9;
  const cells: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const isCorner = (x < 3 && y < 3) || (x >= size - 3 && y < 3) || (x < 3 && y >= size - 3);
      const bit = hash[(y * size + x) % hash.length] & 1;
      if (isCorner || bit === 1) {
        cells.push(`<rect x="${x * 10 + 10}" y="${y * 10 + 10}" width="9" height="9" fill="${safeColor}"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 110" width="110" height="110"><rect width="110" height="110" fill="#ffffff"/>${cells.join('')}</svg>`;
}

interface CrmS10State {
  seededLocations: string[];
  socialAccounts: CrmSocialAccount[];
  socialPosts: CrmSocialPost[];
  emailStats: Record<string, CrmEmailStats>;
  emailCampaigns: CrmEmailCampaign[];
  emailTemplates: CrmEmailTemplate[];
  snippets: CrmMarketingSnippet[];
  countdownTimers: CrmCountdownTimer[];
  triggerLinks: CrmMarketingTriggerLink[];
  affiliateCampaigns: CrmAffiliateCampaign[];
  affiliates: CrmAffiliateRecord[];
  affiliatePayouts: CrmAffiliatePayout[];
  affiliateSettings: Record<string, { defaultCookieDays: number; autoApprove: boolean; payoutMinCents: number }>;
  brandBoards: Record<string, CrmBrandBoard>;
  adCampaigns: CrmAdCampaign[];
  prospectAudits: CrmProspectAudit[];
  sites: CrmSiteAsset[];
  blogPosts: CrmBlogPost[];
  wordpressSites: CrmWordpressSite[];
  clientPortals: Record<string, CrmClientPortalConfig>;
  captureAssets: CrmCaptureAsset[];
  captureSubmissions: CrmCaptureSubmission[];
  chatWidgets: Record<string, CrmChatWidgetConfig>;
  qrCodes: CrmQrCode[];
  domains: CrmCustomDomain[];
  redirects: CrmUrlRedirect[];
}

const DEFAULT_STATE = (): CrmS10State => ({
  seededLocations: [],
  socialAccounts: [],
  socialPosts: [],
  emailStats: {},
  emailCampaigns: [],
  emailTemplates: [],
  snippets: [],
  countdownTimers: [],
  triggerLinks: [],
  affiliateCampaigns: [],
  affiliates: [],
  affiliatePayouts: [],
  affiliateSettings: {},
  brandBoards: {},
  adCampaigns: [],
  prospectAudits: [],
  sites: [],
  blogPosts: [],
  wordpressSites: [],
  clientPortals: {},
  captureAssets: [],
  captureSubmissions: [],
  chatWidgets: {},
  qrCodes: [],
  domains: [],
  redirects: [],
});

export const MAX_S10_CAPTURE_SUBMISSIONS = 5000;
export const MAX_S10_PROSPECT_AUDITS = 2000;

export class CrmS10Store {
  private readonly filePath: string;
  private state: CrmS10State;

  constructor(customPath?: string) {
    this.filePath = customPath ?? path.join(env.DATA_DIR, 'crm-s10-store.json');
    this.state = this.load();
  }

  private enforceRingBufferCaps(): void {
    if (this.state.captureSubmissions.length > MAX_S10_CAPTURE_SUBMISSIONS) {
      this.state.captureSubmissions.length = MAX_S10_CAPTURE_SUBMISSIONS;
    }
    if (this.state.prospectAudits.length > MAX_S10_PROSPECT_AUDITS) {
      this.state.prospectAudits.length = MAX_S10_PROSPECT_AUDITS;
    }
  }

  private load(): CrmS10State {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        return { ...DEFAULT_STATE(), ...JSON.parse(raw) };
      }
    } catch {
      // fall through
    }
    return DEFAULT_STATE();
  }

  public async initializeFromPostgres() {
    return pgModulePersistence.initializeStore<CrmS10State>({
      storeKey: 'crm_s10',
      legacyFilePath: this.filePath,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({ ...DEFAULT_STATE(), ...parsed }),
    });
  }

  public async flushToPostgres(): Promise<boolean> {
    return pgModulePersistence.flushNow('crm_s10', this.state);
  }

  public flushSync(): void {
    this.enforceRingBufferCaps();
    if (!pgDriver.isActive()) {
      try {
        fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
        const tmp = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
        fs.renameSync(tmp, this.filePath);
      } catch {
        // ignore disk errors during test
      }
    }
    pgModulePersistence.scheduleSave('crm_s10', this.state);
  }

  public resetForTest(clearFile = false): void {
    this.state = DEFAULT_STATE();
    if (clearFile) {
      try {
        if (fs.existsSync(this.filePath)) fs.unlinkSync(this.filePath);
      } catch {
        // ignore
      }
    }
  }

  private ensureSeeded(locationId: string): void {
    if (this.state.seededLocations.includes(locationId)) {
      if (!Array.isArray(this.state.socialAccounts)) {
        this.state.socialAccounts = [];
      }
      if (!this.state.socialAccounts.some((a) => a.locationId === locationId)) {
        const now = new Date().toISOString();
        this.state.socialAccounts.push(
          { id: makeId('sa'), locationId, platform: 'google_business', handle: '@korebusiness', displayName: 'Google Business Profile', status: 'connected', connectedAt: now },
          { id: makeId('sa'), locationId, platform: 'facebook', handle: 'korepartner', displayName: 'Facebook Page', status: 'connected', connectedAt: now },
          { id: makeId('sa'), locationId, platform: 'instagram', handle: '@korepartner', displayName: 'Instagram Business', status: 'connected', connectedAt: now },
          { id: makeId('sa'), locationId, platform: 'linkedin', handle: 'kore-partner', displayName: 'LinkedIn Company', status: 'connected', connectedAt: now },
          { id: makeId('sa'), locationId, platform: 'tiktok', handle: '@korepartner', displayName: 'TikTok Business', status: 'disconnected', connectedAt: now },
          { id: makeId('sa'), locationId, platform: 'youtube', handle: '@korepartner', displayName: 'YouTube Channel', status: 'disconnected', connectedAt: now },
          { id: makeId('sa'), locationId, platform: 'pinterest', handle: '@korepartner', displayName: 'Pinterest Business', status: 'disconnected', connectedAt: now }
        );
        this.flushSync();
      }
      return;
    }
    this.state.seededLocations.push(locationId);
    const now = new Date().toISOString();

    this.state.socialAccounts.push(
      { id: makeId('sa'), locationId, platform: 'google_business', handle: '@korebusiness', displayName: 'Google Business Profile', status: 'connected', connectedAt: now },
      { id: makeId('sa'), locationId, platform: 'facebook', handle: 'korepartner', displayName: 'Facebook Page', status: 'connected', connectedAt: now },
      { id: makeId('sa'), locationId, platform: 'instagram', handle: '@korepartner', displayName: 'Instagram Business', status: 'connected', connectedAt: now },
      { id: makeId('sa'), locationId, platform: 'linkedin', handle: 'kore-partner', displayName: 'LinkedIn Company', status: 'connected', connectedAt: now },
      { id: makeId('sa'), locationId, platform: 'tiktok', handle: '@korepartner', displayName: 'TikTok Business', status: 'disconnected', connectedAt: now },
      { id: makeId('sa'), locationId, platform: 'youtube', handle: '@korepartner', displayName: 'YouTube Channel', status: 'disconnected', connectedAt: now },
      { id: makeId('sa'), locationId, platform: 'pinterest', handle: '@korepartner', displayName: 'Pinterest Business', status: 'disconnected', connectedAt: now }
    );

    this.state.socialPosts.push({
      id: makeId('sp'),
      locationId,
      caption: 'Launching our high-conversion booking flow with automated reminders.',
      platforms: ['instagram', 'linkedin', 'facebook'],
      scheduledFor: new Date(Date.now() + 86400000).toISOString(),
      firstComment: 'Book a free assessment via link in bio.',
      watermarkEnabled: false,
      approvalStatus: 'approved',
      status: 'scheduled',
      createdAt: now,
    });

    this.state.emailStats[locationId] = {
      sent: 4820,
      delivered: 4712,
      opened: 2140,
      clicked: 518,
      bounced: 108,
      unsubscribed: 14,
      spamComplaints: 1,
    };

    this.state.emailCampaigns.push({
      id: makeId('em'),
      locationId,
      name: 'Welcome Nurture Broadcast',
      subject: 'Welcome! Here is your starter guide',
      subjectB: 'Ready to book your first session?',
      scheduleMode: 'batch',
      segmentTag: 'new-lead',
      sentCount: 1240,
      openRate: 44.2,
      clickRate: 11.4,
      status: 'sent',
      createdAt: now,
    });

    this.state.emailTemplates.push(
      {
        id: makeId('etpl'),
        locationId,
        name: 'Welcome Email',
        mode: 'visual',
        subject: 'Welcome aboard, {{contact.first_name}}',
        bodyHtml: '<h1>Welcome!</h1><p>Explore your benefits at {{location.website}}.</p>',
        updatedAt: now,
      },
      {
        id: makeId('etpl'),
        locationId,
        name: 'Appointment Reminder',
        mode: 'visual',
        subject: 'Reminder: upcoming visit',
        bodyHtml: '<p>We look forward to seeing you soon.</p>',
        updatedAt: now,
      },
      {
        id: makeId('etpl'),
        locationId,
        name: 'Reactivation Offer',
        mode: 'html',
        subject: 'Exclusive offer inside',
        bodyHtml: '<p>Come back this week for a complimentary review.</p>',
        updatedAt: now,
      }
    );

    this.state.snippets.push(
      {
        id: makeId('snp'),
        locationId,
        name: 'Website Greeting',
        body: 'Hi {{contact.first_name}}, visit {{location.website}} to get started.',
        folder: 'General',
        type: 'text',
        updatedAt: now,
      },
      {
        id: makeId('snp'),
        locationId,
        name: 'Booking Follow-up',
        body: 'Here is our quick scheduling link: {{custom_values.booking_url}}',
        folder: 'Sales',
        type: 'email',
        updatedAt: now,
      }
    );

    this.state.countdownTimers.push({
      id: makeId('ct'),
      locationId,
      name: 'Flash Launch Timer',
      type: 'evergreen',
      endDateOrDuration: '48h',
      primaryColor: '#2563eb',
      expiredAction: 'Redirect to waitlist',
      embedCode: `<div data-turbo-timer="flash-launch" data-color="#2563eb">48:00:00</div>`,
      createdAt: now,
    });

    this.state.triggerLinks.push({
      id: makeId('tl'),
      locationId,
      name: 'Main Funnel Offer',
      targetUrl: 'https://example.com/offer',
      linkKey: `offer-${locationId.slice(-4)}`,
      folder: 'Funnels',
      clicks: 89,
      updatedAt: now,
    });

    const campId = makeId('affc');
    this.state.affiliateCampaigns.push({
      id: campId,
      locationId,
      name: 'Partner Referral Program',
      funnelOrProduct: 'Signature Launch Funnel',
      commissionType: 'percent',
      commissionValue: 20,
      subAffiliatePercent: 5,
      cookieDays: 60,
      status: 'active',
      createdAt: now,
    });
    const affId = makeId('aff');
    this.state.affiliates.push({
      id: affId,
      locationId,
      campaignId: campId,
      name: 'Marina Costa',
      email: 'marina@partner.test',
      referralCode: 'MARINA20',
      leadsCount: 34,
      salesCents: 420000,
      commissionOwedCents: 84000,
      status: 'active',
    });
    this.state.affiliatePayouts.push({
      id: makeId('pay'),
      locationId,
      affiliateId: affId,
      affiliateName: 'Marina Costa',
      amountCents: 42000,
      status: 'pending',
      updatedAt: now,
    });
    this.state.affiliateSettings[locationId] = {
      defaultCookieDays: 60,
      autoApprove: false,
      payoutMinCents: 5000,
    };

    this.state.brandBoards[locationId] = {
      locationId,
      brandName: 'Kore Partner Brand',
      primaryColor: '#2563eb',
      secondaryColor: '#0f172a',
      accentColor: '#10b981',
      textColor: '#1e293b',
      backgroundColor: '#f8fafc',
      fontHeading: 'Plus Jakarta Sans',
      fontBody: 'Inter',
      logoLightUrl: '',
      logoDarkUrl: '',
      faviconUrl: '',
      toneOfVoice: 'Direct, helpful, authoritative',
      persona: 'Senior Growth Advisor',
      preferredWords: ['results', 'automation', 'growth'],
      forbiddenWords: ['cheap', 'guaranteed'],
      turboStaticSynced: false,
      lastSyncedAt: null,
      updatedAt: now,
    };

    this.state.adCampaigns.push({
      id: makeId('ad'),
      locationId,
      platform: 'meta',
      name: 'Lead Gen Local Campaign',
      objective: 'leads',
      dailyBudgetCents: 5000,
      spendCents: 142000,
      leadsCount: 86,
      roas: 4.1,
      status: 'active',
      createdAt: now,
    });

    this.state.prospectAudits.push({
      id: makeId('aud'),
      locationId,
      businessName: 'Studio Dental Centro',
      website: 'https://example.com',
      city: 'Sao Paulo',
      score: 68,
      issues: ['Missing Google Review schema', 'No instant chat widget', 'Slow mobile LCP'],
      shareSlug: `audit-${crypto.randomBytes(16).toString('hex')}`,
      createdAt: now,
    });

    this.state.sites.push(
      {
        id: makeId('fnl'),
        locationId,
        turboSiteId: `ts_fnl_${locationId.slice(-6)}`,
        siteKind: 'funnel',
        name: 'Signature Lead Funnel',
        folder: 'Core',
        domain: 'offer.example.com',
        status: 'published',
        views: 2480,
        uniqueViews: 1920,
        optIns: 412,
        salesCount: 38,
        revenueCents: 950000,
        headTrackingCode: '',
        bodyTrackingCode: '',
        faviconUrl: '',
        seoTitle: 'Signature Lead Funnel',
        seoDescription: 'Convert cold traffic into booked calls.',
        steps: [
          {
            id: makeId('stp'),
            name: 'Opt-in Landing Page',
            path: '/opt-in',
            kind: 'optin',
            variants: [
              {
                id: makeId('var'),
                name: 'Control (A)',
                trafficPercent: 50,
                views: 1240,
                optIns: 185,
                sales: 16,
                isWinner: false,
              },
              {
                id: makeId('var'),
                name: 'Variation (B)',
                trafficPercent: 50,
                views: 1240,
                optIns: 227,
                sales: 22,
                isWinner: true,
              },
            ],
          },
          {
            id: makeId('stp'),
            name: 'Thank You & Calendar',
            path: '/thank-you',
            kind: 'thankyou',
            variants: [
              {
                id: makeId('var'),
                name: 'Control (A)',
                trafficPercent: 100,
                views: 412,
                optIns: 412,
                sales: 38,
                isWinner: true,
              },
            ],
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: makeId('web'),
        locationId,
        turboSiteId: `ts_web_${locationId.slice(-6)}`,
        siteKind: 'website',
        name: 'Corporate Brand Website',
        folder: 'Core',
        domain: 'www.example.com',
        status: 'published',
        views: 5120,
        uniqueViews: 4010,
        optIns: 290,
        salesCount: 0,
        revenueCents: 0,
        headTrackingCode: '',
        bodyTrackingCode: '',
        faviconUrl: '',
        seoTitle: 'Corporate Brand Website',
        seoDescription: 'Official high-speed static site.',
        steps: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: makeId('sto'),
        locationId,
        turboSiteId: `ts_sto_${locationId.slice(-6)}`,
        siteKind: 'store',
        name: 'Turbo Storefront',
        folder: 'Commerce',
        domain: 'shop.example.com',
        status: 'draft',
        views: 840,
        uniqueViews: 610,
        optIns: 94,
        salesCount: 19,
        revenueCents: 380000,
        headTrackingCode: '',
        bodyTrackingCode: '',
        faviconUrl: '',
        seoTitle: 'Turbo Storefront',
        seoDescription: 'Fast static checkout synced with Payments.',
        steps: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: makeId('wbn'),
        locationId,
        turboSiteId: `ts_wbn_${locationId.slice(-6)}`,
        siteKind: 'webinar',
        name: 'Evergreen Growth Webinar',
        folder: 'Events',
        domain: 'live.example.com',
        status: 'published',
        views: 620,
        uniqueViews: 508,
        optIns: 184,
        salesCount: 14,
        revenueCents: 420000,
        headTrackingCode: '',
        bodyTrackingCode: '',
        faviconUrl: '',
        seoTitle: 'Evergreen Growth Webinar',
        seoDescription: 'Just-in-time room with timed CTA offer.',
        steps: [],
        createdAt: now,
        updatedAt: now,
      }
    );

    this.state.blogPosts.push({
      id: makeId('blg'),
      locationId,
      title: 'How to Double Funnel Conversion Speed',
      slug: 'double-funnel-conversion-speed',
      category: 'Growth',
      author: 'Editorial Team',
      excerpt: 'Practical CRO tactics powered by static edge rendering.',
      status: 'published',
      publishedAt: now,
    });

    this.state.wordpressSites.push({
      id: makeId('wp'),
      locationId,
      domain: 'blog.legacy-client.example',
      sslStatus: 'active',
      pluginConnected: true,
      lastSyncAt: now,
    });

    this.state.clientPortals[locationId] = {
      locationId,
      domain: 'portal.example.com',
      brandName: 'Client Portal',
      primaryColor: '#2563eb',
      logoUrl: '',
      brandedMobileApp: true,
      permissions: { courses: true, communities: true, affiliates: true, invoices: true },
      updatedAt: now,
    };

    const formId = makeId('frm');
    const surveyId = makeId('srv');
    const quizId = makeId('qiz');
    this.state.captureAssets.push(
      {
        id: formId,
        locationId,
        kind: 'form',
        name: 'Main Lead Capture Form',
        turboSiteId: `ts_frm_${locationId.slice(-6)}`,
        views: 1120,
        submissionsCount: 148,
        disqualifiedCount: 0,
        avgScore: null,
        status: 'active',
        updatedAt: now,
      },
      {
        id: surveyId,
        locationId,
        kind: 'survey',
        name: 'Qualification Survey',
        turboSiteId: `ts_srv_${locationId.slice(-6)}`,
        views: 640,
        submissionsCount: 92,
        disqualifiedCount: 11,
        avgScore: null,
        status: 'active',
        updatedAt: now,
      },
      {
        id: quizId,
        locationId,
        kind: 'quiz',
        name: 'Growth Readiness Quiz',
        turboSiteId: `ts_qiz_${locationId.slice(-6)}`,
        views: 490,
        submissionsCount: 74,
        disqualifiedCount: 0,
        avgScore: 81.4,
        status: 'active',
        updatedAt: now,
      }
    );

    this.state.captureSubmissions.push({
      id: makeId('sub'),
      locationId,
      assetId: formId,
      kind: 'form',
      contactName: 'Lucas Andrade',
      contactEmail: 'lucas@example.com',
      score: null,
      disqualified: false,
      payload: { phone: '+5511999990000' },
      submittedAt: now,
    });

    const cwBase = {
      locationId,
      mode: 'all_in_one' as ChatWidgetMode,
      brandColor: '#2563eb',
      greetingMessage: 'Hi! How can we help you today?',
      position: 'bottom_right' as const,
      enabled: true,
      updatedAt: now,
    };
    this.state.chatWidgets[locationId] = {
      ...cwBase,
      embedSnippet: buildChatWidgetSnippet(locationId, cwBase),
    };

    this.state.qrCodes.push({
      id: makeId('qr'),
      locationId,
      name: 'Reception Check-in QR',
      folder: 'In-Store',
      targetType: 'funnel',
      targetUrl: 'https://example.com/checkin',
      shortCode: `qr-${crypto.randomBytes(3).toString('hex')}`,
      fgColor: '#0f172a',
      scansTotal: 152,
      scansUnique: 118,
      createdAt: now,
    });

    this.state.domains.push({
      id: makeId('dom'),
      locationId,
      hostname: 'offer.example.com',
      recordType: 'CNAME',
      recordTarget: 'sites.turbo-static.app',
      sslStatus: 'verified',
      connectedAsset: 'Signature Lead Funnel',
      createdAt: now,
    });

    this.state.redirects.push({
      id: makeId('red'),
      locationId,
      sourcePath: '/old-offer',
      targetUrl: '/opt-in',
      statusCode: 301,
      createdAt: now,
    });

    this.flushSync();
  }

  // ---- MARKETING ----
  public listSocialPosts(locationId: string): CrmSocialPost[] {
    this.ensureSeeded(locationId);
    return this.state.socialPosts.filter((p) => p.locationId === locationId);
  }

  public createSocialPost(
    locationId: string,
    input: Partial<CrmSocialPost> & { caption: string }
  ): CrmSocialPost {
    this.ensureSeeded(locationId);
    const validPlatforms = Array.isArray(input.platforms)
      ? input.platforms.filter((p): p is SocialPlatform => SOCIAL_PLATFORMS.includes(p))
      : [];
    const post: CrmSocialPost = {
      id: makeId('sp'),
      locationId,
      caption: input.caption.trim(),
      platforms: validPlatforms.length > 0 ? validPlatforms : ['instagram'],
      scheduledFor: input.scheduledFor || new Date(Date.now() + 86400000).toISOString(),
      firstComment: input.firstComment || '',
      ...(typeof input.mediaUrl === 'string' && input.mediaUrl.trim() ? { mediaUrl: input.mediaUrl.trim() } : {}),
      watermarkEnabled: Boolean(input.watermarkEnabled),
      approvalStatus: input.approvalStatus || 'draft',
      status: input.status || 'scheduled',
      createdAt: new Date().toISOString(),
    };
    this.state.socialPosts.unshift(post);
    this.flushSync();
    return post;
  }

  public updateSocialPost(
    locationId: string,
    postId: string,
    patch: Partial<Pick<CrmSocialPost, 'caption' | 'platforms' | 'scheduledFor' | 'firstComment' | 'mediaUrl' | 'watermarkEnabled' | 'approvalStatus' | 'status'>>
  ): CrmSocialPost | null {
    this.ensureSeeded(locationId);
    const post = this.state.socialPosts.find((p) => p.locationId === locationId && p.id === postId);
    if (!post) return null;
    if (typeof patch.caption === 'string' && patch.caption.trim()) post.caption = patch.caption.trim();
    if (Array.isArray(patch.platforms)) {
      const valid = patch.platforms.filter((p): p is SocialPlatform => SOCIAL_PLATFORMS.includes(p));
      if (valid.length > 0) post.platforms = valid;
    }
    if (typeof patch.scheduledFor === 'string' && patch.scheduledFor.trim()) post.scheduledFor = patch.scheduledFor.trim();
    if (typeof patch.firstComment === 'string') post.firstComment = patch.firstComment;
    if (typeof patch.mediaUrl === 'string') post.mediaUrl = patch.mediaUrl.trim() || undefined;
    if (typeof patch.watermarkEnabled === 'boolean') post.watermarkEnabled = patch.watermarkEnabled;
    if (patch.approvalStatus && ['approved', 'pending', 'draft'].includes(patch.approvalStatus)) {
      post.approvalStatus = patch.approvalStatus;
    }
    if (patch.status && ['scheduled', 'published', 'draft'].includes(patch.status)) {
      post.status = patch.status;
    }
    this.flushSync();
    return post;
  }

  public deleteSocialPost(locationId: string, postId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.socialPosts.findIndex((p) => p.locationId === locationId && p.id === postId);
    if (idx === -1) return false;
    this.state.socialPosts.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public importSocialPostsBulk(
    locationId: string,
    rows: Array<{ caption?: string; platforms?: string[] | string; scheduledFor?: string; firstComment?: string; status?: CrmSocialPost['status'] }>
  ): { created: CrmSocialPost[]; skipped: number } {
    this.ensureSeeded(locationId);
    const created: CrmSocialPost[] = [];
    let skipped = 0;
    for (const row of rows.slice(0, 100)) {
      const caption = String(row?.caption || '').trim();
      if (!caption) {
        skipped++;
        continue;
      }
      const rawPlatforms = Array.isArray(row.platforms)
        ? row.platforms
        : String(row.platforms || '')
            .split(/[|;,]/)
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
      const validPlatforms = rawPlatforms.filter((p): p is SocialPlatform =>
        SOCIAL_PLATFORMS.includes(p as SocialPlatform)
      );
      created.push(
        this.createSocialPost(locationId, {
          caption,
          platforms: validPlatforms.length > 0 ? validPlatforms : ['instagram'],
          scheduledFor: row.scheduledFor || new Date(Date.now() + 86400000).toISOString(),
          firstComment: row.firstComment || '',
          approvalStatus: 'pending',
          status: row.status && ['scheduled', 'published', 'draft'].includes(row.status) ? row.status : 'draft',
        })
      );
    }
    return { created, skipped };
  }

  public listSocialAccounts(locationId: string): CrmSocialAccount[] {
    this.ensureSeeded(locationId);
    return this.state.socialAccounts.filter((a) => a.locationId === locationId);
  }

  public createSocialAccount(
    locationId: string,
    input: { platform: SocialPlatform; handle: string; displayName?: string; status?: CrmSocialAccount['status'] }
  ): CrmSocialAccount {
    this.ensureSeeded(locationId);
    const account: CrmSocialAccount = {
      id: makeId('sa'),
      locationId,
      platform: SOCIAL_PLATFORMS.includes(input.platform) ? input.platform : 'instagram',
      handle: input.handle.trim(),
      displayName: (input.displayName || input.handle).trim(),
      status: input.status && ['connected', 'disconnected', 'error'].includes(input.status) ? input.status : 'connected',
      connectedAt: new Date().toISOString(),
    };
    this.state.socialAccounts.push(account);
    this.flushSync();
    return account;
  }

  public updateSocialAccount(
    locationId: string,
    accountId: string,
    patch: Partial<Pick<CrmSocialAccount, 'handle' | 'displayName' | 'status'>>
  ): CrmSocialAccount | null {
    this.ensureSeeded(locationId);
    const acc = this.state.socialAccounts.find((a) => a.locationId === locationId && a.id === accountId);
    if (!acc) return null;
    if (typeof patch.handle === 'string' && patch.handle.trim()) acc.handle = patch.handle.trim();
    if (typeof patch.displayName === 'string' && patch.displayName.trim()) acc.displayName = patch.displayName.trim();
    if (patch.status && ['connected', 'disconnected', 'error'].includes(patch.status)) {
      acc.status = patch.status;
      if (patch.status === 'connected') acc.connectedAt = new Date().toISOString();
    }
    this.flushSync();
    return acc;
  }

  public deleteSocialAccount(locationId: string, accountId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.socialAccounts.findIndex((a) => a.locationId === locationId && a.id === accountId);
    if (idx === -1) return false;
    this.state.socialAccounts.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public getEmailOverview(locationId: string) {
    this.ensureSeeded(locationId);
    return {
      stats: this.state.emailStats[locationId],
      campaigns: this.state.emailCampaigns.filter((c) => c.locationId === locationId),
      templates: this.state.emailTemplates.filter((t) => t.locationId === locationId),
    };
  }

  public createEmailCampaign(
    locationId: string,
    input: { name: string; subject: string; subjectB?: string; scheduleMode?: CrmEmailCampaign['scheduleMode']; segmentTag?: string }
  ): CrmEmailCampaign {
    this.ensureSeeded(locationId);
    const camp: CrmEmailCampaign = {
      id: makeId('em'),
      locationId,
      name: input.name.trim(),
      subject: input.subject.trim(),
      subjectB: (input.subjectB || '').trim(),
      scheduleMode: input.scheduleMode || 'now',
      segmentTag: (input.segmentTag || 'all').trim(),
      sentCount: input.scheduleMode === 'now' ? 250 : 0,
      openRate: input.scheduleMode === 'now' ? 38.4 : 0,
      clickRate: input.scheduleMode === 'now' ? 9.1 : 0,
      status: input.scheduleMode === 'now' ? 'sent' : 'scheduled',
      createdAt: new Date().toISOString(),
    };
    this.state.emailCampaigns.unshift(camp);
    if (camp.sentCount > 0 && this.state.emailStats[locationId]) {
      this.state.emailStats[locationId].sent += camp.sentCount;
      this.state.emailStats[locationId].delivered += Math.floor(camp.sentCount * 0.98);
    }
    this.flushSync();
    return camp;
  }

  public updateEmailCampaign(
    locationId: string,
    campaignId: string,
    patch: Partial<Pick<CrmEmailCampaign, 'name' | 'subject' | 'subjectB' | 'scheduleMode' | 'segmentTag' | 'status'>>
  ): CrmEmailCampaign | null {
    this.ensureSeeded(locationId);
    const camp = this.state.emailCampaigns.find((c) => c.locationId === locationId && c.id === campaignId);
    if (!camp) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) camp.name = patch.name.trim();
    if (typeof patch.subject === 'string' && patch.subject.trim()) camp.subject = patch.subject.trim();
    if (typeof patch.subjectB === 'string') camp.subjectB = patch.subjectB.trim();
    if (patch.scheduleMode && ['now', 'scheduled', 'batch', 'rss'].includes(patch.scheduleMode)) {
      camp.scheduleMode = patch.scheduleMode;
    }
    if (typeof patch.segmentTag === 'string') camp.segmentTag = patch.segmentTag.trim() || 'all';
    if (patch.status && ['draft', 'scheduled', 'sent'].includes(patch.status)) camp.status = patch.status;
    this.flushSync();
    return camp;
  }

  public deleteEmailCampaign(locationId: string, campaignId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.emailCampaigns.findIndex((c) => c.locationId === locationId && c.id === campaignId);
    if (idx === -1) return false;
    this.state.emailCampaigns.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public createEmailTemplate(
    locationId: string,
    input: { name: string; subject: string; mode?: 'visual' | 'html'; bodyHtml?: string }
  ): CrmEmailTemplate {
    this.ensureSeeded(locationId);
    const tpl: CrmEmailTemplate = {
      id: makeId('etpl'),
      locationId,
      name: input.name.trim(),
      subject: input.subject.trim(),
      mode: input.mode === 'html' ? 'html' : 'visual',
      bodyHtml: sanitizeEmailHtml(input.bodyHtml || '<p>Generated template content.</p>'),
      updatedAt: new Date().toISOString(),
    };
    this.state.emailTemplates.unshift(tpl);
    this.flushSync();
    return tpl;
  }

  public updateEmailTemplate(
    locationId: string,
    templateId: string,
    patch: Partial<Pick<CrmEmailTemplate, 'name' | 'subject' | 'mode' | 'bodyHtml'>>
  ): CrmEmailTemplate | null {
    this.ensureSeeded(locationId);
    const tpl = this.state.emailTemplates.find((t) => t.locationId === locationId && t.id === templateId);
    if (!tpl) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) tpl.name = patch.name.trim();
    if (typeof patch.subject === 'string' && patch.subject.trim()) tpl.subject = patch.subject.trim();
    if (patch.mode && ['visual', 'html'].includes(patch.mode)) tpl.mode = patch.mode;
    if (typeof patch.bodyHtml === 'string') tpl.bodyHtml = sanitizeEmailHtml(patch.bodyHtml);
    tpl.updatedAt = new Date().toISOString();
    this.flushSync();
    return tpl;
  }

  public deleteEmailTemplate(locationId: string, templateId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.emailTemplates.findIndex((t) => t.locationId === locationId && t.id === templateId);
    if (idx === -1) return false;
    this.state.emailTemplates.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listSnippets(locationId: string): CrmMarketingSnippet[] {
    this.ensureSeeded(locationId);
    return this.state.snippets.filter((s) => s.locationId === locationId);
  }

  public createSnippet(
    locationId: string,
    input: { name: string; body: string; folder?: string; type?: 'text' | 'email' }
  ): CrmMarketingSnippet {
    this.ensureSeeded(locationId);
    const item: CrmMarketingSnippet = {
      id: makeId('snp'),
      locationId,
      name: input.name.trim(),
      body: input.body,
      folder: (input.folder || 'General').trim(),
      type: input.type === 'email' ? 'email' : 'text',
      updatedAt: new Date().toISOString(),
    };
    this.state.snippets.unshift(item);
    this.flushSync();
    return item;
  }

  public updateSnippet(
    locationId: string,
    snippetId: string,
    patch: Partial<Pick<CrmMarketingSnippet, 'name' | 'body' | 'folder' | 'type'>>
  ): CrmMarketingSnippet | null {
    this.ensureSeeded(locationId);
    const item = this.state.snippets.find((s) => s.locationId === locationId && s.id === snippetId);
    if (!item) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) item.name = patch.name.trim();
    if (typeof patch.body === 'string' && patch.body.trim()) item.body = patch.body;
    if (typeof patch.folder === 'string' && patch.folder.trim()) item.folder = patch.folder.trim();
    if (patch.type && ['text', 'email'].includes(patch.type)) item.type = patch.type;
    item.updatedAt = new Date().toISOString();
    this.flushSync();
    return item;
  }

  public deleteSnippet(locationId: string, snippetId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.snippets.findIndex((s) => s.locationId === locationId && s.id === snippetId);
    if (idx === -1) return false;
    this.state.snippets.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listTimers(locationId: string): CrmCountdownTimer[] {
    this.ensureSeeded(locationId);
    return this.state.countdownTimers.filter((t) => t.locationId === locationId);
  }

  public createTimer(
    locationId: string,
    input: { name: string; type?: CrmCountdownTimer['type']; endDateOrDuration: string; primaryColor?: string; expiredAction?: string }
  ): CrmCountdownTimer {
    this.ensureSeeded(locationId);
    const color = input.primaryColor && /^#[0-9a-fA-F]{3,6}$/.test(input.primaryColor) ? input.primaryColor : '#2563eb';
    const item: CrmCountdownTimer = {
      id: makeId('ct'),
      locationId,
      name: input.name.trim(),
      type: input.type || 'evergreen',
      endDateOrDuration: input.endDateOrDuration.trim(),
      primaryColor: color,
      expiredAction: (input.expiredAction || 'Hide banner').trim(),
      embedCode: `<div data-turbo-timer="${makeId('tm')}" data-color="${escapeHtmlAttr(color)}">${escapeHtmlAttr(input.endDateOrDuration.trim())}</div>`,
      createdAt: new Date().toISOString(),
    };
    this.state.countdownTimers.unshift(item);
    this.flushSync();
    return item;
  }

  public updateTimer(
    locationId: string,
    timerId: string,
    patch: Partial<Pick<CrmCountdownTimer, 'name' | 'type' | 'endDateOrDuration' | 'primaryColor' | 'expiredAction'>>
  ): CrmCountdownTimer | null {
    this.ensureSeeded(locationId);
    const item = this.state.countdownTimers.find((t) => t.locationId === locationId && t.id === timerId);
    if (!item) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) item.name = patch.name.trim();
    if (patch.type && ['fixed', 'recurring', 'evergreen'].includes(patch.type)) item.type = patch.type;
    if (typeof patch.endDateOrDuration === 'string' && patch.endDateOrDuration.trim()) {
      item.endDateOrDuration = patch.endDateOrDuration.trim();
    }
    if (typeof patch.primaryColor === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(patch.primaryColor)) {
      item.primaryColor = patch.primaryColor;
    }
    if (typeof patch.expiredAction === 'string') item.expiredAction = patch.expiredAction.trim();
    item.embedCode = `<div data-turbo-timer="${escapeHtmlAttr(item.id)}" data-color="${escapeHtmlAttr(item.primaryColor)}">${escapeHtmlAttr(item.endDateOrDuration)}</div>`;
    this.flushSync();
    return item;
  }

  public deleteTimer(locationId: string, timerId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.countdownTimers.findIndex((t) => t.locationId === locationId && t.id === timerId);
    if (idx === -1) return false;
    this.state.countdownTimers.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listTriggerLinks(locationId: string): CrmMarketingTriggerLink[] {
    this.ensureSeeded(locationId);
    return this.state.triggerLinks.filter((l) => l.locationId === locationId);
  }

  public createTriggerLink(
    locationId: string,
    input: { name: string; targetUrl: string; folder?: string }
  ): { link?: CrmMarketingTriggerLink; error?: string } {
    this.ensureSeeded(locationId);
    if (!isSafeTargetUrl(input.targetUrl, false)) return { error: 'unsafe_url' };
    const link: CrmMarketingTriggerLink = {
      id: makeId('tl'),
      locationId,
      name: input.name.trim(),
      targetUrl: input.targetUrl.trim(),
      linkKey: `lk-${crypto.randomBytes(3).toString('hex')}`,
      folder: (input.folder || 'General').trim(),
      clicks: 0,
      updatedAt: new Date().toISOString(),
    };
    this.state.triggerLinks.unshift(link);
    this.flushSync();
    return { link };
  }

  public updateTriggerLink(
    locationId: string,
    linkId: string,
    patch: Partial<Pick<CrmMarketingTriggerLink, 'name' | 'targetUrl' | 'folder'>>
  ): { link?: CrmMarketingTriggerLink; error?: 'not_found' | 'unsafe_url' } {
    this.ensureSeeded(locationId);
    const link = this.state.triggerLinks.find((l) => l.locationId === locationId && l.id === linkId);
    if (!link) return { error: 'not_found' };
    if (typeof patch.targetUrl === 'string') {
      if (!isSafeTargetUrl(patch.targetUrl, false)) return { error: 'unsafe_url' };
      link.targetUrl = patch.targetUrl.trim();
    }
    if (typeof patch.name === 'string' && patch.name.trim()) link.name = patch.name.trim();
    if (typeof patch.folder === 'string' && patch.folder.trim()) link.folder = patch.folder.trim();
    link.updatedAt = new Date().toISOString();
    this.flushSync();
    return { link };
  }

  public deleteTriggerLink(locationId: string, linkId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.triggerLinks.findIndex((l) => l.locationId === locationId && l.id === linkId);
    if (idx === -1) return false;
    this.state.triggerLinks.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public getAffiliateOverview(locationId: string) {
    this.ensureSeeded(locationId);
    return {
      campaigns: this.state.affiliateCampaigns.filter((c) => c.locationId === locationId),
      affiliates: this.state.affiliates.filter((a) => a.locationId === locationId),
      payouts: this.state.affiliatePayouts.filter((p) => p.locationId === locationId),
      settings: this.state.affiliateSettings[locationId],
    };
  }

  public createAffiliateCampaign(
    locationId: string,
    input: { name: string; funnelOrProduct: string; commissionType?: 'percent' | 'fixed'; commissionValue?: number; cookieDays?: number }
  ): CrmAffiliateCampaign {
    this.ensureSeeded(locationId);
    const camp: CrmAffiliateCampaign = {
      id: makeId('affc'),
      locationId,
      name: input.name.trim(),
      funnelOrProduct: input.funnelOrProduct.trim(),
      commissionType: input.commissionType === 'fixed' ? 'fixed' : 'percent',
      commissionValue: typeof input.commissionValue === 'number' ? input.commissionValue : 20,
      subAffiliatePercent: 5,
      cookieDays: typeof input.cookieDays === 'number' ? input.cookieDays : 60,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    this.state.affiliateCampaigns.unshift(camp);
    this.flushSync();
    return camp;
  }

  public updateAffiliateCampaign(
    locationId: string,
    campaignId: string,
    patch: Partial<Pick<CrmAffiliateCampaign, 'name' | 'funnelOrProduct' | 'commissionType' | 'commissionValue' | 'subAffiliatePercent' | 'cookieDays' | 'status'>>
  ): CrmAffiliateCampaign | null {
    this.ensureSeeded(locationId);
    const camp = this.state.affiliateCampaigns.find((c) => c.locationId === locationId && c.id === campaignId);
    if (!camp) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) camp.name = patch.name.trim();
    if (typeof patch.funnelOrProduct === 'string' && patch.funnelOrProduct.trim()) {
      camp.funnelOrProduct = patch.funnelOrProduct.trim();
    }
    if (patch.commissionType && ['percent', 'fixed'].includes(patch.commissionType)) {
      camp.commissionType = patch.commissionType;
    }
    if (typeof patch.commissionValue === 'number' && Number.isFinite(patch.commissionValue)) {
      camp.commissionValue = Math.max(0, patch.commissionValue);
    }
    if (typeof patch.subAffiliatePercent === 'number' && Number.isFinite(patch.subAffiliatePercent)) {
      camp.subAffiliatePercent = Math.max(0, Math.min(90, patch.subAffiliatePercent));
    }
    if (typeof patch.cookieDays === 'number' && Number.isFinite(patch.cookieDays)) {
      camp.cookieDays = Math.max(1, Math.round(patch.cookieDays));
    }
    if (patch.status && ['active', 'paused'].includes(patch.status)) camp.status = patch.status;
    this.flushSync();
    return camp;
  }

  public deleteAffiliateCampaign(locationId: string, campaignId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.affiliateCampaigns.findIndex((c) => c.locationId === locationId && c.id === campaignId);
    if (idx === -1) return false;
    this.state.affiliateCampaigns.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public createAffiliate(
    locationId: string,
    input: { campaignId?: string; name: string; email: string; referralCode?: string }
  ): CrmAffiliateRecord {
    this.ensureSeeded(locationId);
    const defaultCamp = this.state.affiliateCampaigns.find((c) => c.locationId === locationId)?.id ?? '';
    const record: CrmAffiliateRecord = {
      id: makeId('aff'),
      locationId,
      campaignId: input.campaignId || defaultCamp,
      name: input.name.trim(),
      email: input.email.trim(),
      referralCode: (input.referralCode || `${input.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`).trim(),
      leadsCount: 0,
      salesCents: 0,
      commissionOwedCents: 0,
      status: 'active',
    };
    this.state.affiliates.unshift(record);
    this.flushSync();
    return record;
  }

  public updateAffiliate(
    locationId: string,
    affiliateId: string,
    patch: Partial<Pick<CrmAffiliateRecord, 'name' | 'email' | 'referralCode' | 'status' | 'commissionOwedCents'>>
  ): CrmAffiliateRecord | null {
    this.ensureSeeded(locationId);
    const aff = this.state.affiliates.find((a) => a.locationId === locationId && a.id === affiliateId);
    if (!aff) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) aff.name = patch.name.trim();
    if (typeof patch.email === 'string' && patch.email.trim()) aff.email = patch.email.trim();
    if (typeof patch.referralCode === 'string' && patch.referralCode.trim()) aff.referralCode = patch.referralCode.trim();
    if (typeof patch.commissionOwedCents === 'number' && Number.isFinite(patch.commissionOwedCents)) {
      aff.commissionOwedCents = Math.max(0, Math.round(patch.commissionOwedCents));
    }
    if (patch.status && ['active', 'pending', 'blocked'].includes(patch.status)) aff.status = patch.status;
    this.flushSync();
    return aff;
  }

  public deleteAffiliate(locationId: string, affiliateId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.affiliates.findIndex((a) => a.locationId === locationId && a.id === affiliateId);
    if (idx === -1) return false;
    this.state.affiliates.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public updateAffiliatePayout(
    locationId: string,
    payoutId: string,
    patch: Partial<Pick<CrmAffiliatePayout, 'amountCents' | 'status'>>
  ): CrmAffiliatePayout | null {
    this.ensureSeeded(locationId);
    const payout = this.state.affiliatePayouts.find((p) => p.locationId === locationId && p.id === payoutId);
    if (!payout) return null;
    if (typeof patch.amountCents === 'number' && Number.isFinite(patch.amountCents)) {
      payout.amountCents = Math.max(0, Math.round(patch.amountCents));
    }
    if (patch.status && ['pending', 'approved', 'paid'].includes(patch.status)) payout.status = patch.status;
    payout.updatedAt = new Date().toISOString();
    this.flushSync();
    return payout;
  }

  public deleteAffiliatePayout(locationId: string, payoutId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.affiliatePayouts.findIndex((p) => p.locationId === locationId && p.id === payoutId);
    if (idx === -1) return false;
    this.state.affiliatePayouts.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public updateAffiliateSettings(
    locationId: string,
    patch: Partial<{ defaultCookieDays: number; autoApprove: boolean; payoutMinCents: number }>
  ) {
    this.ensureSeeded(locationId);
    const cur = this.state.affiliateSettings[locationId] ?? {
      defaultCookieDays: 60,
      autoApprove: false,
      payoutMinCents: 5000,
    };
    const next = {
      defaultCookieDays:
        typeof patch.defaultCookieDays === 'number' && Number.isFinite(patch.defaultCookieDays)
          ? Math.max(1, Math.round(patch.defaultCookieDays))
          : cur.defaultCookieDays,
      autoApprove: typeof patch.autoApprove === 'boolean' ? patch.autoApprove : cur.autoApprove,
      payoutMinCents:
        typeof patch.payoutMinCents === 'number' && Number.isFinite(patch.payoutMinCents)
          ? Math.max(0, Math.round(patch.payoutMinCents))
          : cur.payoutMinCents,
    };
    this.state.affiliateSettings[locationId] = next;
    this.flushSync();
    return next;
  }

  public getBrandBoard(locationId: string): CrmBrandBoard {
    this.ensureSeeded(locationId);
    return this.state.brandBoards[locationId];
  }

  public async updateAndSyncBrandBoard(
    locationId: string,
    patch: Partial<CrmBrandBoard>,
    syncRemote: boolean
  ): Promise<CrmBrandBoard> {
    this.ensureSeeded(locationId);
    const cur = this.state.brandBoards[locationId];
    const updated: CrmBrandBoard = {
      ...cur,
      ...(typeof patch.brandName === 'string' && patch.brandName.trim() ? { brandName: patch.brandName.trim() } : {}),
      ...(typeof patch.primaryColor === 'string' && HEX_COLOR_RE.test(patch.primaryColor) ? { primaryColor: patch.primaryColor } : {}),
      ...(typeof patch.secondaryColor === 'string' && HEX_COLOR_RE.test(patch.secondaryColor) ? { secondaryColor: patch.secondaryColor } : {}),
      ...(typeof patch.accentColor === 'string' && HEX_COLOR_RE.test(patch.accentColor) ? { accentColor: patch.accentColor } : {}),
      ...(typeof patch.textColor === 'string' && HEX_COLOR_RE.test(patch.textColor) ? { textColor: patch.textColor } : {}),
      ...(typeof patch.backgroundColor === 'string' && HEX_COLOR_RE.test(patch.backgroundColor) ? { backgroundColor: patch.backgroundColor } : {}),
      ...(typeof patch.fontHeading === 'string' && patch.fontHeading.trim() ? { fontHeading: patch.fontHeading.trim() } : {}),
      ...(typeof patch.fontBody === 'string' && patch.fontBody.trim() ? { fontBody: patch.fontBody.trim() } : {}),
      ...(typeof patch.logoLightUrl === 'string' && isSafeLogoUrl(patch.logoLightUrl) ? { logoLightUrl: patch.logoLightUrl.trim() } : {}),
      ...(typeof patch.logoDarkUrl === 'string' && isSafeLogoUrl(patch.logoDarkUrl) ? { logoDarkUrl: patch.logoDarkUrl.trim() } : {}),
      ...(typeof patch.faviconUrl === 'string' && isSafeLogoUrl(patch.faviconUrl) ? { faviconUrl: patch.faviconUrl.trim() } : {}),
      ...(typeof patch.toneOfVoice === 'string' ? { toneOfVoice: patch.toneOfVoice.trim() } : {}),
      ...(typeof patch.persona === 'string' ? { persona: patch.persona.trim() } : {}),
      ...(Array.isArray(patch.preferredWords) ? { preferredWords: patch.preferredWords.map(String) } : {}),
      ...(Array.isArray(patch.forbiddenWords) ? { forbiddenWords: patch.forbiddenWords.map(String) } : {}),
      locationId,
      updatedAt: new Date().toISOString(),
    };
    if (syncRemote) {
      try {
        await turboStaticBridge.syncBrandBoard(locationId, {
          brand_name: updated.brandName,
          primary_color: updated.primaryColor,
          secondary_color: updated.secondaryColor,
          accent_color: updated.accentColor,
          font_heading: updated.fontHeading,
          font_body: updated.fontBody,
          logo_url: updated.logoLightUrl || null,
          favicon_url: updated.faviconUrl || null,
        });
        updated.turboStaticSynced = true;
        updated.lastSyncedAt = new Date().toISOString();
      } catch {
        updated.turboStaticSynced = false;
      }
    }
    this.state.brandBoards[locationId] = updated;
    this.flushSync();
    return updated;
  }

  public listAdCampaigns(locationId: string): CrmAdCampaign[] {
    this.ensureSeeded(locationId);
    return this.state.adCampaigns.filter((a) => a.locationId === locationId);
  }

  public createAdCampaign(
    locationId: string,
    input: { platform: 'meta' | 'google'; name: string; objective?: CrmAdCampaign['objective']; dailyBudgetCents?: number }
  ): CrmAdCampaign {
    this.ensureSeeded(locationId);
    const item: CrmAdCampaign = {
      id: makeId('ad'),
      locationId,
      platform: input.platform === 'google' ? 'google' : 'meta',
      name: input.name.trim(),
      objective: input.objective || 'leads',
      dailyBudgetCents: typeof input.dailyBudgetCents === 'number' ? input.dailyBudgetCents : 3000,
      spendCents: 0,
      leadsCount: 0,
      roas: 0,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    this.state.adCampaigns.unshift(item);
    this.flushSync();
    return item;
  }

  public updateAdCampaign(
    locationId: string,
    adId: string,
    patch: Partial<Pick<CrmAdCampaign, 'platform' | 'name' | 'objective' | 'dailyBudgetCents' | 'status'>>
  ): CrmAdCampaign | null {
    this.ensureSeeded(locationId);
    const item = this.state.adCampaigns.find((a) => a.locationId === locationId && a.id === adId);
    if (!item) return null;
    if (patch.platform && ['meta', 'google'].includes(patch.platform)) item.platform = patch.platform;
    if (typeof patch.name === 'string' && patch.name.trim()) item.name = patch.name.trim();
    if (patch.objective && ['leads', 'conversions', 'traffic'].includes(patch.objective)) {
      item.objective = patch.objective;
    }
    if (typeof patch.dailyBudgetCents === 'number' && Number.isFinite(patch.dailyBudgetCents)) {
      item.dailyBudgetCents = Math.max(0, Math.round(patch.dailyBudgetCents));
    }
    if (patch.status && ['active', 'paused', 'draft'].includes(patch.status)) item.status = patch.status;
    this.flushSync();
    return item;
  }

  public deleteAdCampaign(locationId: string, adId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.adCampaigns.findIndex((a) => a.locationId === locationId && a.id === adId);
    if (idx === -1) return false;
    this.state.adCampaigns.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listProspectAudits(locationId: string): CrmProspectAudit[] {
    this.ensureSeeded(locationId);
    return this.state.prospectAudits.filter((a) => a.locationId === locationId);
  }

  public getPublicAuditBySlug(slug: string): CrmProspectAudit | null {
    return this.state.prospectAudits.find((a) => a.shareSlug === slug) ?? null;
  }

  public createProspectAudit(
    locationId: string,
    input: { businessName: string; website: string; city: string }
  ): CrmProspectAudit {
    this.ensureSeeded(locationId);
    const audit: CrmProspectAudit = {
      id: makeId('aud'),
      locationId,
      businessName: input.businessName.trim(),
      website: input.website.trim(),
      city: input.city.trim(),
      score: 62 + (input.businessName.length % 25),
      issues: ['No automated lead capture form', 'Google Business profile incomplete', 'Missing chat widget'],
      shareSlug: `audit-${crypto.randomBytes(16).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.prospectAudits.unshift(audit);
    this.flushSync();
    return audit;
  }

  public updateProspectAudit(
    locationId: string,
    auditId: string,
    patch: Partial<Pick<CrmProspectAudit, 'businessName' | 'website' | 'city' | 'score' | 'issues'>>
  ): CrmProspectAudit | null {
    this.ensureSeeded(locationId);
    const audit = this.state.prospectAudits.find((a) => a.locationId === locationId && a.id === auditId);
    if (!audit) return null;
    if (typeof patch.businessName === 'string' && patch.businessName.trim()) audit.businessName = patch.businessName.trim();
    if (typeof patch.website === 'string' && patch.website.trim()) audit.website = patch.website.trim();
    if (typeof patch.city === 'string' && patch.city.trim()) audit.city = patch.city.trim();
    if (typeof patch.score === 'number' && Number.isFinite(patch.score)) {
      audit.score = Math.max(0, Math.min(100, Math.round(patch.score)));
    }
    if (Array.isArray(patch.issues)) audit.issues = patch.issues.map((i) => String(i)).filter(Boolean);
    this.flushSync();
    return audit;
  }

  public deleteProspectAudit(locationId: string, auditId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.prospectAudits.findIndex((a) => a.locationId === locationId && a.id === auditId);
    if (idx === -1) return false;
    this.state.prospectAudits.splice(idx, 1);
    this.flushSync();
    return true;
  }

  // ---- SITES ----
  public listSites(locationId: string, siteKind?: CrmSiteAsset['siteKind']): CrmSiteAsset[] {
    this.ensureSeeded(locationId);
    return this.state.sites.filter(
      (s) => s.locationId === locationId && (!siteKind || s.siteKind === siteKind)
    );
  }

  public createSite(
    locationId: string,
    input: { siteKind: CrmSiteAsset['siteKind']; name: string; folder?: string; domain?: string }
  ): CrmSiteAsset {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();
    const steps: CrmFunnelStep[] =
      input.siteKind === 'funnel'
        ? [
            {
              id: makeId('stp'),
              name: 'Landing Page',
              path: '/landing',
              kind: 'optin',
              variants: [
                {
                  id: makeId('var'),
                  name: 'Control (A)',
                  trafficPercent: 100,
                  views: 0,
                  optIns: 0,
                  sales: 0,
                  isWinner: false,
                },
              ],
            },
          ]
        : [];
    const site: CrmSiteAsset = {
      id: makeId('st'),
      locationId,
      turboSiteId: `ts_${crypto.randomBytes(4).toString('hex')}`,
      siteKind: input.siteKind,
      name: input.name.trim(),
      folder: (input.folder || 'Core').trim(),
      domain: (input.domain || `${input.siteKind}.example.com`).trim(),
      status: 'draft',
      views: 0,
      uniqueViews: 0,
      optIns: 0,
      salesCount: 0,
      revenueCents: 0,
      headTrackingCode: '',
      bodyTrackingCode: '',
      faviconUrl: '',
      seoTitle: input.name.trim(),
      seoDescription: '',
      steps,
      createdAt: now,
      updatedAt: now,
    };
    this.state.sites.unshift(site);
    this.flushSync();
    return site;
  }

  public updateSite(
    locationId: string,
    siteId: string,
    patch: Partial<Pick<CrmSiteAsset, 'name' | 'domain' | 'status' | 'folder' | 'headTrackingCode' | 'bodyTrackingCode' | 'seoTitle' | 'seoDescription' | 'faviconUrl'>>
  ): CrmSiteAsset | null {
    this.ensureSeeded(locationId);
    const site = this.state.sites.find((s) => s.locationId === locationId && s.id === siteId);
    if (!site) return null;
    Object.assign(site, patch, { updatedAt: new Date().toISOString() });
    this.flushSync();
    return site;
  }

  public deleteSite(locationId: string, siteId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.sites.findIndex((s) => s.locationId === locationId && s.id === siteId);
    if (idx === -1) return false;
    this.state.sites.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public addFunnelStep(
    locationId: string,
    siteId: string,
    input: { name: string; path: string; kind?: CrmFunnelStep['kind'] }
  ): CrmSiteAsset | null {
    this.ensureSeeded(locationId);
    const site = this.state.sites.find((s) => s.locationId === locationId && s.id === siteId);
    if (!site) return null;
    site.steps.push({
      id: makeId('stp'),
      name: input.name.trim(),
      path: input.path.startsWith('/') ? input.path.trim() : `/${input.path.trim()}`,
      kind: input.kind || 'sales',
      variants: [
        {
          id: makeId('var'),
          name: 'Control (A)',
          trafficPercent: 100,
          views: 0,
          optIns: 0,
          sales: 0,
          isWinner: false,
        },
      ],
    });
    site.updatedAt = new Date().toISOString();
    this.flushSync();
    return site;
  }

  public updateFunnelStep(
    locationId: string,
    siteId: string,
    stepId: string,
    patch: Partial<Pick<CrmFunnelStep, 'name' | 'path' | 'kind'>>
  ): CrmSiteAsset | null {
    this.ensureSeeded(locationId);
    const site = this.state.sites.find((s) => s.locationId === locationId && s.id === siteId);
    if (!site) return null;
    const step = site.steps.find((st) => st.id === stepId);
    if (!step) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) step.name = patch.name.trim();
    if (typeof patch.path === 'string' && patch.path.trim()) {
      step.path = patch.path.startsWith('/') ? patch.path.trim() : `/${patch.path.trim()}`;
    }
    if (patch.kind && ['optin', 'sales', 'order', 'upsell', 'thankyou'].includes(patch.kind)) {
      step.kind = patch.kind;
    }
    site.updatedAt = new Date().toISOString();
    this.flushSync();
    return site;
  }

  public deleteFunnelStep(locationId: string, siteId: string, stepId: string): CrmSiteAsset | null {
    this.ensureSeeded(locationId);
    const site = this.state.sites.find((s) => s.locationId === locationId && s.id === siteId);
    if (!site) return null;
    const idx = site.steps.findIndex((st) => st.id === stepId);
    if (idx === -1) return null;
    site.steps.splice(idx, 1);
    site.updatedAt = new Date().toISOString();
    this.flushSync();
    return site;
  }

  public declareWinningVariant(
    locationId: string,
    siteId: string,
    stepId: string,
    variantId: string
  ): CrmSiteAsset | null {
    this.ensureSeeded(locationId);
    const site = this.state.sites.find((s) => s.locationId === locationId && s.id === siteId);
    if (!site) return null;
    const step = site.steps.find((st) => st.id === stepId);
    if (!step) return null;
    for (const v of step.variants) {
      v.isWinner = v.id === variantId;
      v.trafficPercent = v.id === variantId ? 100 : 0;
    }
    site.updatedAt = new Date().toISOString();
    this.flushSync();
    return site;
  }

  public async createEmbedSsoLaunch(
    locationId: string,
    params: { siteId: string; userEmail?: string; locale?: Locale; targetView?: string; parentOrigin?: string }
  ): Promise<{ redirectUrl: string; token: string; ttlSeconds: number; remoteSynced: boolean }> {
    const ttlSeconds = 60;
    try {
      const session = await turboStaticBridge.createEmbedSsoSession(params.siteId, {
        locationId,
        userEmail: params.userEmail,
        locale: params.locale ?? 'pt-BR',
        targetView: params.targetView,
        parentOrigin: params.parentOrigin,
        ttlSeconds,
        hideChrome: true,
      });
      return {
        redirectUrl: session.redirect_url,
        token: session.token,
        ttlSeconds,
        remoteSynced: true,
      };
    } catch {
      const fallbackToken = crypto.randomBytes(16).toString('hex');
      const locale = params.locale ?? 'pt-BR';
      return {
        redirectUrl: `https://turbo-static.hubagy.com/editor/${encodeURIComponent(params.siteId)}?embed=crm&hide_chrome=1&locale=${encodeURIComponent(locale)}&view=${encodeURIComponent(params.targetView || 'funnel-step-editor')}`,
        token: fallbackToken,
        ttlSeconds,
        remoteSynced: false,
      };
    }
  }

  public getSiteAnalytics(locationId: string) {
    this.ensureSeeded(locationId);
    const list = this.state.sites.filter((s) => s.locationId === locationId);
    const totals = list.reduce(
      (acc, s) => ({
        views: acc.views + s.views,
        uniqueViews: acc.uniqueViews + s.uniqueViews,
        optIns: acc.optIns + s.optIns,
        salesCount: acc.salesCount + s.salesCount,
        revenueCents: acc.revenueCents + s.revenueCents,
      }),
      { views: 0, uniqueViews: 0, optIns: 0, salesCount: 0, revenueCents: 0 }
    );
    const conversionRate = totals.views > 0 ? Number(((totals.optIns / totals.views) * 100).toFixed(2)) : 0;
    const epvCents = totals.views > 0 ? Math.round(totals.revenueCents / totals.views) : 0;
    return { totals: { ...totals, conversionRate, epvCents }, sites: list };
  }

  public listBlogPosts(locationId: string): CrmBlogPost[] {
    this.ensureSeeded(locationId);
    return this.state.blogPosts.filter((p) => p.locationId === locationId);
  }

  public createBlogPost(
    locationId: string,
    input: { title: string; category?: string; author?: string; excerpt?: string }
  ): CrmBlogPost {
    this.ensureSeeded(locationId);
    const slug = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || makeId('post');
    const post: CrmBlogPost = {
      id: makeId('blg'),
      locationId,
      title: input.title.trim(),
      slug,
      category: (input.category || 'General').trim(),
      author: (input.author || 'Editorial Team').trim(),
      excerpt: (input.excerpt || '').trim(),
      status: 'draft',
      publishedAt: null,
    };
    this.state.blogPosts.unshift(post);
    this.flushSync();
    return post;
  }

  public updateBlogPost(
    locationId: string,
    postId: string,
    patch: Partial<Pick<CrmBlogPost, 'title' | 'slug' | 'category' | 'author' | 'excerpt' | 'status'>>
  ): CrmBlogPost | null {
    this.ensureSeeded(locationId);
    const post = this.state.blogPosts.find((p) => p.locationId === locationId && p.id === postId);
    if (!post) return null;
    if (typeof patch.title === 'string' && patch.title.trim()) post.title = patch.title.trim();
    if (typeof patch.slug === 'string' && patch.slug.trim()) post.slug = patch.slug.trim();
    if (typeof patch.category === 'string' && patch.category.trim()) post.category = patch.category.trim();
    if (typeof patch.author === 'string' && patch.author.trim()) post.author = patch.author.trim();
    if (typeof patch.excerpt === 'string') post.excerpt = patch.excerpt.trim();
    if (patch.status && ['draft', 'scheduled', 'published'].includes(patch.status)) {
      post.status = patch.status;
      if (patch.status === 'published' && !post.publishedAt) post.publishedAt = new Date().toISOString();
    }
    this.flushSync();
    return post;
  }

  public deleteBlogPost(locationId: string, postId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.blogPosts.findIndex((p) => p.locationId === locationId && p.id === postId);
    if (idx === -1) return false;
    this.state.blogPosts.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listWordpressSites(locationId: string): CrmWordpressSite[] {
    this.ensureSeeded(locationId);
    return this.state.wordpressSites.filter((w) => w.locationId === locationId);
  }

  public getClientPortal(locationId: string): CrmClientPortalConfig {
    this.ensureSeeded(locationId);
    return this.state.clientPortals[locationId];
  }

  public updateClientPortal(
    locationId: string,
    patch: Partial<CrmClientPortalConfig>
  ): CrmClientPortalConfig {
    this.ensureSeeded(locationId);
    const cur = this.state.clientPortals[locationId];
    const updated: CrmClientPortalConfig = {
      ...cur,
      ...patch,
      permissions: { ...cur.permissions, ...(patch.permissions || {}) },
      locationId,
      updatedAt: new Date().toISOString(),
    };
    this.state.clientPortals[locationId] = updated;
    this.flushSync();
    return updated;
  }

  public listCaptureAssets(locationId: string, kind: CrmCaptureAsset['kind']) {
    this.ensureSeeded(locationId);
    return {
      assets: this.state.captureAssets.filter((a) => a.locationId === locationId && a.kind === kind),
      submissions: this.state.captureSubmissions.filter(
        (s) => s.locationId === locationId && s.kind === kind
      ),
    };
  }

  public createCaptureAsset(
    locationId: string,
    kind: CrmCaptureAsset['kind'],
    name: string
  ): CrmCaptureAsset {
    this.ensureSeeded(locationId);
    const asset: CrmCaptureAsset = {
      id: makeId(kind.slice(0, 3)),
      locationId,
      kind,
      name: name.trim(),
      turboSiteId: `ts_${kind}_${crypto.randomBytes(3).toString('hex')}`,
      views: 0,
      submissionsCount: 0,
      disqualifiedCount: 0,
      avgScore: kind === 'quiz' ? 0 : null,
      status: 'active',
      updatedAt: new Date().toISOString(),
    };
    this.state.captureAssets.unshift(asset);
    this.flushSync();
    return asset;
  }

  public updateCaptureAsset(
    locationId: string,
    kind: CrmCaptureAsset['kind'],
    assetId: string,
    patch: Partial<Pick<CrmCaptureAsset, 'name' | 'status'>>
  ): CrmCaptureAsset | null {
    this.ensureSeeded(locationId);
    const asset = this.state.captureAssets.find(
      (a) => a.locationId === locationId && a.kind === kind && a.id === assetId
    );
    if (!asset) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) asset.name = patch.name.trim();
    if (patch.status && ['active', 'draft'].includes(patch.status)) asset.status = patch.status;
    asset.updatedAt = new Date().toISOString();
    this.flushSync();
    return asset;
  }

  public deleteCaptureAsset(
    locationId: string,
    kind: CrmCaptureAsset['kind'],
    assetId: string
  ): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.captureAssets.findIndex(
      (a) => a.locationId === locationId && a.kind === kind && a.id === assetId
    );
    if (idx === -1) return false;
    this.state.captureAssets.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public getChatWidget(locationId: string): CrmChatWidgetConfig {
    this.ensureSeeded(locationId);
    return this.state.chatWidgets[locationId];
  }

  public updateChatWidget(
    locationId: string,
    patch: Partial<Pick<CrmChatWidgetConfig, 'mode' | 'brandColor' | 'greetingMessage' | 'position' | 'enabled'>>
  ): CrmChatWidgetConfig {
    this.ensureSeeded(locationId);
    const cur = this.state.chatWidgets[locationId];
    const nextMode: ChatWidgetMode =
      patch.mode && CHAT_WIDGET_MODES.includes(patch.mode) ? patch.mode : cur.mode;
    const nextColor =
      typeof patch.brandColor === 'string' && HEX_COLOR_RE.test(patch.brandColor.trim())
        ? patch.brandColor.trim()
        : cur.brandColor;
    const nextPosition: 'bottom_left' | 'bottom_right' =
      patch.position === 'bottom_left' || patch.position === 'bottom_right'
        ? patch.position
        : cur.position;
    const nextGreeting =
      typeof patch.greetingMessage === 'string'
        ? patch.greetingMessage.replace(/[<>]/g, '').trim().slice(0, 500)
        : cur.greetingMessage;
    const nextEnabled = typeof patch.enabled === 'boolean' ? patch.enabled : cur.enabled;

    const next: CrmChatWidgetConfig = {
      ...cur,
      mode: nextMode,
      brandColor: nextColor,
      position: nextPosition,
      greetingMessage: nextGreeting,
      enabled: nextEnabled,
      updatedAt: new Date().toISOString(),
    };
    next.embedSnippet = buildChatWidgetSnippet(locationId, next);
    this.state.chatWidgets[locationId] = next;
    this.flushSync();
    return next;
  }

  public listQrCodes(locationId: string) {
    this.ensureSeeded(locationId);
    return this.state.qrCodes
      .filter((q) => q.locationId === locationId)
      .map((q) => ({ ...q, svg: generateSimpleQrSvg(q.shortCode, q.fgColor) }));
  }

  public createQrCode(
    locationId: string,
    input: { name: string; folder?: string; targetType?: CrmQrCode['targetType']; targetUrl: string; fgColor?: string }
  ): { qr?: CrmQrCode & { svg: string }; error?: string } {
    this.ensureSeeded(locationId);
    if (!isSafeTargetUrl(input.targetUrl, false)) return { error: 'unsafe_url' };
    const fgColor = input.fgColor && /^#[0-9a-fA-F]{3,6}$/.test(input.fgColor) ? input.fgColor : '#0f172a';
    const qr: CrmQrCode = {
      id: makeId('qr'),
      locationId,
      name: input.name.trim(),
      folder: (input.folder || 'General').trim(),
      targetType: input.targetType || 'funnel',
      targetUrl: input.targetUrl.trim(),
      shortCode: `qr-${crypto.randomBytes(3).toString('hex')}`,
      fgColor,
      scansTotal: 0,
      scansUnique: 0,
      createdAt: new Date().toISOString(),
    };
    this.state.qrCodes.unshift(qr);
    this.flushSync();
    return { qr: { ...qr, svg: generateSimpleQrSvg(qr.shortCode, fgColor) } };
  }

  public updateQrCode(
    locationId: string,
    qrId: string,
    patch: Partial<Pick<CrmQrCode, 'name' | 'folder' | 'targetType' | 'targetUrl' | 'fgColor'>>
  ): { qr?: CrmQrCode & { svg: string }; error?: 'not_found' | 'unsafe_url' } {
    this.ensureSeeded(locationId);
    const qr = this.state.qrCodes.find((q) => q.locationId === locationId && q.id === qrId);
    if (!qr) return { error: 'not_found' };
    if (typeof patch.targetUrl === 'string') {
      if (!isSafeTargetUrl(patch.targetUrl, false)) return { error: 'unsafe_url' };
      qr.targetUrl = patch.targetUrl.trim();
    }
    if (typeof patch.name === 'string' && patch.name.trim()) qr.name = patch.name.trim();
    if (typeof patch.folder === 'string' && patch.folder.trim()) qr.folder = patch.folder.trim();
    if (patch.targetType) qr.targetType = patch.targetType;
    if (typeof patch.fgColor === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(patch.fgColor)) {
      qr.fgColor = patch.fgColor;
    }
    this.flushSync();
    return { qr: { ...qr, svg: generateSimpleQrSvg(qr.shortCode, qr.fgColor) } };
  }

  public deleteQrCode(locationId: string, qrId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.qrCodes.findIndex((q) => q.locationId === locationId && q.id === qrId);
    if (idx === -1) return false;
    this.state.qrCodes.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public importQrCodesBulk(
    locationId: string,
    rows: Array<{ name: string; targetUrl: string; folder?: string; targetType?: CrmQrCode['targetType'] }>
  ) {
    const created: Array<CrmQrCode & { svg: string }> = [];
    let skipped = 0;
    for (const row of rows.slice(0, 100)) {
      if (!row?.name || !row?.targetUrl) {
        skipped++;
        continue;
      }
      const res = this.createQrCode(locationId, row);
      if (res.qr) created.push(res.qr);
      else skipped++;
    }
    return { created, skipped };
  }

  public exportQrCodesCsv(locationId: string): string {
    this.ensureSeeded(locationId);
    const header = ['Name', 'Folder', 'Target Type', 'Target URL', 'Short Code', 'Scans Total', 'Scans Unique'];
    const lines = [header.map(sanitizeCsvCell).join(',')];
    for (const q of this.state.qrCodes.filter((x) => x.locationId === locationId)) {
      lines.push(
        [q.name, q.folder, q.targetType, q.targetUrl, q.shortCode, q.scansTotal, q.scansUnique]
          .map(sanitizeCsvCell)
          .join(',')
      );
    }
    return lines.join('\n');
  }

  public recordQrScan(shortCode: string): CrmQrCode | null {
    const qr = this.state.qrCodes.find((q) => q.shortCode === shortCode);
    if (!qr) return null;
    qr.scansTotal += 1;
    qr.scansUnique += 1;
    this.flushSync();
    return qr;
  }

  public getSiteSettings(locationId: string) {
    this.ensureSeeded(locationId);
    return {
      domains: this.state.domains.filter((d) => d.locationId === locationId),
      redirects: this.state.redirects.filter((r) => r.locationId === locationId),
    };
  }

  public addDomain(
    locationId: string,
    input: { hostname: string; recordType?: 'A' | 'CNAME'; connectedAsset?: string }
  ): CrmCustomDomain {
    this.ensureSeeded(locationId);
    const recordType = input.recordType === 'A' ? 'A' : 'CNAME';
    const domain: CrmCustomDomain = {
      id: makeId('dom'),
      locationId,
      hostname: input.hostname.trim().toLowerCase(),
      recordType,
      recordTarget: recordType === 'A' ? '203.0.113.10' : 'sites.turbo-static.app',
      sslStatus: 'pending',
      connectedAsset: (input.connectedAsset || 'Unassigned').trim(),
      createdAt: new Date().toISOString(),
    };
    this.state.domains.unshift(domain);
    this.flushSync();
    return domain;
  }

  public verifyDomain(locationId: string, domainId: string): CrmCustomDomain | null {
    this.ensureSeeded(locationId);
    const domain = this.state.domains.find((d) => d.locationId === locationId && d.id === domainId);
    if (!domain) return null;
    domain.sslStatus = 'verified';
    this.flushSync();
    return domain;
  }

  public updateDomain(
    locationId: string,
    domainId: string,
    patch: Partial<Pick<CrmCustomDomain, 'hostname' | 'recordType' | 'connectedAsset' | 'sslStatus'>>
  ): CrmCustomDomain | null {
    this.ensureSeeded(locationId);
    const domain = this.state.domains.find((d) => d.locationId === locationId && d.id === domainId);
    if (!domain) return null;
    if (typeof patch.hostname === 'string' && patch.hostname.includes('.')) {
      domain.hostname = patch.hostname.trim().toLowerCase();
    }
    if (patch.recordType === 'A' || patch.recordType === 'CNAME') {
      domain.recordType = patch.recordType;
      domain.recordTarget = patch.recordType === 'A' ? '203.0.113.10' : 'sites.turbo-static.app';
    }
    if (typeof patch.connectedAsset === 'string') domain.connectedAsset = patch.connectedAsset.trim() || 'Unassigned';
    if (patch.sslStatus === 'verified' || patch.sslStatus === 'pending') domain.sslStatus = patch.sslStatus;
    this.flushSync();
    return domain;
  }

  public deleteDomain(locationId: string, domainId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.domains.findIndex((d) => d.locationId === locationId && d.id === domainId);
    if (idx === -1) return false;
    this.state.domains.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public addRedirect(
    locationId: string,
    input: { sourcePath: string; targetUrl: string; statusCode?: 301 | 302 }
  ): { redirect?: CrmUrlRedirect; error?: string } {
    this.ensureSeeded(locationId);
    if (!isSafeTargetUrl(input.targetUrl, true)) return { error: 'unsafe_url' };
    const red: CrmUrlRedirect = {
      id: makeId('red'),
      locationId,
      sourcePath: input.sourcePath.startsWith('/') ? input.sourcePath.trim() : `/${input.sourcePath.trim()}`,
      targetUrl: input.targetUrl.trim(),
      statusCode: input.statusCode === 302 ? 302 : 301,
      createdAt: new Date().toISOString(),
    };
    this.state.redirects.unshift(red);
    this.flushSync();
    return { redirect: red };
  }

  public updateRedirect(
    locationId: string,
    redirectId: string,
    patch: Partial<Pick<CrmUrlRedirect, 'sourcePath' | 'targetUrl' | 'statusCode'>>
  ): { redirect?: CrmUrlRedirect; error?: 'not_found' | 'unsafe_url' } {
    this.ensureSeeded(locationId);
    const red = this.state.redirects.find((r) => r.locationId === locationId && r.id === redirectId);
    if (!red) return { error: 'not_found' };
    if (typeof patch.targetUrl === 'string') {
      if (!isSafeTargetUrl(patch.targetUrl, true)) return { error: 'unsafe_url' };
      red.targetUrl = patch.targetUrl.trim();
    }
    if (typeof patch.sourcePath === 'string' && patch.sourcePath.trim()) {
      red.sourcePath = patch.sourcePath.startsWith('/') ? patch.sourcePath.trim() : `/${patch.sourcePath.trim()}`;
    }
    if (patch.statusCode === 301 || patch.statusCode === 302) red.statusCode = patch.statusCode;
    this.flushSync();
    return { redirect: red };
  }

  public deleteRedirect(locationId: string, redirectId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.redirects.findIndex((r) => r.locationId === locationId && r.id === redirectId);
    if (idx === -1) return false;
    this.state.redirects.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public async cloneTemplateToLocation(
    locationId: string,
    input: { templateId: string; name: string; kind: 'funnel' | 'website' | 'store' | 'webinar' | 'form' | 'survey' | 'quiz' }
  ): Promise<{ asset: CrmSiteAsset | CrmCaptureAsset; remoteSynced: boolean }> {
    this.ensureSeeded(locationId);
    let remoteSynced = false;
    let remoteSiteId: string | undefined;
    try {
      const cloned = await turboStaticBridge.cloneTemplateToLocation(input.templateId, locationId, {
        name: input.name,
        type: input.kind,
      });
      remoteSynced = true;
      const cand = cloned.site_id ?? cloned.id;
      if (typeof cand === 'string' && cand.trim()) remoteSiteId = cand.trim();
    } catch {
      remoteSynced = false;
    }

    if (input.kind === 'form' || input.kind === 'survey' || input.kind === 'quiz') {
      const cap = this.createCaptureAsset(locationId, input.kind, input.name);
      if (remoteSiteId) {
        cap.turboSiteId = remoteSiteId;
        this.flushSync();
      }
      return { asset: cap, remoteSynced };
    }

    const site = this.createSite(locationId, {
      siteKind: input.kind,
      name: input.name,
      folder: 'Templates',
    });
    if (remoteSiteId) {
      site.turboSiteId = remoteSiteId;
      this.flushSync();
    }
    return { asset: site, remoteSynced };
  }

  // ---- TURBO-STATIC SIGNED WEBHOOK INGESTION ----
  public ingestTurboStaticSiteEvent(
    locationId: string,
    eventType: string,
    data: Record<string, unknown>
  ): void {
    this.ensureSeeded(locationId);
    const now = new Date().toISOString();

    if (eventType === 'form.submitted' || eventType === 'survey.submitted' || eventType === 'quiz.submitted') {
      const kind: CrmCaptureAsset['kind'] =
        eventType === 'form.submitted' ? 'form' : eventType === 'survey.submitted' ? 'survey' : 'quiz';
      const asset = this.state.captureAssets.find((a) => a.locationId === locationId && a.kind === kind);
      if (asset) {
        asset.submissionsCount += 1;
        if (Boolean(data.disqualified)) asset.disqualifiedCount += 1;
        if (kind === 'quiz' && typeof data.score === 'number') {
          const prev = asset.avgScore ?? 0;
          asset.avgScore = Number(((prev * (asset.submissionsCount - 1) + data.score) / asset.submissionsCount).toFixed(1));
        }
        this.state.captureSubmissions.unshift({
          id: makeId('sub'),
          locationId,
          assetId: asset.id,
          kind,
          contactName: String(data.name || data.contactName || data.customer_name || data.first_name || 'Turbo Lead'),
          contactEmail: String(data.email || data.contactEmail || data.customer_email || 'lead@example.com'),
          score: typeof data.score === 'number' ? data.score : null,
          disqualified: Boolean(data.disqualified),
          payload: {},
          submittedAt: now,
        });
      }
    } else if (eventType === 'webinar.registered') {
      const web = this.state.sites.find((s) => s.locationId === locationId && s.siteKind === 'webinar');
      if (web) web.optIns += 1;
    } else if (eventType === 'qr.scanned') {
      const code = String(data.short_code || data.shortCode || '');
      const qr = this.state.qrCodes.find((q) => q.locationId === locationId && q.shortCode === code);
      if (qr) {
        qr.scansTotal += 1;
        qr.scansUnique += 1;
      }
    } else if (eventType === 'page.analytics_event') {
      const site = this.state.sites.find((s) => s.locationId === locationId);
      if (site) {
        site.views += 1;
        site.uniqueViews += 1;
      }
    } else if (eventType === 'site.published') {
      const siteId = String(data.site_id || data.siteId || '');
      const site = this.state.sites.find(
        (s) => s.locationId === locationId && (s.turboSiteId === siteId || s.id === siteId)
      );
      if (site) {
        site.status = 'published';
        site.updatedAt = now;
      }
    } else if (eventType === 'domain.verified') {
      const host = String(data.hostname || '').toLowerCase();
      const dom = this.state.domains.find((d) => d.locationId === locationId && d.hostname === host);
      if (dom) dom.sslStatus = 'verified';
    }

    this.flushSync();
  }
}

export const crmS10Store = new CrmS10Store();
