import { NextFunction, Request, Response } from 'express';
import {
  ApiKeyView,
  CrmAgency,
  CrmAgencyMember,
  CrmLocation,
  CrmLocationMember,
  CrmModuleKey,
  CrmPermissionAction,
  UserRole,
  getCrmTranslations,
} from '@kore-base/shared';
import { crmStore } from '../db/crm-store';
import { dbRepo } from '../db/repository';
import { JwtClaims } from './crypto-shield';

export interface CrmAuthenticatedRequest extends Request {
  auth?: JwtClaims;
  apiKey?: ApiKeyView;
  rawBody?: Buffer;
  requestId?: string;
  crmAgency?: CrmAgency;
  crmAgencyMember?: CrmAgencyMember | null;
  crmLocation?: CrmLocation;
  crmLocationMember?: CrmLocationMember | null;
}

export function canAccessAgency(params: {
  actorSystemRole: UserRole;
  actorUserId: string;
  agency: CrmAgency;
  agencyMember: CrmAgencyMember | null;
  requireAdmin?: boolean;
}): boolean {
  if (params.actorSystemRole === UserRole.ADMIN) return true;
  if (params.agency.ownerUserId === params.actorUserId) return true;
  if (!params.agencyMember) return false;
  if (params.requireAdmin) {
    return (
      params.agencyMember.role === 'agency_owner' ||
      params.agencyMember.role === 'agency_admin'
    );
  }
  return true;
}

export function canAccessLocationModule(params: {
  actorSystemRole: UserRole;
  agencyMember: CrmAgencyMember | null;
  locationMember: CrmLocationMember | null;
  module?: CrmModuleKey;
  action?: CrmPermissionAction;
}): boolean {
  if (params.actorSystemRole === UserRole.ADMIN) return true;
  if (
    params.agencyMember &&
    (params.agencyMember.role === 'agency_owner' || params.agencyMember.role === 'agency_admin')
  ) {
    return true;
  }
  if (!params.locationMember) return false;
  if (!params.module) return true;

  if (params.locationMember.role === 'ACCOUNT_ADMIN') {
    return true;
  }

  const action = params.action ?? 'read';
  const modulePerm = params.locationMember.permissions?.[params.module];
  if (!modulePerm) return false;
  return Boolean(modulePerm[action]);
}

function requestLocale(req: Request): string {
  const header = req.headers['accept-language'];
  const q = req.query?.locale;
  if (typeof q === 'string' && q.trim()) return q;
  if (typeof header === 'string' && header.trim()) return header.split(',')[0];
  return 'pt-BR';
}

function extractLocationId(req: Request): string {
  const fromParam = req.params?.locationId;
  if (typeof fromParam === 'string' && fromParam.trim()) return fromParam.trim();
  const fromHeader = req.headers['x-location-id'];
  if (typeof fromHeader === 'string' && fromHeader.trim()) return fromHeader.trim();
  return '';
}

function extractAgencyId(req: Request): string {
  const fromParam = req.params?.agencyId;
  if (typeof fromParam === 'string' && fromParam.trim()) return fromParam.trim();
  const fromHeader = req.headers['x-agency-id'];
  if (typeof fromHeader === 'string' && fromHeader.trim()) return fromHeader.trim();
  return '';
}

function logAccessDenied(req: CrmAuthenticatedRequest, action: string, resource: string, reason: string): void {
  dbRepo.appendAuditLog({
    actorId: req.auth?.sub ?? null,
    actorEmail: req.auth?.email ?? 'anonymous',
    actorRole: req.auth?.role ?? 'unauthenticated',
    action,
    category: 'security',
    resource,
    status: 'warning',
    ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1',
    latencyMs: 1,
    metadata: { reason },
  });
}

export function requireAgencyAccess(options: { requireAdmin?: boolean } = {}) {
  return (req: CrmAuthenticatedRequest, res: Response, next: NextFunction): void => {
    const t = getCrmTranslations(requestLocale(req));
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const agencyId = extractAgencyId(req);
    if (!agencyId) {
      res.status(400).json({ error: t.errors.agencyNotFound });
      return;
    }

    const agency = crmStore.getAgencyById(agencyId);
    if (!agency) {
      res.status(404).json({ error: t.errors.agencyNotFound });
      return;
    }

    const member = crmStore.getAgencyMember(agency.id, req.auth.sub);
    const allowed = canAccessAgency({
      actorSystemRole: req.auth.role,
      actorUserId: req.auth.sub,
      agency,
      agencyMember: member,
      requireAdmin: options.requireAdmin,
    });

    if (!allowed) {
      logAccessDenied(req, 'AGENCY_ACCESS_DENIED', req.originalUrl, `agencyId=${agency.id}`);
      res.status(403).json({ error: t.errors.crossTenantBlocked });
      return;
    }

    req.crmAgency = agency;
    req.crmAgencyMember = member;
    next();
  };
}

export function requireLocationAccess(
  module?: CrmModuleKey,
  action: CrmPermissionAction = 'read'
) {
  return (req: CrmAuthenticatedRequest, res: Response, next: NextFunction): void => {
    const t = getCrmTranslations(requestLocale(req));
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const locationId = extractLocationId(req);
    if (!locationId) {
      res.status(400).json({ error: t.errors.locationRequired });
      return;
    }

    const location = crmStore.getLocationById(locationId);
    if (!location || location.status === 'deleted') {
      res.status(404).json({ error: t.errors.locationNotFound });
      return;
    }

    const agency = crmStore.getAgencyById(location.agencyId);
    if (!agency) {
      res.status(404).json({ error: t.errors.agencyNotFound });
      return;
    }

    const agencyMember = crmStore.getAgencyMember(agency.id, req.auth.sub);
    const locationMember = crmStore.getLocationMember(location.id, req.auth.sub);

    const allowed = canAccessLocationModule({
      actorSystemRole: req.auth.role,
      agencyMember,
      locationMember,
      module,
      action,
    });

    if (!allowed) {
      logAccessDenied(
        req,
        'LOCATION_ACCESS_DENIED',
        req.originalUrl,
        `locationId=${location.id};module=${module ?? 'any'};action=${action}`
      );
      res.status(403).json({
        error: locationMember ? t.errors.accessDenied : t.errors.crossTenantBlocked,
      });
      return;
    }

    req.crmAgency = agency;
    req.crmAgencyMember = agencyMember;
    req.crmLocation = location;
    req.crmLocationMember = locationMember;
    next();
  };
}
