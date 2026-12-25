import crypto from 'node:crypto';
import { RequestHandler, Response, Router } from 'express';
import QRCode from 'qrcode';
import {
  AGENCY_NAV_MODULES,
  AGENCY_SETTINGS_NAV,
  Locale,
  SUB_ACCOUNT_NAV_MODULES,
  SUB_ACCOUNT_SETTINGS_NAV,
  UserRole,
  UserStatus,
  getCrmShellTranslations,
  normalizeCrmLocale,
} from '@kore-base/shared';
import { env } from '../config/env';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { ReplayGuard, sanitizeInput, signJwt } from '../security/crypto-shield';
import {
  createCredentialRateLimitMiddleware,
  registerReplayGuardForRedis,
} from '../security/rate-limit-layers';
import { asyncHandler } from '../utils/async-handler';
import { CrmAuthenticatedRequest, requireLocationAccess } from '../security/crm-rbac';

const impersonationReplayGuard = new ReplayGuard(60 * 60 * 1000);
registerReplayGuardForRedis(impersonationReplayGuard, 'kore:replay:impersonate');

function signScopedShellToken(
  scope: 'mobile_qr_login' | 'impersonation_restore',
  payload: Record<string, string>,
  secret: string,
  expiresInSeconds: number
): string {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, scope, exp }), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`shell:${scope}:${body}`, 'utf8')
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyScopedShellToken(
  scope: 'mobile_qr_login' | 'impersonation_restore',
  token: string,
  secret: string
): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`shell:${scope}:${body}`, 'utf8')
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (parsed.scope !== scope) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface NotificationItem {
  id: string;
  category: 'system' | 'alert';
  title: Record<Locale, string>;
  body: Record<Locale, string>;
  createdAt: string;
  actionPath?: string;
}

interface ChangelogEntry {
  id: string;
  tag: 'new' | 'improved';
  date: string;
  title: Record<Locale, string>;
  summary: Record<Locale, string>;
}

const BASE_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'ntf_shell_v2',
    category: 'system',
    title: {
      'pt-BR': 'Shell Global v2 Ativado',
      es: 'Shell Global v2 Activado',
      en: 'Global Shell v2 Activated',
    },
    body: {
      'pt-BR': 'Sidebar colapsavel, busca Ctrl+K, Acoes Rapidas e sub-navegacao dinamica prontos para uso.',
      es: 'Barra lateral contraible, busqueda Ctrl+K, Acciones Rapidas y subnavegacion dinamica listas.',
      en: 'Collapsible sidebar, Ctrl+K search, Quick Actions, and dynamic top sub-navigation are ready.',
    },
    createdAt: '2026-12-24T08:00:00Z',
    actionPath: '/dashboard',
  },
  {
    id: 'ntf_turbo_bridge',
    category: 'system',
    title: {
      'pt-BR': 'Integracao Turbo-Static Verificada',
      es: 'Integracion Turbo-Static Verificada',
      en: 'Turbo-Static Integration Verified',
    },
    body: {
      'pt-BR': 'Assinatura HMAC-SHA256 e ponte SSO de curta duracao configuradas para Funis, Sites e Formularios.',
      es: 'Firma HMAC-SHA256 y puente SSO de corta duracion configurados para Embudos, Sitios y Formularios.',
      en: 'HMAC-SHA256 signature verification and short-lived SSO bridge configured for Funnels, Sites, and Forms.',
    },
    createdAt: '2026-12-24T07:05:00Z',
    actionPath: '/funnels-websites/funnels',
  },
  {
    id: 'ntf_mfa_alert',
    category: 'alert',
    title: {
      'pt-BR': 'Recomendacao de Seguranca: Ative 2FA/TOTP',
      es: 'Recomendacion de Seguridad: Activa 2FA/TOTP',
      en: 'Security Recommendation: Enable 2FA/TOTP',
    },
    body: {
      'pt-BR': 'Proteja sua conta de agencia e sub-contas habilitando autenticacao em dois fatores no Perfil.',
      es: 'Protege tu cuenta de agencia y subcuentas activando la autenticacion en dos factores en Perfil.',
      en: 'Protect your agency and sub-accounts by enabling two-factor authentication in Profile.',
    },
    createdAt: '2026-12-24T06:30:00Z',
    actionPath: '/settings/profile',
  },
];

