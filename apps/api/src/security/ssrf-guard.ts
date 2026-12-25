import dns from 'node:dns/promises';
import net from 'node:net';
import { env } from '../config/env';

export interface SafeOutboundUrlOptions {
  /** Allow `http://` in addition to `https://` (default: false — HTTPS only). */
  allowHttp?: boolean;
  /** Allow `http://localhost` / `127.0.0.1` when `!env.IS_PRODUCTION` (default: false). */
  allowLocalhostInDev?: boolean;
  /** Perform DNS resolution check against private/reserved IPs (default: true in async check). */
  resolveDns?: boolean;
  /** Custom DNS lookup function (mainly for deterministic unit tests). */
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  /** Custom error message on failure. */
  errorMessage?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'instance-data',
  'instance-data.ec2.internal',
]);

function stripIpv6BracketsAndZone(host: string): string {
  const unbracketed = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = unbracketed.indexOf('%');
  return zoneIdx >= 0 ? unbracketed.slice(0, zoneIdx) : unbracketed;
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map((n) => Number(n));
    if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      return [parts[0], parts[1], parts[2], parts[3]];
    }
  }
  return null;
}

function isPrivateIpv4Octets([a, b]: [number, number, number, number]): boolean {
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC 1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT RFC 6598)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC 1918)
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 & 192.0.2.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC 1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved + 255.255.255.255
  return false;
}

/**
 * Expands any valid IPv6 literal (including `::` shorthand and dotted IPv4-mapped tails
 * like `::ffff:127.0.0.1`) into 8 unsigned 16-bit words.
 */
