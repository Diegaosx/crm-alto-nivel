import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ATTRIBUTION_EVENT_COLUMNS,
  CrmAdsReportMetrics,
  CrmAppointmentReportRow,
  CrmAttributionEvent,
  CrmCallReportRow,
  CrmCommunityGroup,
  CrmCourseDashboardKpis,
  CrmCourseOffer,
  CrmCourseProduct,
  CrmCredentialRecord,
  CrmCustomReport,
  CrmGbpChecklistItem,
  CrmGokollabListing,
  CrmInstalledApp,
  CrmListingItem,
  CrmMarketplaceApp,
  CrmMarketplaceTicket,
  CrmMediaAsset,
  CrmMediaFolder,
  CrmMediaQuota,
  CrmPortalState,
  CrmReputationChecklistItem,
  CrmReputationSettings,
  CrmReviewItem,
  CrmReviewRequest,
  CrmReviewWidget,
  CrmVideoTestimonial,
  MediaFileKind,
  ReputationWidgetLayout,
} from '@kore-base/shared';
import { env } from '../config/env';
import { pgDriver } from './pg-driver';
import { pgModulePersistence } from './pg-module-persistence';
import {
  encryptSecretAtRest,
  generatePkcePair,
  sanitizeCsvCell as unifiedSanitizeCsvCell,
} from '../security/crypto-shield';

interface S11StoreState {
  seededLocations: string[];
  portals: Record<string, CrmPortalState>;
  courses: CrmCourseProduct[];
  offers: CrmCourseOffer[];
  communities: CrmCommunityGroup[];
  credentials: CrmCredentialRecord[];
  gokollab: CrmGokollabListing[];
  mediaFolders: CrmMediaFolder[];
  mediaAssets: CrmMediaAsset[];
  reputationChecklist: Record<string, CrmReputationChecklistItem[]>;
  reviewRequests: CrmReviewRequest[];
  reviews: CrmReviewItem[];
  videoTestimonials: CrmVideoTestimonial[];
  reviewWidgets: CrmReviewWidget[];
  listings: CrmListingItem[];
  gbpChecklist: Record<string, CrmGbpChecklistItem[]>;
  reputationSettings: Record<string, CrmReputationSettings>;
  customReports: CrmCustomReport[];
  attributionEvents: CrmAttributionEvent[];
  callReports: Record<string, CrmCallReportRow[]>;
  appointmentReports: Record<string, CrmAppointmentReportRow[]>;
  installedApps: CrmInstalledApp[];
  encryptedAppStates: Record<string, string>;
  marketplaceTickets: CrmMarketplaceTicket[];
}

const DEFAULT_STORE_FILE = path.join(env.DATA_DIR, 'crm-s11-store.json');
const MEDIA_LIMIT_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB

const MARKETPLACE_CATALOG: CrmMarketplaceApp[] = [
  {
    id: 'app_stripe_plus',
    slug: 'stripe-connect-plus',
    name: 'Stripe Connect Plus',
    developer: 'CRM Official',
    category: 'Payments',
    collection: 'Featured',
    niche: 'All Niches',
    pricing: 'free',
    monthlyPriceCents: 0,
    whiteLabel: true,
    rating: 4.9,
    installsCount: 18420,
    scopes: ['payments.read', 'payments.write', 'contacts.read'],
    description: 'Extended subscriptions, payouts, and multi-currency reconciliation.',
    appType: 'app',
    builtBy: 'official',
    whoCanInstall: 'both',
  },
  {
    id: 'app_quickbooks',
    slug: 'quickbooks-sync',
    name: 'QuickBooks Online Sync',
    developer: 'FinBridge Labs',
    category: 'Accounting',
    collection: 'Popular',
    niche: 'Agency',
    pricing: 'paid',
    monthlyPriceCents: 2900,
    whiteLabel: false,
    rating: 4.7,
    installsCount: 9240,
    scopes: ['payments.read', 'invoices.read'],
    description: 'Two-way invoice, payment, and tax category synchronization.',
    appType: 'app',
    builtBy: 'partner',
    whoCanInstall: 'both',
  },
  {
    id: 'app_meta_capi',
    slug: 'meta-capi-booster',
    name: 'Meta Conversions API Booster',
    developer: 'CRM Official',
    category: 'Advertising',
    collection: 'Featured',
    niche: 'E-commerce',
    pricing: 'free',
    monthlyPriceCents: 0,
    whiteLabel: true,
    rating: 4.8,
    installsCount: 14110,
    scopes: ['reporting.read', 'contacts.read'],
    description: 'Server-side event deduplication synced with Turbo-Static funnels.',
    appType: 'app',
    builtBy: 'official',
    whoCanInstall: 'sub_account',
  },
  {
    id: 'app_ai_receptionist',
    slug: 'ai-dental-receptionist',
    name: 'AI Clinic Receptionist Pack',
    developer: 'VoiceOps AI',
    category: 'AI Agents',
    collection: 'New',
    niche: 'Healthcare',
    pricing: 'paid',
    monthlyPriceCents: 4900,
    whiteLabel: true,
    rating: 4.9,
    installsCount: 3820,
    scopes: ['calendars.write', 'conversations.write'],
    description: 'Pre-trained booking and FAQ AI agent bundle for clinics.',
    appType: 'ai_agent',
    builtBy: 'partner',
    whoCanInstall: 'both',
  },
  {
    id: 'app_realestate_tpl',
    slug: 'realestate-snapshot-tpl',
    name: 'Real Estate Growth Kit',
    developer: 'SnapStudio',
    category: 'Templates',
    collection: 'Popular',
    niche: 'Real Estate',
    pricing: 'paid',
    monthlyPriceCents: 1900,
    whiteLabel: true,
    rating: 4.6,
    installsCount: 6150,
    scopes: ['sites.read', 'workflows.read'],
    description: 'Ready-to-deploy pipelines, email drips, and lead-capture templates.',
    appType: 'template',
    builtBy: 'partner',
    whoCanInstall: 'agency',
  },
  {
    id: 'app_slack_alerts',
    slug: 'slack-deal-alerts',
    name: 'Slack Deal Alerts',
    developer: 'CRM Official',
    category: 'Productivity',
    collection: 'Essential',
    niche: 'All Niches',
    pricing: 'free',
    monthlyPriceCents: 0,
    whiteLabel: false,
    rating: 4.8,
    installsCount: 11290,
    scopes: ['opportunities.read', 'conversations.read'],
    description: 'Instant channel alerts for won deals, missed calls, and reviews.',
    appType: 'app',
    builtBy: 'official',
    whoCanInstall: 'both',
  },
];