const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    id: 'chg_s02_shell',
    tag: 'new',
    date: '2026-12-24',
    title: {
      'pt-BR': 'Shell Global Estilo GoHighLevel v2',
      es: 'Shell Global Estilo GoHighLevel v2',
      en: 'GoHighLevel v2 Style Global Shell',
    },
    summary: {
      'pt-BR': 'Sidebar escura colapsavel, Location Switcher com Pin e Home, Command Palette Ctrl+K, Quick Actions e header com drawers completos.',
      es: 'Barra lateral oscura contraible, selector de cuentas con Pin e Inicio, Ctrl+K, Acciones Rapidas y encabezado con paneles completos.',
      en: 'Collapsible dark sidebar, Location Switcher with Pin and Home, Ctrl+K Command Palette, Quick Actions, and full header drawers.',
    },
  },
  {
    id: 'chg_s01_multitenant',
    tag: 'new',
    date: '2026-12-24',
    title: {
      'pt-BR': 'Fundacao Multi-Tenant, Wallet e Snapshots',
      es: 'Base Multi-Tenant, Billetera y Snapshots',
      en: 'Multi-Tenant Foundation, Wallet & Snapshots',
    },
    summary: {
      'pt-BR': 'Isolamento estrito entre agencias e sub-contas, RBAC granular de 18 modulos, carteira com credito inicial e verificacao SHA-256 em snapshots.',
      es: 'Aislamiento estricto entre agencias y subcuentas, RBAC granular de 18 modulos, billetera con credito inicial y checksum SHA-256.',
      en: 'Strict agency and sub-account isolation, granular 18-module RBAC, wallet with welcome credit, and SHA-256 snapshot checksums.',
    },
  },
  {
    id: 'chg_turbo_bridge',
    tag: 'improved',
    date: '2026-12-24',
    title: {
      'pt-BR': 'Ponte Segura com Turbo-Static',
      es: 'Puente Seguro con Turbo-Static',
      en: 'Secure Bridge with Turbo-Static',
    },
    summary: {
      'pt-BR': 'Webhooks com HMAC-SHA256, protecao anti-replay e autenticacao SSO JWT embarcada para editores de funis e sites.',
      es: 'Webhooks con HMAC-SHA256, proteccion anti-replay y autenticacion SSO JWT integrada para editores de embudos y sitios.',
      en: 'HMAC-SHA256 webhooks, replay protection, and embedded SSO JWT auth for funnel and site builders.',
    },
  },
];

// In-memory read-receipt tracking per userId (strictly bounded to prevent unbounded heap growth)
export const MAX_READ_NOTIFICATION_USERS = 10_000;
const readNotificationIdsByUser = new Map<string, Set<string>>();

export function setReadNotificationsForUser(
  userId: string,
  ids: Iterable<string>,
  maxUsers = MAX_READ_NOTIFICATION_USERS
): void {
  if (readNotificationIdsByUser.has(userId)) {
    readNotificationIdsByUser.delete(userId);
  } else if (readNotificationIdsByUser.size >= maxUsers) {
    const oldestUserId = readNotificationIdsByUser.keys().next().value;
    if (oldestUserId !== undefined) readNotificationIdsByUser.delete(oldestUserId);
  }
  readNotificationIdsByUser.set(userId, new Set<string>(ids));
}

export function getReadNotificationUsersCount(): number {
  return readNotificationIdsByUser.size;
}

export function clearReadNotificationsForTest(): void {
  readNotificationIdsByUser.clear();
}

function getReqLocale(req: CrmAuthenticatedRequest): Locale {
  const q = req.query?.locale;
  if (typeof q === 'string' && q.trim()) return normalizeCrmLocale(q);
  const accept = req.headers['accept-language'];
  if (typeof accept === 'string' && accept.trim()) {
    return normalizeCrmLocale(accept.split(',')[0]);
  }
  return 'pt-BR';
}