function parseIpv6Groups(rawIp: string): number[] | null {
  const clean = stripIpv6BracketsAndZone(rawIp);
  if (!net.isIPv6(clean)) return null;

  let normalized = clean;
  // Convert trailing dotted IPv4 (e.g. ::ffff:127.0.0.1) into two 16-bit hex groups
  const lastColon = normalized.lastIndexOf(':');
  const tail = lastColon >= 0 ? normalized.slice(lastColon + 1) : '';
  if (tail.includes('.')) {
    const octets = parseIpv4Octets(tail);
    if (!octets) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const sides = normalized.split('::');
  if (sides.length > 2) return null;
  const left = sides[0] ? sides[0].split(':').filter(Boolean) : [];
  const right = sides.length === 2 && sides[1] ? sides[1].split(':').filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (sides.length === 1 && missing !== 0) return null;
  if (sides.length === 2 && missing < 0) return null;

  const fullParts = [...left, ...Array(Math.max(0, missing)).fill('0'), ...right];
  if (fullParts.length !== 8) return null;

  const groups: number[] = [];
  for (const part of fullParts) {
    if (!/^[0-9a-f]{1,4}$/i.test(part)) return null;
    groups.push(parseInt(part, 16));
  }
  return groups;
}

/**
 * Returns `true` if `ip` is a loopback, link-local, private, CGNAT, ULA, metadata,
 * unspecified, multicast, or IPv4-mapped private IPv6 address.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = stripIpv6BracketsAndZone(ip);
  const v4 = parseIpv4Octets(clean);
  if (v4) {
    return isPrivateIpv4Octets(v4);
  }

  const g = parseIpv6Groups(clean);
  if (!g) return false;

  // :: (unspecified) and ::1 (loopback)
  const firstSevenZero =
    g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0 && g[6] === 0;
  if (firstSevenZero && (g[7] === 0 || g[7] === 1)) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6) -> inspect embedded IPv4
  const isIpv4Mapped =
    g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff;
  if (isIpv4Mapped) {
    const octets: [number, number, number, number] = [
      (g[6] >>> 8) & 0xff,
      g[6] & 0xff,
      (g[7] >>> 8) & 0xff,
      g[7] & 0xff,
    ];
    return isPrivateIpv4Octets(octets);
  }

  // ::a.b.c.d (deprecated IPv4-compatible IPv6)
  const isIpv4Compatible =
    g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0;
  if (isIpv4Compatible) {
    const octets: [number, number, number, number] = [
      (g[6] >>> 8) & 0xff,
      g[6] & 0xff,
      (g[7] >>> 8) & 0xff,
      g[7] & 0xff,
    ];
    return isPrivateIpv4Octets(octets);
  }

  // 64:ff9b::/96 (NAT64) -> inspect embedded IPv4
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    const octets: [number, number, number, number] = [
      (g[6] >>> 8) & 0xff,
      g[6] & 0xff,
      (g[7] >>> 8) & 0xff,
      g[7] & 0xff,
    ];
    return isPrivateIpv4Octets(octets);
  }

  // fc00::/7 (Unique Local Address: fc00..fdff)
  if ((g[0] & 0xfe00) === 0xfc00) return true;
  // fe80::/10 (Link-local: fe80..febf)
  if ((g[0] & 0xffc0) === 0xfe80) return true;
  // fec0::/10 (Deprecated site-local)
  if ((g[0] & 0xffc0) === 0xfec0) return true;
  // ff00::/8 (Multicast)
  if ((g[0] & 0xff00) === 0xff00) return true;
  // 100::/64 (Discard-only)
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true;

  return false;
}

function isLocalhostName(host: string): boolean {
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local')
  );
}

function isBlockedHostname(host: string): boolean {
  if (!host) return true;
  const normalized = host.replace(/\.+$/, '');
  if (BLOCKED_HOSTNAMES.has(normalized)) return true;
  if (
    normalized.endsWith('.local') ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.internal') ||
    normalized.endsWith('.home.arpa') ||
    normalized.endsWith('.localdomain')
  ) {
    return true;
  }
  return false;
}

/**
 * Synchronous outbound URL validator (syntax, protocol, IPv4/IPv6 private ranges,
 * IPv4-mapped IPv6, CGNAT, cloud metadata & internal hostnames).
 */
export function assertSafeOutboundUrlSync(
  rawUrl: string,
  options: Omit<SafeOutboundUrlOptions, 'resolveDns' | 'dnsLookup'> = {}
): string {
  const cleaned = String(rawUrl || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error(options.errorMessage || 'Invalid outbound URL');
  }

  const host = stripIpv6BracketsAndZone(parsed.hostname);
  const devLocalAllowed =
    Boolean(options.allowLocalhostInDev) && !env.IS_PRODUCTION && isLocalhostName(host);

  const protocolAllowed =
    parsed.protocol === 'https:' ||
    (parsed.protocol === 'http:' && (Boolean(options.allowHttp) || devLocalAllowed));

  if (!protocolAllowed) {
    throw new Error(
      options.errorMessage ||
        (options.allowHttp
          ? 'Outbound URL must use http:// or https://'
          : 'Outbound URL must use https://')
    );
  }

  if (parsed.username || parsed.password) {
    throw new Error(options.errorMessage || 'Credentials in outbound URL are not permitted');
  }

  if (devLocalAllowed) {
    return cleaned;
  }

  if (isBlockedHostname(host) || isPrivateOrReservedIp(host)) {
    throw new Error(
      options.errorMessage || 'Private, loopback, link-local, or internal hostnames are not permitted'
    );
  }

  return cleaned;
}

export function isSafeOutboundUrlSync(
  rawUrl: string,
  options: Omit<SafeOutboundUrlOptions, 'resolveDns' | 'dnsLookup'> = {}
): boolean {
  try {
    assertSafeOutboundUrlSync(rawUrl, options);
    return true;
  } catch {
    return false;
  }
}

/**
 * Full async SSRF guard: enforces all synchronous checks PLUS DNS resolution verification
 * so domains resolving to private/loopback/metadata/IPv6-mapped addresses (DNS rebinding)
 * are blocked before any `fetch()` is issued.
 */
export async function assertSafeOutboundUrl(
  rawUrl: string,
  options: SafeOutboundUrlOptions = {}
): Promise<string> {
  const cleaned = assertSafeOutboundUrlSync(rawUrl, options);
  const parsed = new URL(cleaned);
  const host = stripIpv6BracketsAndZone(parsed.hostname);

  const devLocalAllowed =
    Boolean(options.allowLocalhostInDev) && !env.IS_PRODUCTION && isLocalhostName(host);
  if (devLocalAllowed || options.resolveDns === false || net.isIP(host) !== 0) {
    return cleaned;
  }

  const lookupFn =
    options.dnsLookup ??
    ((hostname: string) => dns.lookup(hostname, { all: true, verbatim: true }));

  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookupFn(host);
  } catch {
    throw new Error(options.errorMessage || `Could not safely resolve outbound host: ${host}`);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(options.errorMessage || `Outbound host resolved to no addresses: ${host}`);
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(
        options.errorMessage ||
          'Outbound URL resolved to a private, loopback, link-local, or reserved IP address'
      );
    }
  }

  return cleaned;
}

/**
 * Validates logo / image URLs against `javascript:`, `data:`, `vbscript:` and non-HTTP schemes.
 * Allows empty/null (clearing the logo), safe root-relative paths (`/uploads/...`, not `//...`),
 * and `http://` or `https://` URLs.
 */
export function isSafeLogoUrl(value: unknown): boolean {
  if (value === null || value === '') return true;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 2048 || /[\r\n\0\s]/.test(trimmed)) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
