import { env } from '../config/env';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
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
  CrmSocialPost,
  CrmUrlRedirect,
  CrmWordpressSite,
  Locale,
} from '@kore-base/shared';
import { turboStaticBridge } from '../services/turbo-static-bridge';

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
  const str = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${guarded.replace(/"/g, '""')}"`;
}

function buildChatWidgetSnippet(locationId: string, cfg: Pick<CrmChatWidgetConfig, 'mode' | 'brandColor' | 'position'>): string {
  return `<script src="https://cdn.turbo-static.app/widget.js" data-location-id="${locationId}" data-mode="${cfg.mode}" data-color="${cfg.brandColor}" data-position="${cfg.position}" async></script>`;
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

export class CrmS10Store {
  private readonly filePath: string;
  private state: CrmS10State;

  constructor(customPath?: string) {
    this.filePath = customPath ?? path.join(env.DATA_DIR, 'crm-s10-store.json');
    this.state = this.load();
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

  public flushSync(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // ignore disk errors during test
    }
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
    if (this.state.seededLocations.includes(locationId)) return;
    this.state.seededLocations.push(locationId);
    const now = new Date().toISOString();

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
      shareSlug: `audit-${crypto.randomBytes(4).toString('hex')}`,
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
    const post: CrmSocialPost = {
      id: makeId('sp'),
      locationId,
      caption: input.caption.trim(),
      platforms: Array.isArray(input.platforms) && input.platforms.length > 0 ? input.platforms : ['instagram'],
      scheduledFor: input.scheduledFor || new Date(Date.now() + 86400000).toISOString(),
      firstComment: input.firstComment || '',
      watermarkEnabled: Boolean(input.watermarkEnabled),
      approvalStatus: input.approvalStatus || 'draft',
      status: input.status || 'scheduled',
      createdAt: new Date().toISOString(),
    };
    this.state.socialPosts.unshift(post);
    this.flushSync();
    return post;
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
      bodyHtml: input.bodyHtml || '<p>Generated template content.</p>',
      updatedAt: new Date().toISOString(),
    };
    this.state.emailTemplates.unshift(tpl);
    this.flushSync();
    return tpl;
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
      embedCode: `<div data-turbo-timer="${makeId('tm')}" data-color="${color}">${input.endDateOrDuration.trim()}</div>`,
      createdAt: new Date().toISOString(),
    };
    this.state.countdownTimers.unshift(item);
    this.flushSync();
    return item;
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
      ...patch,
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
      shareSlug: `audit-${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.prospectAudits.unshift(audit);
    this.flushSync();
    return audit;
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
    patch: Partial<Pick<CrmSiteAsset, 'name' | 'domain' | 'status' | 'headTrackingCode' | 'bodyTrackingCode' | 'seoTitle' | 'seoDescription' | 'faviconUrl'>>
  ): CrmSiteAsset | null {
    this.ensureSeeded(locationId);
    const site = this.state.sites.find((s) => s.locationId === locationId && s.id === siteId);
    if (!site) return null;
    Object.assign(site, patch, { updatedAt: new Date().toISOString() });
    this.flushSync();
    return site;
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
        redirectUrl: `https://turbo-static.local/editor/${encodeURIComponent(params.siteId)}?embed=crm&hide_chrome=1&locale=${encodeURIComponent(locale)}&view=${encodeURIComponent(params.targetView || 'funnel-step-editor')}`,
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
    const next = {
      ...cur,
      ...patch,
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

  public deleteRedirect(locationId: string, redirectId: string): boolean {
    this.ensureSeeded(locationId);
    const idx = this.state.redirects.findIndex((r) => r.locationId === locationId && r.id === redirectId);
    if (idx === -1) return false;
    this.state.redirects.splice(idx, 1);
    this.flushSync();
    return true;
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
          contactName: String(data.name || 'Turbo Lead'),
          contactEmail: String(data.email || 'lead@example.com'),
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