function emptyState(): S11StoreState {
  return {
    seededLocations: [],
    portals: {},
    courses: [],
    offers: [],
    communities: [],
    credentials: [],
    gokollab: [],
    mediaFolders: [],
    mediaAssets: [],
    reputationChecklist: {},
    reviewRequests: [],
    reviews: [],
    videoTestimonials: [],
    reviewWidgets: [],
    listings: [],
    gbpChecklist: {},
    reputationSettings: {},
    customReports: [],
    attributionEvents: [],
    callReports: {},
    appointmentReports: {},
    installedApps: [],
    encryptedAppStates: {},
    marketplaceTickets: [],
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function escapeHtmlAttr(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function sanitizeCsvCell(value: unknown): string {
  return unifiedSanitizeCsvCell(value);
}

export function toPublicCredentialDto(rec: CrmCredentialRecord) {
  const { locationId: _loc, recipientEmail: _email, ...publicView } = rec;
  return publicView;
}

export function toPublicVideoTestimonialDto(vt: CrmVideoTestimonial) {
  const { locationId: _loc, ...publicView } = vt;
  return publicView;
}

export function buildWidgetSnippet(
  locationId: string,
  widgetId: string,
  layout: ReputationWidgetLayout,
  accentColor: string,
  minRating: number
): string {
  const safeColor = /^#[0-9a-fA-F]{3,6}$/.test(accentColor) ? accentColor : '#2563eb';
  const safeRating = Math.min(5, Math.max(1, Number(minRating) || 4));
  return `<script src="https://cdn.crm-alto-nivel.local/widgets/reviews.js" data-location-id="${escapeHtmlAttr(locationId)}" data-widget-id="${escapeHtmlAttr(widgetId)}" data-layout="${escapeHtmlAttr(layout)}" data-min-rating="${safeRating}" data-color="${escapeHtmlAttr(safeColor)}" async></script>`;
}

export function isSafeHttpOrRelativeUrl(url: string): boolean {
  const v = url.trim();
  if (!v) return false;
  if (v.startsWith('/') && !v.startsWith('//')) return true;
  try {
    const parsed = new URL(v);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function inferMediaKind(mimeType: string): MediaFileKind {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'document';
}

export const MAX_S11_ATTRIBUTION_EVENTS = 5000;
export const MAX_S11_REVIEW_REQUESTS = 2000;
export const MAX_S11_REVIEWS = 5000;

export class CrmS11Store {
  private filePath: string;
  private state: S11StoreState;

  constructor(filePath = DEFAULT_STORE_FILE) {
    this.filePath = filePath;
    this.state = this.load();
  }

  private enforceRingBufferCaps(): void {
    if (this.state.attributionEvents.length > MAX_S11_ATTRIBUTION_EVENTS) {
      this.state.attributionEvents = this.state.attributionEvents.slice(-MAX_S11_ATTRIBUTION_EVENTS);
    }
    if (this.state.reviewRequests.length > MAX_S11_REVIEW_REQUESTS) {
      this.state.reviewRequests.length = MAX_S11_REVIEW_REQUESTS;
    }
    if (this.state.reviews.length > MAX_S11_REVIEWS) {
      this.state.reviews.length = MAX_S11_REVIEWS;
    }
  }

  private load(): S11StoreState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<S11StoreState>;
        return { ...emptyState(), ...parsed };
      }
    } catch {
      // Recover with empty state if corrupt
    }
    return emptyState();
  }

  public async initializeFromPostgres() {
    return pgModulePersistence.initializeStore<S11StoreState>({
      storeKey: 'crm_s11',
      legacyFilePath: this.filePath,
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      normalizeState: (parsed) => ({ ...emptyState(), ...parsed }),
    });
  }

  public async flushToPostgres(): Promise<boolean> {
    return pgModulePersistence.flushNow('crm_s11', this.state);
  }

  public flushSync(): void {
    this.enforceRingBufferCaps();
    if (!pgDriver.isActive()) {
      try {
        const dir = path.dirname(this.filePath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        const tmp = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf-8');
        fs.renameSync(tmp, this.filePath);
      } catch (err) {
        console.error(
          '[crm-s11] Failed local disk persist:',
          err instanceof Error ? err.message : err
        );
      }
    }
    pgModulePersistence.scheduleSave('crm_s11', this.state);
  }

  public resetForTest(inMemoryOnly = false): void {
    this.state = emptyState();
    if (!inMemoryOnly && fs.existsSync(this.filePath)) {
      fs.unlinkSync(this.filePath);
    }
  }

  private ensureSeeded(locationId: string): void {
    if (this.state.seededLocations.includes(locationId)) return;
    this.state.seededLocations.push(locationId);
    const now = new Date().toISOString();

    // Memberships seed
    this.state.portals[locationId] = {
      locationId,
      portalUrl: `https://portal.crm.local/${locationId.slice(-6)}`,
      customDomain: 'portal.example.com',
      brandName: 'Member Hub',
      primaryColor: '#2563eb',
      invitedCount: 48,
      usersCount: 31,
      lastMagicLink: null,
      mobileAppEnabled: true,
      updatedAt: now,
    };

    const sampleCourseId = makeId('crs');
    this.state.courses.push(
      {
        id: sampleCourseId,
        locationId,
        title: 'Foundations of High-Converting Funnels (Sample)',
        theme: 'neo',
        modulesCount: 5,
        lessonsCount: 18,
        studentsCount: 142,
        completionRate: 64,
        revenueCents: 1245000,
        isSample: true,
        status: 'published',
        updatedAt: now,
      },
      {
        id: makeId('crs'),
        locationId,
        title: 'Client Retention Playbook',
        theme: 'classic',
        modulesCount: 4,
        lessonsCount: 12,
        studentsCount: 68,
        completionRate: 78,
        revenueCents: 680000,
        isSample: false,
        status: 'published',
        updatedAt: now,
      }
    );

    this.state.offers.push({
      id: makeId('off'),
      locationId,
      title: 'All-Access Annual Pass',
      courseId: sampleCourseId,
      priceCents: 29900,
      billingType: 'one_time',
      upsellEnabled: true,
      checkoutsCount: 84,
      status: 'active',
    });

    this.state.communities.push({
      id: makeId('grp'),
      locationId,
      name: 'Founders Inner Circle',
      privacy: 'private',
      membersCount: 126,
      postsCount: 348,
      channels: ['Announcements', 'Wins', 'Q&A', 'Resources'],
      leaderboard: [
        { memberName: 'Ana Costa', points: 1420, level: 6 },
        { memberName: 'Carlos Mendez', points: 1185, level: 5 },
        { memberName: 'Jordan Lee', points: 940, level: 4 },
      ],
      createdAt: now,
    });

    this.state.credentials.push({
      id: makeId('crd'),
      locationId,
      kind: 'certificate',
      title: 'Certified Funnel Architect',
      recipientName: 'Ana Costa',
      recipientEmail: 'ana@example.com',
      courseTitle: 'Client Retention Playbook',
      verificationCode: `CERT-${crypto.randomBytes(16).toString('hex').toUpperCase()}`,
      issuedAt: now,
    });

    this.state.gokollab.push({
      id: makeId('gkl'),
      locationId,
      title: 'Founders Inner Circle',
      category: 'Marketing & Growth',
      type: 'community',
      priceLabel: '$49/mo',
      listed: true,
      subscribers: 42,
    });

    // Media Storage seed
    const folderId = makeId('fld');
    this.state.mediaFolders.push({
      id: folderId,
      locationId,
      name: 'Brand Assets',
      parentId: null,
      createdAt: now,
    });

    this.state.mediaAssets.push(
      {
        id: makeId('med'),
        locationId,
        folderId,
        name: 'hero-banner.png',
        mimeType: 'image/png',
        kind: 'image',
        sizeBytes: 482000,
        cdnUrl: `https://cdn.hubagy.com/media/${locationId.slice(-6)}/hero-banner.png`,
        trashed: false,
        createdAt: now,
      },
      {
        id: makeId('med'),
        locationId,
        folderId: null,
        name: 'welcome-onboarding.mp4',
        mimeType: 'video/mp4',
        kind: 'video',
        sizeBytes: 18400000,
        cdnUrl: `https://cdn.hubagy.com/media/${locationId.slice(-6)}/welcome-onboarding.mp4`,
        trashed: false,
        createdAt: now,
      },
      {
        id: makeId('med'),
        locationId,
        folderId: null,
        name: 'service-brochure.pdf',
        mimeType: 'application/pdf',
        kind: 'document',
        sizeBytes: 1240000,
        cdnUrl: `https://cdn.hubagy.com/media/${locationId.slice(-6)}/service-brochure.pdf`,
        trashed: false,
        createdAt: now,
      }
    );

    // Reputation seed
    this.state.reputationChecklist[locationId] = [
      { key: 'connect_gbp', label: 'Connect Google Business Profile', completed: true, targetTab: 'settings' },
      { key: 'setup_link', label: 'Setup Review Link', completed: true, targetTab: 'settings' },
      { key: 'config_ai', label: 'Configure Reviews AI', completed: false, targetTab: 'settings' },
      { key: 'create_widget', label: 'Create a Review Widget', completed: true, targetTab: 'widgets' },
      { key: 'first_request', label: 'Send your 1st Review Request', completed: true, targetTab: 'requests' },
      { key: 'more_platforms', label: 'Connect more platforms', completed: false, targetTab: 'settings' },
    ];

    this.state.reviewRequests.push({
      id: makeId('rrq'),
      locationId,
      contactName: 'Sofia Martins',
      contactEmail: 'sofia@example.com',
      contactPhone: '+5511988887777',
      channel: 'whatsapp',
      status: 'clicked',
      sentAt: now,
    });

    this.state.reviews.push(
      {
        id: makeId('rev'),
        locationId,
        authorName: 'Rafael Oliveira',
        source: 'google',
        rating: 5,
        comment: 'Outstanding onboarding and super fast support team.',
        sentiment: 'positive',
        replyText: 'Thank you Rafael! Thrilled to support your team.',
        repliedAt: now,
        flaggedSpam: false,
        createdAt: now,
      },
      {
        id: makeId('rev'),
        locationId,
        authorName: 'Elena Ruiz',
        source: 'facebook',
        rating: 4,
        comment: 'Great platform overall, would love more export presets.',
        sentiment: 'positive',
        replyText: null,
        repliedAt: null,
        flaggedSpam: false,
        createdAt: now,
      },
      {
        id: makeId('rev'),
        locationId,
        authorName: 'Mark Davis',
        source: 'google',
        rating: 2,
        comment: 'Waiting for domain propagation took longer than expected.',
        sentiment: 'negative',
        replyText: null,
        repliedAt: null,
        flaggedSpam: false,
        createdAt: now,
      }
    );

    this.state.videoTestimonials.push({
      id: makeId('vid'),
      locationId,
      title: 'How we doubled booked calls',
      submitterName: 'Lucas Andrade',
      shareSlug: `vt-${crypto.randomBytes(16).toString('hex')}`,
      durationSec: 64,
      status: 'approved',
      embedUrl: `https://cdn.hubagy.com/testimonials/${locationId.slice(-6)}/vt-1.mp4`,
      createdAt: now,
    });

    const wId = makeId('wgt');
    this.state.reviewWidgets.push({
      id: wId,
      locationId,
      name: 'Homepage Social Proof',
      layout: 'masonry',
      minRating: 4,
      accentColor: '#2563eb',
      embedSnippet: buildWidgetSnippet(locationId, wId, 'masonry', '#2563eb', 4),
      updatedAt: now,
    });

    this.state.listings.push(
      { id: makeId('lst'), locationId, directory: 'Google Business Profile', napStatus: 'synced', profileUrl: 'https://maps.google.com', lastCheckedAt: now },
      { id: makeId('lst'), locationId, directory: 'Facebook Pages', napStatus: 'synced', profileUrl: 'https://facebook.com', lastCheckedAt: now },
      { id: makeId('lst'), locationId, directory: 'Yelp', napStatus: 'mismatch', profileUrl: 'https://yelp.com', lastCheckedAt: now }
    );

    this.state.gbpChecklist[locationId] = [
      { id: 'gbp_hours', title: 'Add complete business hours', category: 'Profile', completed: true },
      { id: 'gbp_photos', title: 'Upload 10+ high-res photos', category: 'Media', completed: false },
      { id: 'gbp_categories', title: 'Set primary and secondary categories', category: 'SEO', completed: true },
      { id: 'gbp_qa', title: 'Seed top 5 customer Q&As', category: 'Engagement', completed: false },
    ];

    this.state.reputationSettings[locationId] = {
      locationId,
      aiMode: 'suggestive',
      waitTimeMinutes: 15,
      dripModeEnabled: false,
      aiAgents: [],
      reviewLink: `https://g.page/r/${locationId.slice(-6)}/review`,
      smsTemplate: 'Hi {{contact.first_name}}, thanks for visiting! Share your review: {{review.link}}',
      emailSubject: 'How was your experience with us?',
      emailBody: 'We appreciate your feedback. Click here to review us: {{review.link}}',
      whatsappTemplate: 'Hello {{contact.first_name}}, could you rate our service? {{review.link}}',
      qrShortCode: `rev-${locationId.slice(-6)}`,
      mirrorInConversations: true,
      googleConnected: true,
      facebookConnected: false,
      updatedAt: now,
    };

    // Reporting seed
    this.state.customReports.push({
      id: makeId('rpt'),
      locationId,
      name: 'Executive Monthly Growth Report',
      schedule: 'monthly',
      widgetsCount: 8,
      lastSentAt: now,
      createdAt: now,
    });

    this.state.attributionEvents.push(
      {
        id: makeId('att'),
        locationId,
        eventType: 'form.submitted',
        source: 'Google Ads',
        contact: 'Rafael Oliveira',
        campaign: 'Q4 Lead Capture',
        utmMedium: 'cpc',
        utmContent: 'headline_a',
        utmSource: 'google',
        utmTerm: 'crm automation',
        referrer: 'https://www.google.com',
        urlLink: '/opt-in',
        revenueCents: 150000,
        attributionModel: 'first',
        createdAt: now,
      },
      {
        id: makeId('att'),
        locationId,
        eventType: 'checkout.completed',
        source: 'Meta Ads',
        contact: 'Sofia Martins',
        campaign: 'Retargeting Offer',
        utmMedium: 'paid_social',
        utmContent: 'video_testimonial',
        utmSource: 'facebook',
        utmTerm: 'growth suite',
        referrer: 'https://www.instagram.com',
        urlLink: '/checkout',
        revenueCents: 299000,
        attributionModel: 'last',
        createdAt: now,
      }
    );

    this.state.callReports[locationId] = [
      { id: makeId('cal'), agentName: 'Ana Costa', direction: 'incoming', status: 'answered', firstTimeCaller: true, durationSec: 214, trackingNumber: '+1-555-0102', createdAt: now },
      { id: makeId('cal'), agentName: 'Carlos Mendez', direction: 'outgoing', status: 'answered', firstTimeCaller: false, durationSec: 162, trackingNumber: '+1-555-0105', createdAt: now },
      { id: makeId('cal'), agentName: 'Ana Costa', direction: 'incoming', status: 'missed', firstTimeCaller: true, durationSec: 0, trackingNumber: '+1-555-0102', createdAt: now },
    ];

    this.state.appointmentReports[locationId] = [
      { id: makeId('apt'), calendarName: 'Strategy Discovery Call', ownerName: 'Ana Costa', booked: 42, confirmed: 38, showed: 31, noShow: 5, cancelled: 6 },
      { id: makeId('apt'), calendarName: 'Onboarding Kickoff', ownerName: 'Carlos Mendez', booked: 28, confirmed: 26, showed: 24, noShow: 2, cancelled: 2 },
    ];

    this.flushSync();
  }

  // ---- Memberships ----
  public getPortal(locationId: string): CrmPortalState {
    this.ensureSeeded(locationId);
    return this.state.portals[locationId];
  }

  public updatePortal(locationId: string, patch: Partial<CrmPortalState>): CrmPortalState {
    this.ensureSeeded(locationId);
    const cur = this.state.portals[locationId];
    const next: CrmPortalState = { ...cur, ...patch, locationId, updatedAt: new Date().toISOString() };
    this.state.portals[locationId] = next;
    this.flushSync();
    return next;
  }

  public generatePortalMagicLink(locationId: string): { magicLink: string; portal: CrmPortalState } {
    this.ensureSeeded(locationId);
    const token = crypto.randomBytes(16).toString('hex');
    const portal = this.state.portals[locationId];
    const magicLink = `${portal.portalUrl}?magic=${token}`;
    portal.lastMagicLink = magicLink;
    portal.updatedAt = new Date().toISOString();
    this.flushSync();
    return { magicLink, portal };
  }

  public inviteToPortal(locationId: string, email: string): CrmPortalState {
    this.ensureSeeded(locationId);
    const portal = this.state.portals[locationId];
    if (email.includes('@')) portal.invitedCount += 1;
    portal.updatedAt = new Date().toISOString();
    this.flushSync();
    return portal;
  }

  public getCoursesOverview(locationId: string) {
    this.ensureSeeded(locationId);
    const courses = this.state.courses.filter((c) => c.locationId === locationId);
    const offers = this.state.offers.filter((o) => o.locationId === locationId);
    const revenue = courses.reduce((s, c) => s + c.revenueCents, 0);
    const totalCheckouts = offers.reduce((s, o) => s + o.checkoutsCount, 0);
    const students = courses.reduce((s, c) => s + c.studentsCount, 0);
    const kpis: CrmCourseDashboardKpis = {
      revenueGeneratedCents: revenue,
      totalCheckouts,
      upsellConversions: Math.round(totalCheckouts * 0.24),
      aovCents: totalCheckouts > 0 ? Math.round(revenue / totalCheckouts) : 0,
      aovPerUserCents: students > 0 ? Math.round(revenue / students) : 0,
      highestOrderValueCents: offers.reduce((m, o) => Math.max(m, o.priceCents), 0),
      funnelStages: [
        { label: 'Enrolled', count: students, percent: 100 },
        { label: 'Started Lesson 1', count: Math.round(students * 0.82), percent: 82 },
        { label: '50% Complete', count: Math.round(students * 0.56), percent: 56 },
        { label: 'Completed', count: Math.round(students * 0.34), percent: 34 },
      ],
      hasSampleData: courses.some((c) => c.isSample),
    };
    return { kpis, courses, offers };
  }

  public createCourse(locationId: string, input: { title: string; theme?: CrmCourseProduct['theme'] }): CrmCourseProduct {
    this.ensureSeeded(locationId);
    const course: CrmCourseProduct = {
      id: makeId('crs'),
      locationId,
      title: input.title.trim(),
      theme: input.theme || 'neo',
      modulesCount: 1,
      lessonsCount: 3,
      studentsCount: 0,
      completionRate: 0,
      revenueCents: 0,
      isSample: false,
      status: 'draft',
      updatedAt: new Date().toISOString(),
    };
    this.state.courses.unshift(course);
    this.flushSync();
    return course;
  }

  public updateCourse(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmCourseProduct, 'title' | 'theme' | 'status' | 'modulesCount' | 'lessonsCount'>>
  ): CrmCourseProduct | null {
    const course = this.state.courses.find((c) => c.locationId === locationId && c.id === id);
    if (!course) return null;
    if (typeof patch.title === 'string' && patch.title.trim()) course.title = patch.title.trim();
    if (patch.theme && ['neo', 'classic', 'marathon'].includes(patch.theme)) course.theme = patch.theme;
    if (patch.status && ['draft', 'published'].includes(patch.status)) course.status = patch.status;
    if (typeof patch.modulesCount === 'number' && Number.isFinite(patch.modulesCount)) {
      course.modulesCount = Math.max(0, Math.round(patch.modulesCount));
    }
    if (typeof patch.lessonsCount === 'number' && Number.isFinite(patch.lessonsCount)) {
      course.lessonsCount = Math.max(0, Math.round(patch.lessonsCount));
    }
    course.updatedAt = new Date().toISOString();
    this.flushSync();
    return course;
  }

  public deleteCourse(locationId: string, id: string): boolean {
    const idx = this.state.courses.findIndex((c) => c.locationId === locationId && c.id === id);
    if (idx < 0) return false;
    this.state.courses.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public clearSampleCourses(locationId: string): { removed: number } {
    this.ensureSeeded(locationId);
    const before = this.state.courses.length;
    this.state.courses = this.state.courses.filter((c) => !(c.locationId === locationId && c.isSample));
    const removed = before - this.state.courses.length;
    this.flushSync();
    return { removed };
  }

  public listCommunities(locationId: string): CrmCommunityGroup[] {
    this.ensureSeeded(locationId);
    return this.state.communities.filter((g) => g.locationId === locationId);
  }

  public createCommunity(locationId: string, input: { name: string; privacy?: CrmCommunityGroup['privacy'] }): CrmCommunityGroup {
    this.ensureSeeded(locationId);
    const group: CrmCommunityGroup = {
      id: makeId('grp'),
      locationId,
      name: input.name.trim(),
      privacy: input.privacy || 'private',
      membersCount: 1,
      postsCount: 0,
      channels: ['Announcements', 'General'],
      leaderboard: [],
      createdAt: new Date().toISOString(),
    };
    this.state.communities.unshift(group);
    this.flushSync();
    return group;
  }

  public updateCommunity(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmCommunityGroup, 'name' | 'privacy' | 'channels'>>
  ): CrmCommunityGroup | null {
    const grp = this.state.communities.find((g) => g.locationId === locationId && g.id === id);
    if (!grp) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) grp.name = patch.name.trim();
    if (patch.privacy && ['public', 'private', 'paid'].includes(patch.privacy)) grp.privacy = patch.privacy;
    if (Array.isArray(patch.channels)) {
      grp.channels = patch.channels.map((ch) => String(ch).trim()).filter(Boolean);
    }
    this.flushSync();
    return grp;
  }

  public deleteCommunity(locationId: string, id: string): boolean {
    const idx = this.state.communities.findIndex((g) => g.locationId === locationId && g.id === id);
    if (idx < 0) return false;
    this.state.communities.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listCredentials(locationId: string): CrmCredentialRecord[] {
    this.ensureSeeded(locationId);
    return this.state.credentials.filter((c) => c.locationId === locationId);
  }

  public issueCredential(
    locationId: string,
    input: { kind: 'certificate' | 'badge'; title: string; recipientName: string; recipientEmail: string; courseTitle: string }
  ): CrmCredentialRecord {
    this.ensureSeeded(locationId);
    const rec: CrmCredentialRecord = {
      id: makeId('crd'),
      locationId,
      kind: input.kind,
      title: input.title.trim(),
      recipientName: input.recipientName.trim(),
      recipientEmail: input.recipientEmail.trim(),
      courseTitle: input.courseTitle.trim(),
      verificationCode: `CERT-${crypto.randomBytes(16).toString('hex').toUpperCase()}`,
      issuedAt: new Date().toISOString(),
    };
    this.state.credentials.unshift(rec);
    this.flushSync();
    return rec;
  }

  public verifyCredentialPublic(code: string): CrmCredentialRecord | null {
    return this.state.credentials.find((c) => c.verificationCode.toUpperCase() === code.trim().toUpperCase()) ?? null;
  }

  public updateCredential(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmCredentialRecord, 'kind' | 'title' | 'recipientName' | 'recipientEmail' | 'courseTitle'>>
  ): CrmCredentialRecord | null {
    const rec = this.state.credentials.find((c) => c.locationId === locationId && c.id === id);
    if (!rec) return null;
    if (patch.kind === 'certificate' || patch.kind === 'badge') rec.kind = patch.kind;
    if (typeof patch.title === 'string' && patch.title.trim()) rec.title = patch.title.trim();
    if (typeof patch.recipientName === 'string' && patch.recipientName.trim()) {
      rec.recipientName = patch.recipientName.trim();
    }
    if (typeof patch.recipientEmail === 'string' && patch.recipientEmail.trim()) {
      rec.recipientEmail = patch.recipientEmail.trim();
    }
    if (typeof patch.courseTitle === 'string' && patch.courseTitle.trim()) {
      rec.courseTitle = patch.courseTitle.trim();
    }
    this.flushSync();
    return rec;
  }

  public deleteCredential(locationId: string, id: string): boolean {
    const idx = this.state.credentials.findIndex((c) => c.locationId === locationId && c.id === id);
    if (idx < 0) return false;
    this.state.credentials.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listGokollab(locationId: string): CrmGokollabListing[] {
    this.ensureSeeded(locationId);
    return this.state.gokollab.filter((g) => g.locationId === locationId);
  }

  // ---- Media Storage ----
  public getMediaOverview(locationId: string, includeTrashed = false): { folders: CrmMediaFolder[]; assets: CrmMediaAsset[]; quota: CrmMediaQuota } {
    this.ensureSeeded(locationId);
    const folders = this.state.mediaFolders.filter((f) => f.locationId === locationId);
    const allAssets = this.state.mediaAssets.filter((a) => a.locationId === locationId);
    const assets = includeTrashed ? allAssets.filter((a) => a.trashed) : allAssets.filter((a) => !a.trashed);
    const usedBytes = allAssets.filter((a) => !a.trashed).reduce((s, a) => s + a.sizeBytes, 0);
    return {
      folders,
      assets,
      quota: { usedBytes, limitBytes: MEDIA_LIMIT_BYTES, fileCount: allAssets.filter((a) => !a.trashed).length },
    };
  }

  public createMediaFolder(locationId: string, name: string, parentId: string | null = null): CrmMediaFolder {
    this.ensureSeeded(locationId);
    const folder: CrmMediaFolder = {
      id: makeId('fld'),
      locationId,
      name: name.trim(),
      parentId,
      createdAt: new Date().toISOString(),
    };
    this.state.mediaFolders.push(folder);
    this.flushSync();
    return folder;
  }

  public updateMediaFolder(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmMediaFolder, 'name' | 'parentId'>>
  ): CrmMediaFolder | null {
    const folder = this.state.mediaFolders.find((f) => f.locationId === locationId && f.id === id);
    if (!folder) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) folder.name = patch.name.trim();
    if (patch.parentId !== undefined) folder.parentId = patch.parentId === id ? null : patch.parentId;
    this.flushSync();
    return folder;
  }

  public deleteMediaFolder(locationId: string, id: string): boolean {
    const idx = this.state.mediaFolders.findIndex((f) => f.locationId === locationId && f.id === id);
    if (idx < 0) return false;
    this.state.mediaFolders.splice(idx, 1);
    // Unassign assets and child folders pointing to the removed folder
    for (const a of this.state.mediaAssets) {
      if (a.locationId === locationId && a.folderId === id) a.folderId = null;
    }
    for (const f of this.state.mediaFolders) {
      if (f.locationId === locationId && f.parentId === id) f.parentId = null;
    }
    this.flushSync();
    return true;
  }

  public updateMediaAsset(
    locationId: string,
    assetId: string,
    patch: Partial<Pick<CrmMediaAsset, 'name' | 'folderId'>>
  ): CrmMediaAsset | null {
    const asset = this.state.mediaAssets.find((a) => a.locationId === locationId && a.id === assetId);
    if (!asset) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) asset.name = patch.name.trim();
    if (patch.folderId !== undefined) asset.folderId = patch.folderId || null;
    this.flushSync();
    return asset;
  }

  public addMediaAsset(
    locationId: string,
    input: { name: string; mimeType: string; sizeBytes: number; folderId?: string | null }
  ): CrmMediaAsset {
    this.ensureSeeded(locationId);
    const safeName = input.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const asset: CrmMediaAsset = {
      id: makeId('med'),
      locationId,
      folderId: input.folderId ?? null,
      name: input.name.trim(),
      mimeType: input.mimeType,
      kind: inferMediaKind(input.mimeType),
      sizeBytes: Math.max(0, input.sizeBytes),
      cdnUrl: `https://cdn.hubagy.com/media/${locationId.slice(-6)}/${Date.now()}-${safeName}`,
      trashed: false,
      createdAt: new Date().toISOString(),
    };
    this.state.mediaAssets.unshift(asset);
    this.flushSync();
    return asset;
  }

  public setMediaTrashed(locationId: string, assetId: string, trashed: boolean): CrmMediaAsset | null {
    const asset = this.state.mediaAssets.find((a) => a.locationId === locationId && a.id === assetId);
    if (!asset) return null;
    asset.trashed = trashed;
    this.flushSync();
    return asset;
  }

  public deleteMediaPermanently(locationId: string, assetId: string): boolean {
    const idx = this.state.mediaAssets.findIndex((a) => a.locationId === locationId && a.id === assetId);
    if (idx < 0) return false;
    this.state.mediaAssets.splice(idx, 1);
    this.flushSync();
    return true;
  }

  // ---- Reputation ----
  public getReputationOverview(locationId: string) {
    this.ensureSeeded(locationId);
    const reviews = this.state.reviews.filter((r) => r.locationId === locationId && !r.flaggedSpam);
    const requests = this.state.reviewRequests.filter((r) => r.locationId === locationId);
    const avgRating = reviews.length > 0 ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(2)) : 0;
    const sentiment = {
      positive: reviews.filter((r) => r.sentiment === 'positive').length,
      neutral: reviews.filter((r) => r.sentiment === 'neutral').length,
      negative: reviews.filter((r) => r.sentiment === 'negative').length,
    };
    return {
      invitesSent: requests.length,
      invitesGoal: 50,
      reviewsReceived: reviews.length,
      avgRating,
      sentiment,
      responseRate: reviews.length > 0 ? Math.round((reviews.filter((r) => r.replyText).length / reviews.length) * 100) : 0,
      checklist: this.state.reputationChecklist[locationId] || [],
    };
  }

  public toggleChecklistItem(locationId: string, key: string): CrmReputationChecklistItem[] {
    this.ensureSeeded(locationId);
    const list = this.state.reputationChecklist[locationId] || [];
    const item = list.find((i) => i.key === key);
    if (item) item.completed = !item.completed;
    this.flushSync();
    return list;
  }

  public listReviewRequests(locationId: string): CrmReviewRequest[] {
    this.ensureSeeded(locationId);
    return this.state.reviewRequests.filter((r) => r.locationId === locationId);
  }

  public createReviewRequest(
    locationId: string,
    input: { contactName: string; contactEmail?: string; contactPhone?: string; channel: CrmReviewRequest['channel'] }
  ): CrmReviewRequest {
    this.ensureSeeded(locationId);
    const req: CrmReviewRequest = {
      id: makeId('rrq'),
      locationId,
      contactName: input.contactName.trim(),
      contactEmail: (input.contactEmail || '').trim(),
      contactPhone: (input.contactPhone || '').trim(),
      channel: input.channel,
      status: 'sent',
      sentAt: new Date().toISOString(),
    };
    this.state.reviewRequests.unshift(req);
    const step = (this.state.reputationChecklist[locationId] || []).find((i) => i.key === 'first_request');
    if (step) step.completed = true;
    this.flushSync();
    return req;
  }

  public updateReviewRequest(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmReviewRequest, 'contactName' | 'contactEmail' | 'contactPhone' | 'channel' | 'status'>>
  ): CrmReviewRequest | null {
    const req = this.state.reviewRequests.find((r) => r.locationId === locationId && r.id === id);
    if (!req) return null;
    if (typeof patch.contactName === 'string' && patch.contactName.trim()) req.contactName = patch.contactName.trim();
    if (typeof patch.contactEmail === 'string') req.contactEmail = patch.contactEmail.trim();
    if (typeof patch.contactPhone === 'string') req.contactPhone = patch.contactPhone.trim();
    if (patch.channel && ['sms', 'email', 'whatsapp'].includes(patch.channel)) req.channel = patch.channel;
    if (patch.status && ['sent', 'opened', 'clicked', 'reviewed', 'failed'].includes(patch.status)) req.status = patch.status;
    this.flushSync();
    return req;
  }

  public deleteReviewRequest(locationId: string, id: string): boolean {
    const idx = this.state.reviewRequests.findIndex((r) => r.locationId === locationId && r.id === id);
    if (idx < 0) return false;
    this.state.reviewRequests.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listReviews(locationId: string): CrmReviewItem[] {
    this.ensureSeeded(locationId);
    return this.state.reviews.filter((r) => r.locationId === locationId);
  }

  public replyToReview(locationId: string, reviewId: string, replyText: string): CrmReviewItem | null {
    const rev = this.state.reviews.find((r) => r.locationId === locationId && r.id === reviewId);
    if (!rev) return null;
    rev.replyText = replyText.trim();
    rev.repliedAt = new Date().toISOString();
    this.flushSync();
    return rev;
  }

  public deleteReviewReply(locationId: string, reviewId: string): CrmReviewItem | null {
    const rev = this.state.reviews.find((r) => r.locationId === locationId && r.id === reviewId);
    if (!rev) return null;
    rev.replyText = null;
    rev.repliedAt = null;
    this.flushSync();
    return rev;
  }

  public generateReviewAiSummary(locationId: string): { summary: string; avgRating: number; count: number } {
    this.ensureSeeded(locationId);
    const reviews = this.state.reviews.filter((r) => r.locationId === locationId && !r.flaggedSpam);
    const avg = reviews.length > 0 ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(2)) : 0;
    const pos = reviews.filter((r) => r.sentiment === 'positive').length;
    const neg = reviews.filter((r) => r.sentiment === 'negative').length;
    return {
      avgRating: avg,
      count: reviews.length,
      summary: `Based on ${reviews.length} active reviews (${avg}/5.0 avg): ${pos} positive highlights praise onboarding speed and team support; ${neg} critical feedback items point to DNS propagation turnaround.`,
    };
  }

  public listVideoTestimonials(locationId: string): CrmVideoTestimonial[] {
    this.ensureSeeded(locationId);
    return this.state.videoTestimonials.filter((v) => v.locationId === locationId);
  }

  public createVideoTestimonial(locationId: string, input: { title: string; submitterName: string }): CrmVideoTestimonial {
    this.ensureSeeded(locationId);
    const slug = `vt-${crypto.randomBytes(16).toString('hex')}`;
    const vt: CrmVideoTestimonial = {
      id: makeId('vid'),
      locationId,
      title: input.title.trim(),
      submitterName: input.submitterName.trim(),
      shareSlug: slug,
      durationSec: 45,
      status: 'pending',
      embedUrl: `https://cdn.hubagy.com/testimonials/${slug}.mp4`,
      createdAt: new Date().toISOString(),
    };
    this.state.videoTestimonials.unshift(vt);
    this.flushSync();
    return vt;
  }

  public getPublicVideoTestimonial(slug: string): CrmVideoTestimonial | null {
    return this.state.videoTestimonials.find((v) => v.shareSlug === slug) ?? null;
  }

  public updateVideoTestimonialStatus(
    locationId: string,
    id: string,
    status: CrmVideoTestimonial['status'],
    meta?: Partial<Pick<CrmVideoTestimonial, 'title' | 'submitterName'>>
  ): CrmVideoTestimonial | null {
    const vt = this.state.videoTestimonials.find((v) => v.locationId === locationId && v.id === id);
    if (!vt) return null;
    if (status) vt.status = status;
    if (typeof meta?.title === 'string' && meta.title.trim()) vt.title = meta.title.trim();
    if (typeof meta?.submitterName === 'string' && meta.submitterName.trim()) {
      vt.submitterName = meta.submitterName.trim();
    }
    this.flushSync();
    return vt;
  }

  public deleteVideoTestimonial(locationId: string, id: string): boolean {
    const idx = this.state.videoTestimonials.findIndex((v) => v.locationId === locationId && v.id === id);
    if (idx < 0) return false;
    this.state.videoTestimonials.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listReviewWidgets(locationId: string): CrmReviewWidget[] {
    this.ensureSeeded(locationId);
    return this.state.reviewWidgets.filter((w) => w.locationId === locationId);
  }

  public createReviewWidget(
    locationId: string,
    input: { name: string; layout: ReputationWidgetLayout; minRating?: number; accentColor?: string }
  ): CrmReviewWidget {
    this.ensureSeeded(locationId);
    const id = makeId('wgt');
    const minRating = Math.min(5, Math.max(1, Number(input.minRating ?? 4)));
    const accentColor = input.accentColor && /^#[0-9a-fA-F]{3,6}$/.test(input.accentColor) ? input.accentColor : '#2563eb';
    const w: CrmReviewWidget = {
      id,
      locationId,
      name: input.name.trim(),
      layout: input.layout,
      minRating,
      accentColor,
      embedSnippet: buildWidgetSnippet(locationId, id, input.layout, accentColor, minRating),
      updatedAt: new Date().toISOString(),
    };
    this.state.reviewWidgets.unshift(w);
    this.flushSync();
    return w;
  }

  public updateReviewWidget(
    locationId: string,
    id: string,
    patch: Partial<{ name: string; layout: ReputationWidgetLayout; minRating: number; accentColor: string }>
  ): CrmReviewWidget | null {
    const w = this.state.reviewWidgets.find((x) => x.locationId === locationId && x.id === id);
    if (!w) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) w.name = patch.name.trim();
    if (patch.layout) w.layout = patch.layout;
    if (typeof patch.minRating === 'number' && Number.isFinite(patch.minRating)) {
      w.minRating = Math.min(5, Math.max(1, Math.round(patch.minRating)));
    }
    if (typeof patch.accentColor === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(patch.accentColor)) {
      w.accentColor = patch.accentColor;
    }
    w.embedSnippet = buildWidgetSnippet(locationId, w.id, w.layout, w.accentColor, w.minRating);
    w.updatedAt = new Date().toISOString();
    this.flushSync();
    return w;
  }

  public deleteReviewWidget(locationId: string, id: string): boolean {
    const idx = this.state.reviewWidgets.findIndex((x) => x.locationId === locationId && x.id === id);
    if (idx < 0) return false;
    this.state.reviewWidgets.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public listListings(locationId: string): CrmListingItem[] {
    this.ensureSeeded(locationId);
    return this.state.listings.filter((l) => l.locationId === locationId);
  }

  public getGbpChecklist(locationId: string): CrmGbpChecklistItem[] {
    this.ensureSeeded(locationId);
    return this.state.gbpChecklist[locationId] || [];
  }

  public toggleGbpItem(locationId: string, id: string): CrmGbpChecklistItem[] {
    this.ensureSeeded(locationId);
    const list = this.state.gbpChecklist[locationId] || [];
    const item = list.find((i) => i.id === id);
    if (item) item.completed = !item.completed;
    this.flushSync();
    return list;
  }

  public getReputationSettings(locationId: string): CrmReputationSettings {
    this.ensureSeeded(locationId);
    return this.state.reputationSettings[locationId];
  }

  public updateReputationSettings(locationId: string, patch: Partial<CrmReputationSettings>): CrmReputationSettings {
    this.ensureSeeded(locationId);
    const cur = this.state.reputationSettings[locationId];
    const next: CrmReputationSettings = {
      ...cur,
      ...patch,
      locationId,
      updatedAt: new Date().toISOString(),
    };
    this.state.reputationSettings[locationId] = next;
    if (next.aiMode !== 'off') {
      const step = (this.state.reputationChecklist[locationId] || []).find((i) => i.key === 'config_ai');
      if (step) step.completed = true;
    }
    this.flushSync();
    return next;
  }

  public createStarterReviewAgents(locationId: string): CrmReputationSettings {
    this.ensureSeeded(locationId);
    const s = this.state.reputationSettings[locationId];
    if (s.aiAgents.length === 0) {
      const now = new Date().toISOString();
      s.aiAgents = [
        { id: makeId('rai'), name: 'Positive Gratitude Agent', reviewType: 'positive', reviewSource: 'all', tone: 'Warm & Enthusiastic', responsesCount: 24, updatedAt: now },
        { id: makeId('rai'), name: 'Service Recovery Agent', reviewType: 'negative', reviewSource: 'all', tone: 'Empathetic & Solution-Focused', responsesCount: 6, updatedAt: now },
      ];
      s.updatedAt = now;
      this.flushSync();
    }
    return s;
  }

  // ---- Reporting ----
  public listCustomReports(locationId: string): CrmCustomReport[] {
    this.ensureSeeded(locationId);
    return this.state.customReports.filter((r) => r.locationId === locationId);
  }

  public createCustomReport(locationId: string, input: { name: string; schedule?: CrmCustomReport['schedule'] }): CrmCustomReport {
    this.ensureSeeded(locationId);
    const rpt: CrmCustomReport = {
      id: makeId('rpt'),
      locationId,
      name: input.name.trim(),
      schedule: input.schedule || 'weekly',
      widgetsCount: 4,
      lastSentAt: null,
      createdAt: new Date().toISOString(),
    };
    this.state.customReports.unshift(rpt);
    this.flushSync();
    return rpt;
  }

  public updateCustomReport(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmCustomReport, 'name' | 'schedule' | 'widgetsCount'>>
  ): CrmCustomReport | null {
    const rpt = this.state.customReports.find((r) => r.locationId === locationId && r.id === id);
    if (!rpt) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) rpt.name = patch.name.trim();
    if (patch.schedule && ['daily', 'weekly', 'monthly', 'none'].includes(patch.schedule)) {
      rpt.schedule = patch.schedule;
    }
    if (typeof patch.widgetsCount === 'number' && Number.isFinite(patch.widgetsCount)) {
      rpt.widgetsCount = Math.max(1, Math.round(patch.widgetsCount));
    }
    this.flushSync();
    return rpt;
  }

  public deleteCustomReport(locationId: string, id: string): boolean {
    const idx = this.state.customReports.findIndex((r) => r.locationId === locationId && r.id === id);
    if (idx < 0) return false;
    this.state.customReports.splice(idx, 1);
    this.flushSync();
    return true;
  }

  public getAdsReport(locationId: string, platform: 'google' | 'meta'): CrmAdsReportMetrics {
    this.ensureSeeded(locationId);
    if (platform === 'google') {
      return {
        platform: 'google',
        impressions: 48200,
        clicks: 2410,
        conversions: 138,
        spendCents: 342000,
        cpcCents: 142,
        ctr: 5.0,
        cplCents: 2478,
        roas: 4.1,
        rows: [
          { name: 'Brand Search Core', group: 'Search', impressions: 18200, clicks: 1310, conversions: 84, spendCents: 142000, roas: 5.2 },
          { name: 'CRM Automation Intent', group: 'Search', impressions: 30000, clicks: 1100, conversions: 54, spendCents: 200000, roas: 3.3 },
        ],
      };
    }
    return {
      platform: 'meta',
      impressions: 92400,
      clicks: 3180,
      conversions: 174,
      spendCents: 418000,
      cpcCents: 131,
      ctr: 3.44,
      cplCents: 2402,
      roas: 4.6,
      rows: [
        { name: 'Lookalike Lead Gen', group: 'Prospecting', impressions: 61400, clicks: 1940, conversions: 98, spendCents: 268000, roas: 3.9 },
        { name: 'Video Testimonial Retarget', group: 'Retargeting', impressions: 31000, clicks: 1240, conversions: 76, spendCents: 150000, roas: 5.8 },
      ],
    };
  }

  public getAttributionReport(locationId: string, model: 'first' | 'last' = 'last') {
    this.ensureSeeded(locationId);
    const events = this.state.attributionEvents.filter((e) => e.locationId === locationId);
    const modelEvents = events.filter((e) => e.attributionModel === model);
    const active = modelEvents.length > 0 ? modelEvents : events;
    return {
      model,
      columns: ATTRIBUTION_EVENT_COLUMNS,
      kpis: {
        revenueClosedCents: active.reduce((s, e) => s + e.revenueCents, 0),
        opportunitiesWon: active.filter((e) => e.revenueCents > 0).length,
        totalLeads: active.length,
      },
      events,
    };
  }

  public exportAttributionCsv(locationId: string): string {
    this.ensureSeeded(locationId);
    const header = ['Event type', 'Source', 'Contact', 'Campaign', 'UTM medium', 'UTM content', 'UTM source', 'UTM term', 'Referrer', 'URL link', 'Created at'];
    const lines = [header.map(sanitizeCsvCell).join(',')];
    for (const e of this.state.attributionEvents.filter((x) => x.locationId === locationId)) {
      lines.push(
        [e.eventType, e.source, e.contact, e.campaign, e.utmMedium, e.utmContent, e.utmSource, e.utmTerm, e.referrer, e.urlLink, e.createdAt]
          .map(sanitizeCsvCell)
          .join(',')
      );
    }
    return lines.join('\n');
  }

  public getCallReport(locationId: string) {
    this.ensureSeeded(locationId);
    const rows = this.state.callReports[locationId] || [];
    const answered = rows.filter((r) => r.status === 'answered').length;
    const missed = rows.filter((r) => r.status === 'missed').length;
    const avgDurationSec = rows.length > 0 ? Math.round(rows.reduce((s, r) => s + r.durationSec, 0) / rows.length) : 0;
    return {
      kpis: {
        incoming: rows.filter((r) => r.direction === 'incoming').length,
        outgoing: rows.filter((r) => r.direction === 'outgoing').length,
        answered,
        missed,
        firstTimeCallers: rows.filter((r) => r.firstTimeCaller).length,
        avgDurationSec,
      },
      rows,
    };
  }

  public getAppointmentReport(locationId: string) {
    this.ensureSeeded(locationId);
    const rows = this.state.appointmentReports[locationId] || [];
    const booked = rows.reduce((s, r) => s + r.booked, 0);
    const showed = rows.reduce((s, r) => s + r.showed, 0);
    return {
      kpis: {
        booked,
        confirmed: rows.reduce((s, r) => s + r.confirmed, 0),
        showed,
        noShow: rows.reduce((s, r) => s + r.noShow, 0),
        cancelled: rows.reduce((s, r) => s + r.cancelled, 0),
        showRate: booked > 0 ? Math.round((showed / booked) * 100) : 0,
      },
      rows,
    };
  }

  // ---- App Marketplace ----
  public listMarketplaceApps(filters: { search?: string; category?: string; appType?: string; pricing?: string } = {}): CrmMarketplaceApp[] {
    const q = (filters.search || '').trim().toLowerCase();
    return MARKETPLACE_CATALOG.filter((app) => {
      if (q && !`${app.name} ${app.description} ${app.category} ${app.niche}`.toLowerCase().includes(q)) return false;
      if (filters.category && filters.category !== 'all' && app.category !== filters.category) return false;
      if (filters.appType && filters.appType !== 'all' && app.appType !== filters.appType) return false;
      if (filters.pricing && filters.pricing !== 'all' && app.pricing !== filters.pricing) return false;
      return true;
    });
  }

  public listInstalledApps(locationId: string): CrmInstalledApp[] {
    this.ensureSeeded(locationId);
    return this.state.installedApps.filter((a) => a.locationId === locationId && a.status === 'active');
  }

  public installMarketplaceApp(locationId: string, appId: string, resellMarkupPercent = 0): { installed?: CrmInstalledApp; pkce?: { codeChallenge: string }; error?: string } {
    const app = MARKETPLACE_CATALOG.find((a) => a.id === appId);
    if (!app) return { error: 'app_not_found' };
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const stateKey = `${locationId}:${appId}`;
    this.state.encryptedAppStates[stateKey] = encryptSecretAtRest(
      JSON.stringify({ codeVerifier, appId, issuedAt: Date.now() }),
      env.ENCRYPTION_MASTER_KEY,
      'marketplace_pkce'
    );
    const existing = this.state.installedApps.find((x) => x.locationId === locationId && x.appId === appId);
    if (existing) {
      existing.status = 'active';
      existing.codeChallenge = codeChallenge;
      existing.resellMarkupPercent = Math.max(0, Math.min(200, resellMarkupPercent));
      existing.installedAt = new Date().toISOString();
      this.flushSync();
      return { installed: existing, pkce: { codeChallenge } };
    }
    const installed: CrmInstalledApp = {
      appId: app.id,
      locationId,
      appName: app.name,
      scopes: app.scopes,
      codeChallenge,
      installedAt: new Date().toISOString(),
      resellMarkupPercent: Math.max(0, Math.min(200, resellMarkupPercent)),
      status: 'active',
    };
    this.state.installedApps.unshift(installed);
    this.flushSync();
    return { installed, pkce: { codeChallenge } };
  }

  public revokeMarketplaceApp(locationId: string, appId: string): boolean {
    const item = this.state.installedApps.find((x) => x.locationId === locationId && x.appId === appId);
    if (!item) return false;
    item.status = 'revoked';
    delete this.state.encryptedAppStates[`${locationId}:${appId}`];
    this.flushSync();
    return true;
  }

  public listMarketplaceTickets(locationId: string): CrmMarketplaceTicket[] {
    this.ensureSeeded(locationId);
    return this.state.marketplaceTickets.filter((t) => t.locationId === locationId);
  }

  public createMarketplaceTicket(locationId: string, input: { appName: string; subject: string }): CrmMarketplaceTicket {
    this.ensureSeeded(locationId);
    const ticket: CrmMarketplaceTicket = {
      id: makeId('tkt'),
      locationId,
      appName: input.appName.trim(),
      subject: input.subject.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.state.marketplaceTickets.unshift(ticket);
    this.flushSync();
    return ticket;
  }

  public updateMarketplaceTicket(
    locationId: string,
    id: string,
    patch: Partial<Pick<CrmMarketplaceTicket, 'appName' | 'subject' | 'status'>>
  ): CrmMarketplaceTicket | null {
    const ticket = this.state.marketplaceTickets.find((t) => t.locationId === locationId && t.id === id);
    if (!ticket) return null;
    if (typeof patch.appName === 'string' && patch.appName.trim()) ticket.appName = patch.appName.trim();
    if (typeof patch.subject === 'string' && patch.subject.trim()) ticket.subject = patch.subject.trim();
    if (patch.status && ['open', 'resolved'].includes(patch.status)) {
      ticket.status = patch.status;
    }
    this.flushSync();
    return ticket;
  }

  public deleteMarketplaceTicket(locationId: string, id: string): boolean {
    const idx = this.state.marketplaceTickets.findIndex((t) => t.locationId === locationId && t.id === id);
    if (idx < 0) return false;
    this.state.marketplaceTickets.splice(idx, 1);
    this.flushSync();
    return true;
  }
}

export const crmS11Store = new CrmS11Store();