function getClientIp(req: CrmAuthenticatedRequest): string {
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function getActorAgencyRankForLocation(
  userId: string,
  agencyId: string
): 0 | 2 | 3 {
  const agency = crmStore.getAgencyById(agencyId);
  if (!agency) return 0;
  if (agency.ownerUserId === userId) return 3;
  const agencyMember = crmStore.getAgencyMember(agencyId, userId);
  if (agencyMember?.role === 'agency_owner') return 3;
  if (agencyMember?.role === 'agency_admin') return 2;
  return 0;
}

function getTargetRankInAgency(userId: string, agencyId: string): 1 | 2 | 3 {
  const agency = crmStore.getAgencyById(agencyId);
  if (agency && agency.ownerUserId === userId) return 3;
  const agencyMember = crmStore.getAgencyMember(agencyId, userId);
  if (agencyMember?.role === 'agency_owner') return 3;
  if (agencyMember?.role === 'agency_admin') return 2;
  return 1;
}

export function canUserImpersonate(userId: string, systemRole: UserRole, locationId?: string): boolean {
  if (systemRole === UserRole.ADMIN) return true;
  if (locationId) {
    const loc = crmStore.getLocationById(locationId);
    if (!loc || loc.status === 'deleted') return false;
    return getActorAgencyRankForLocation(userId, loc.agencyId) >= 2;
  }
  const agencies = crmStore.listAgenciesForUser(userId, false);
  return agencies.some((a) => getActorAgencyRankForLocation(userId, a.id) >= 2);
}

export function createCrmShellRouter(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use(requireAuth);

  // --------------------------------------------------------------------------
  // User Location Preferences (Pin & Default Home)
  // --------------------------------------------------------------------------
  router.get('/locations/preferences', (req: CrmAuthenticatedRequest, res: Response) => {
    const prefs = crmStore.getUserLocationPreferences(req.auth!.sub);
    res.json(prefs);
  });

  router.patch(
    '/locations/:locationId/default',
    requireLocationAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const preferences = crmStore.setDefaultLocation(req.crmLocation!.id, req.auth!.sub);
      if (!preferences) {
        res.status(404).json({ error: 'Location not found' });
        return;
      }
      const member = crmStore.getLocationMember(req.crmLocation!.id, req.auth!.sub);
      res.json({ defaultLocationId: preferences.defaultLocationId, preferences, member });
    }
  );

  // --------------------------------------------------------------------------
  // Command Palette Global Search (Ctrl+K)
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/search',
    requireLocationAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      const locale = getReqLocale(req);
      const t = getCrmShellTranslations(locale);
      const query = sanitizeInput(req.query?.q, 120).toLowerCase();
      const rawScope = String(req.query?.scope || 'all').toLowerCase();
      const scope =
        rawScope === 'apps' || rawScope === 'navigation' ? rawScope : 'all';
      const locationId = req.crmLocation!.id;
      const canSeeAgency = canUserImpersonate(req.auth!.sub, req.auth!.role, locationId);

      interface SearchResultItem {
        id: string;
        category: 'navigation' | 'apps';
        title: string;
        subtitle: string;
        path: string;
        badge?: string;
      }

      const items: SearchResultItem[] = [];

      // 18 Sub-Account modules + their Top Sub-Nav tabs
      for (const mod of SUB_ACCOUNT_NAV_MODULES) {
        const modLabel = t.subAccountModules[mod.key] || mod.key;
        const isApp = mod.key === 'ai_studio' || mod.key === 'ai_agents' || mod.key === 'app_marketplace' || mod.key === 'sites';
        items.push({
          id: `mod_${mod.key}`,
          category: isApp ? 'apps' : 'navigation',
          title: modLabel,
          subtitle: req.crmLocation!.friendlyName,
          path: `/v2/location/${locationId}${mod.path}`,
          ...(mod.badge ? { badge: t.badges[mod.badge] } : {}),
        });
        for (const tab of mod.tabs) {
          const tabLabel = t.subNav[tab.labelKey] || tab.fallbackLabel;
          if (tabLabel.toLowerCase() === modLabel.toLowerCase()) continue;
          items.push({
            id: `tab_${mod.key}_${tab.key}`,
            category: isApp ? 'apps' : 'navigation',
            title: `${modLabel} / ${tabLabel}`,
            subtitle: req.crmLocation!.friendlyName,
            path: `/v2/location/${locationId}${tab.path}`,
          });
        }
      }

      // 22 Sub-Account Settings entries
      for (const s of SUB_ACCOUNT_SETTINGS_NAV) {
        const label = t.subAccountSettings[s.key] || s.key;
        items.push({
          id: `set_${s.key}`,
          category: s.key === 'integrations' || s.key === 'private_integrations' ? 'apps' : 'navigation',
          title: label,
          subtitle: t.subAccountModules.settings,
          path: `/v2/location/${locationId}${s.path}`,
        });
      }

      // 20 Agency View modules + 21 Agency Settings (only for Agency Admins / System Admins)
      if (canSeeAgency) {
        for (const agMod of AGENCY_NAV_MODULES) {
          const label = t.agencyModules[agMod.key] || agMod.key;
          const isApp = agMod.key === 'ai_suite' || agMod.key === 'app_marketplace' || agMod.key === 'mobile_app' || agMod.key === 'desktop_app';
          items.push({
            id: `ag_mod_${agMod.key}`,
            category: isApp ? 'apps' : 'navigation',
            title: label,
            subtitle: t.agencyView,
            path: `/v2/agency${agMod.path}`,
          });
        }
        for (const agSet of AGENCY_SETTINGS_NAV) {
          const label = t.agencySettings[agSet.key] || agSet.key;
          items.push({
            id: `ag_set_${agSet.key}`,
            category: 'navigation',
            title: label,
            subtitle: `${t.agencyView} / ${t.subAccountModules.settings}`,
            path: `/v2/agency${agSet.path}`,
          });
        }
      }

      const filtered = items.filter((item) => {
        if (scope !== 'all' && item.category !== scope) return false;
        if (!query) return true;
        return (
          item.title.toLowerCase().includes(query) ||
          item.subtitle.toLowerCase().includes(query) ||
          item.path.toLowerCase().includes(query)
        );
      });

      res.json({
        query,
        scope,
        total: filtered.length,
        results: filtered.slice(0, 30),
      });
    }
  );

  // --------------------------------------------------------------------------
  // Notifications & Changelog
  // --------------------------------------------------------------------------
  router.get('/notifications', (req: CrmAuthenticatedRequest, res: Response) => {
    const locale = getReqLocale(req);
    const readSet = readNotificationIdsByUser.get(req.auth!.sub) ?? new Set<string>();
    const notifications = BASE_NOTIFICATIONS.map((n) => ({
      id: n.id,
      category: n.category,
      title: n.title[locale],
      body: n.body[locale],
      createdAt: n.createdAt,
      actionPath: n.actionPath,
      read: readSet.has(n.id),
    }));
    const unreadCount = notifications.filter((n) => !n.read).length;
    res.json({ notifications, unreadCount });
  });

  router.post('/notifications/read-all', (req: CrmAuthenticatedRequest, res: Response) => {
    setReadNotificationsForUser(
      req.auth!.sub,
      BASE_NOTIFICATIONS.map((n) => n.id)
    );
    res.json({ ok: true, unreadCount: 0 });
  });

  router.get('/changelog', (req: CrmAuthenticatedRequest, res: Response) => {
    const locale = getReqLocale(req);
    const entries = CHANGELOG_ENTRIES.map((e) => ({
      id: e.id,
      tag: e.tag,
      date: e.date,
      title: e.title[locale],
      summary: e.summary[locale],
    }));
    res.json({ entries });
  });

  // --------------------------------------------------------------------------
  // Signed Mobile Login QR Code (Short-lived purpose token — never raw secrets)
  // --------------------------------------------------------------------------
  router.get(
    '/profile/mobile-qr',
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
      try {
        const expiresInSeconds = 300;
        const qrToken = signScopedShellToken(
          'mobile_qr_login',
          { sub: req.auth!.sub, email: req.auth!.email },
          env.JWT_SECRET,
          expiresInSeconds
        );
        const origin = `${req.protocol}://${req.get('host') || 'localhost'}`;
        const qrPayload = `${origin}/login?mobileQr=${encodeURIComponent(qrToken)}`;
        const dataUrl = await QRCode.toDataURL(qrPayload, {
          width: 240,
          margin: 1,
          color: { dark: '#1e2430', light: '#ffffff' },
        });
        res.json({
          qrDataUrl: dataUrl,
          expiresInSeconds,
          expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
        });
      } catch {
        res.status(500).json({ error: 'Unable to generate mobile login QR code' });
      }
    })
  );

  // --------------------------------------------------------------------------
  // Impersonation ("Login As") with Strict Anti-Escalation RBAC & Audit Log
  // --------------------------------------------------------------------------
  router.get(
    '/locations/:locationId/impersonatable-users',
    requireLocationAccess(),
    (req: CrmAuthenticatedRequest, res: Response) => {
      if (req.apiKey) {
        res.status(403).json({ error: 'Interactive user session required for impersonation' });
        return;
      }
      if (req.auth!.act) {
        res.status(403).json({ error: 'Nested impersonation is not permitted' });
        return;
      }
      if (!canUserImpersonate(req.auth!.sub, req.auth!.role, req.crmLocation!.id)) {
        res.status(403).json({ error: 'Forbidden: Agency admin or system admin required' });
        return;
      }
      const isSystemAdmin = req.auth!.role === UserRole.ADMIN;
      const actorRank = isSystemAdmin
        ? 4
        : getActorAgencyRankForLocation(req.auth!.sub, req.crmLocation!.agencyId);
      const members = crmStore.listLocationMembers(req.crmLocation!.id);
      const memberIds = new Set(members.map((m) => m.userId));
      const users = dbRepo
        .listUsers()
        .filter((u) => u.id !== req.auth!.sub && u.status !== UserStatus.SUSPENDED)
        .filter((u) => {
          if (isSystemAdmin) return true;
          if (u.role === UserRole.ADMIN) return false;
          if (!memberIds.has(u.id)) return false;
          return getTargetRankInAgency(u.id, req.crmLocation!.agencyId) < actorRank;
        })
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          department: u.department,
        }));
      res.json({ users });
    }
  );

  router.post(
    '/auth/impersonate',
    createCredentialRateLimitMiddleware('impersonate'),
    (req: CrmAuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const locationId = sanitizeInput(req.body?.locationId, 80) || undefined;
    const targetUserId = sanitizeInput(req.body?.targetUserId, 80);

    const deny = (statusCode: number, error: string, reason: string) => {
      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'IMPERSONATION_DENIED',
        category: 'security',
        resource: '/api/v1/auth/impersonate',
        status: 'error',
        ipAddress: getClientIp(req),
        latencyMs: Math.max(1, Date.now() - start),
        metadata: { targetUserId, locationId: locationId ?? null, reason },
      });
      res.status(statusCode).json({ error });
    };

    if (req.apiKey) {
      deny(403, 'Interactive user session required for impersonation', 'api_key_blocked');
      return;
    }

    if (req.auth!.act) {
      deny(403, 'Nested impersonation is not permitted', 'nested_impersonation_blocked');
      return;
    }

    if (!targetUserId) {
      res.status(400).json({ error: 'targetUserId is required' });
      return;
    }

    if (targetUserId === req.auth!.sub) {
      res.status(400).json({ error: 'Cannot impersonate your own active account' });
      return;
    }

    const isSystemAdmin = req.auth!.role === UserRole.ADMIN;

    // Non-system admins MUST provide an explicit locationId where they are agency_owner/agency_admin
    let scopedLocation = locationId ? crmStore.getLocationById(locationId) : null;
    if (scopedLocation && scopedLocation.status === 'deleted') {
      scopedLocation = null;
    }

    if (!isSystemAdmin) {
      if (!locationId || !scopedLocation) {
        deny(
          403,
          'Forbidden: Explicit authorized locationId and agency admin role required',
          'missing_or_invalid_location'
        );
        return;
      }
      const actorRank = getActorAgencyRankForLocation(req.auth!.sub, scopedLocation.agencyId);
      if (actorRank < 2) {
        deny(
          403,
          'Forbidden: Agency admin or system admin required for this location',
          'insufficient_agency_role'
        );
        return;
      }

      const targetStored = dbRepo.findStoredUserById(targetUserId);
      if (!targetStored || targetStored.status === UserStatus.SUSPENDED) {
        res.status(404).json({ error: 'Target user not found or suspended' });
        return;
      }

      if (targetStored.role === UserRole.ADMIN) {
        deny(
          403,
          'Forbidden: Cannot impersonate a system administrator',
          'system_admin_target_blocked'
        );
        return;
      }

      const targetLocMember = crmStore.getLocationMember(scopedLocation.id, targetStored.id);
      const targetAgencyMember = crmStore.getAgencyMember(scopedLocation.agencyId, targetStored.id);
      const agency = crmStore.getAgencyById(scopedLocation.agencyId);
      const targetIsInAgency =
        Boolean(targetLocMember) ||
        Boolean(targetAgencyMember) ||
        Boolean(agency && agency.ownerUserId === targetStored.id);

      if (!targetIsInAgency) {
        deny(
          403,
          'Forbidden: Cross-tenant impersonation is not permitted',
          'cross_tenant_target_blocked'
        );
        return;
      }

      const targetRank = getTargetRankInAgency(targetStored.id, scopedLocation.agencyId);
      if (targetRank >= actorRank) {
        deny(
          403,
          'Forbidden: Cannot impersonate a user with equal or higher agency privileges',
          'privilege_escalation_blocked'
        );
        return;
      }
    }

    const targetStored = dbRepo.findStoredUserById(targetUserId);
    if (!targetStored || targetStored.status === UserStatus.SUSPENDED) {
      res.status(404).json({ error: 'Target user not found or suspended' });
      return;
    }

    if (!isSystemAdmin && targetStored.role === UserRole.ADMIN) {
      deny(403, 'Forbidden: Cannot impersonate a system administrator', 'system_admin_target_blocked');
      return;
    }

    const actorStored = dbRepo.findStoredUserById(req.auth!.sub);
    if (!actorStored) {
      res.status(401).json({ error: 'Actor user not found' });
      return;
    }

    const targetPublic = dbRepo.findUserById(targetUserId)!;
    const impersonationToken = signJwt(
      {
        sub: targetStored.id,
        email: targetStored.email,
        role: targetStored.role,
        tv: targetStored.tokenVersion ?? 0,
        act: {
          sub: actorStored.id,
          email: actorStored.email,
          role: actorStored.role,
        },
      },
      env.JWT_SECRET,
      1800
    );

    const jti = crypto.randomBytes(16).toString('hex');
    const restoreToken = signScopedShellToken(
      'impersonation_restore',
      {
        jti,
        actorId: actorStored.id,
        actorEmail: actorStored.email,
        targetUserId: targetStored.id,
      },
      env.JWT_SECRET,
      3600
    );

    dbRepo.appendAuditLog({
      actorId: actorStored.id,
      actorEmail: actorStored.email,
      actorRole: actorStored.role,
      action: 'USER_IMPERSONATED',
      category: 'security',
      resource: '/api/v1/auth/impersonate',
      status: 'warning',
      ipAddress: getClientIp(req),
      latencyMs: Math.max(1, Date.now() - start),
      metadata: {
        impersonatedUserId: targetStored.id,
        impersonatedEmail: targetStored.email,
        locationId: locationId ?? null,
      },
    });

    res.json({
      token: impersonationToken,
      user: targetPublic,
      restoreToken,
      impersonator: {
        id: actorStored.id,
        email: actorStored.email,
        name: actorStored.name,
      },
    });
  });

  router.post(
    '/auth/impersonate/exit',
    createCredentialRateLimitMiddleware('impersonate_exit'),
    asyncHandler<CrmAuthenticatedRequest>(async (req, res: Response) => {
    const start = Date.now();
    if (req.apiKey) {
      res.status(403).json({ error: 'Interactive user session required to exit impersonation' });
      return;
    }

    const restoreToken = typeof req.body?.restoreToken === 'string' ? req.body.restoreToken : '';
    if (!restoreToken) {
      res.status(400).json({ error: 'restoreToken is required' });
      return;
    }

    const verified = verifyScopedShellToken('impersonation_restore', restoreToken, env.JWT_SECRET);
    if (
      !verified ||
      typeof verified.actorId !== 'string' ||
      typeof verified.targetUserId !== 'string' ||
      typeof verified.jti !== 'string'
    ) {
      res.status(401).json({ error: 'Invalid or expired restore token' });
      return;
    }

    if (req.auth!.sub !== verified.targetUserId) {
      res.status(403).json({ error: 'Restore token does not match the current impersonated user' });
      return;
    }

    if (req.auth!.act && req.auth!.act.sub !== verified.actorId) {
      res.status(403).json({ error: 'Restore token actor does not match the active impersonator' });
      return;
    }

    if (!(await impersonationReplayGuard.checkAndRememberAsync(verified.jti))) {
      res.status(401).json({ error: 'Restore token has already been used' });
      return;
    }

    const actorStored = dbRepo.findStoredUserById(verified.actorId);
    const actorPublic = actorStored ? dbRepo.findUserById(verified.actorId) : null;
    if (!actorStored || !actorPublic || actorStored.status === UserStatus.SUSPENDED) {
      res.status(403).json({ error: 'Original account unavailable' });
      return;
    }

    const { sessionId } = dbRepo.createDeviceSession({
      userId: actorStored.id,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'],
    });

    const token = signJwt(
      {
        sub: actorStored.id,
        email: actorStored.email,
        role: actorStored.role,
        tv: actorStored.tokenVersion ?? 0,
        sid: sessionId,
      },
      env.JWT_SECRET,
      env.JWT_EXPIRES_IN_SECONDS
    );

    dbRepo.appendAuditLog({
      actorId: actorStored.id,
      actorEmail: actorStored.email,
      actorRole: actorStored.role,
      action: 'USER_IMPERSONATION_ENDED',
      category: 'security',
      resource: '/api/v1/auth/impersonate/exit',
      status: 'success',
      ipAddress: getClientIp(req),
      latencyMs: Math.max(1, Date.now() - start),
      metadata: { targetUserId: req.auth!.sub },
    });

    res.json({ token, user: actorPublic });
    })
  );

  return router;
}
