import { isOpsVersionCompatible, OPS_DEVICE_MIN_VERSION } from './opsVersion.js';

const HTTP_BASE = 'http://127.0.0.1:9102';
const HTTPS_BASE = 'https://127.0.0.1:9103';
const HEALTH_TIMEOUT_MS = 4000;
const REQUEST_TIMEOUT_MS = 10000;
/** Working Windows OPS installer (latest packaged build). */
const OPS_INSTALL_PATH = '/ops-installers/ops-device-service-1.2.0-setup.exe';
/** Installer hub page (Linux .deb + Windows .exe/.zip). */
export const OPS_INSTALL_PAGE = '/ops-device-service';
const TLS_TRUST_URL = `${HTTPS_BASE}/api/v1/health`;

/** Fetch installer as a blob so the PWA service worker cannot hijack navigation to /pos. */
export async function downloadOpsInstaller(url = OPS_INSTALL_PATH) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const filename = (url.split('/').pop() || 'ops-device-service-setup.exe').split('?')[0];
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
  }
}

let activeApiBase = `${HTTP_BASE}/api/v1`;

export class DeviceServiceError extends Error {
  constructor(message, { code, status } = {}) {
    super(message);
    this.name = 'DeviceServiceError';
    this.code = code;
    this.status = status;
  }
}

function isLocalhost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

function isMobileClient() {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Android|iPhone|iPod|iPad|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)
    || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

/** How the PWA reaches OPS on this machine / shop PC. */
export function resolveConnectionMode() {
  if (typeof window === 'undefined') {
    return { mode: 'direct', api: `${HTTP_BASE}/api/v1`, requiresLocal: true };
  }

  const { protocol, origin, hostname } = window.location;
  const mobile = isMobileClient();
  const localhost = isLocalhost(hostname);
  const https = protocol === 'https:';

  // Phones/tablets always print through the POS server → shop PC OPS (USB printer).
  if (mobile && !localhost) {
    return { mode: 'proxy', api: `${origin}/ops-local/api/v1`, requiresLocal: false };
  }
  // Localhost HTTPS page cannot call http://127.0.0.1 — use same-origin proxy.
  if (!mobile && localhost && https) {
    return { mode: 'local-proxy', api: `${origin}/ops-local/api/v1`, requiresLocal: true };
  }
  // Mobile on localhost (rare USB debug) can use direct HTTP.
  if (mobile && localhost) {
    return { mode: 'direct', api: `${HTTP_BASE}/api/v1`, requiresLocal: true };
  }
  return { mode: 'direct', api: `${HTTPS_BASE}/api/v1`, requiresLocal: true };
}

function connectionCandidates() {
  const primary = resolveConnectionMode();
  const candidates = [];

  if (primary.requiresLocal) {
    const pageIsHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
    // From a public HTTPS POS, only https://127.0.0.1:9103 works (no mixed content).
    if (pageIsHttps) {
      candidates.push(`${HTTPS_BASE}/api/v1`);
    } else {
      candidates.push(`${HTTP_BASE}/api/v1`, `${HTTPS_BASE}/api/v1`);
    }
  }

  if (!candidates.includes(primary.api)) {
    candidates.unshift(primary.api);
  }

  return { primary, candidates: [...new Set(candidates)] };
}

async function request(base, path, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${base}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-OPS-PWA-Version': OPS_DEVICE_MIN_VERSION,
        ...(options.headers || {}),
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = data.error || {};
      throw new DeviceServiceError(
        err.message || `OPS Device Service error (${response.status})`,
        { code: err.code, status: response.status },
      );
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new DeviceServiceError('OPS Device Service timed out', { code: 'SERVICE_TIMEOUT' });
    }
    if (err instanceof DeviceServiceError) throw err;
    throw new DeviceServiceError(
      String(err).includes('Failed to fetch')
        ? 'Could not reach OPS Device Service (check HTTPS on port 9103 and allow local network access in the browser)'
        : 'OPS Device Service not running',
      { code: 'SERVICE_NOT_RUNNING' },
    );
  } finally {
    clearTimeout(timer);
  }
}

function compatibilityFromHealth(payload) {
  if (!payload?.version) {
    return {
      compatible: false,
      code: 'SERVICE_VERSION_UNKNOWN',
      message: 'OPS Device Service version unknown',
    };
  }
  if (!isOpsVersionCompatible(payload.version)) {
    return {
      compatible: false,
      code: 'SERVICE_OUTDATED',
      message: `OPS Device Service v${payload.version} is outdated. Install v${OPS_DEVICE_MIN_VERSION} or newer.`,
    };
  }
  return { compatible: true, code: 'OK', message: '' };
}

async function probeLocalPorts() {
  const ports = { http9102: 'unknown', https9103: 'unknown' };
  // Prefer HTTP localhost probe. HTTPS self-signed cert floods DevTools with
  // ERR_CERT_AUTHORITY_INVALID on the hosted HTTPS POS — only check if HTTP fails.
  try {
    const res = await fetch(`${HTTP_BASE}/api/v1/health`, { signal: AbortSignal.timeout(2500) });
    ports.http9102 = res.ok ? 'ok' : 'error';
  } catch {
    ports.http9102 = 'unreachable';
  }
  if (ports.http9102 !== 'ok') {
    try {
      const res = await fetch(`${HTTPS_BASE}/api/v1/health`, { signal: AbortSignal.timeout(2500) });
      ports.https9103 = res.ok ? 'ok' : 'error';
    } catch {
      ports.https9103 = 'unreachable';
    }
  } else {
    ports.https9103 = 'skipped';
  }
  return ports;
}

function localOpsHint(ports, pageIsHttps) {
  if (pageIsHttps) {
    if (ports.https9103 === 'ok') return 'trust_cert';
    if (ports.http9102 === 'ok') return 'upgrade_https';
    return 'reinstall_start';
  }
  if (ports.http9102 === 'ok') return 'start_service';
  return 'install';
}

export function getActiveApiBase() {
  return activeApiBase;
}

export async function probeService() {
  const { primary, candidates } = connectionCandidates();
  let lastError = null;

  for (const base of candidates) {
    try {
      const health = await request(base, '/health', {}, HEALTH_TIMEOUT_MS);
      activeApiBase = base;
      const compat = compatibilityFromHealth(health);
      const connectionMode = base.includes('/ops-local/')
        ? primary.mode
        : base.startsWith('https:')
          ? 'direct-tls'
          : 'direct';
      return {
        available: true,
        ...health,
        ...compat,
        connectionMode,
        requiresLocalOps: primary.requiresLocal,
        isMobileClient: isMobileClient(),
        needsTlsTrust: false,
        localOpsHint: 'connected',
        localPorts: null,
      };
    } catch (err) {
      lastError = err;
    }
  }

  const pageIsHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  let localPorts = null;
  let hint = 'install';
  if (primary.requiresLocal && typeof window !== 'undefined') {
    localPorts = await probeLocalPorts();
    hint = localOpsHint(localPorts, pageIsHttps);
  }

  return {
    available: false,
    compatible: false,
    connectionMode: primary.mode,
    requiresLocalOps: primary.requiresLocal,
    isMobileClient: isMobileClient(),
    errorCode: lastError?.code || 'SERVICE_NOT_RUNNING',
    needsTlsTrust: hint === 'trust_cert',
    localOpsHint: hint,
    localPorts,
  };
}

export async function getStatus() {
  return request(activeApiBase, '/status');
}

export async function listPrinters(refresh = false) {
  const suffix = refresh ? '?refresh=true' : '';
  return request(activeApiBase, `/printers${suffix}`);
}

export async function setDefaultPrinter(printerId) {
  return request(activeApiBase, '/printers/default', {
    method: 'POST',
    body: JSON.stringify({ printer_id: printerId }),
  });
}

export async function addNetworkPrinter({ host, port = 9100, name = '' }) {
  return request(activeApiBase, '/printers/network', {
    method: 'POST',
    body: JSON.stringify({ host, port, name }),
  });
}

function bytesToBase64(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export async function printRaw({ data, printerId }) {
  return request(activeApiBase, '/print', {
    method: 'POST',
    body: JSON.stringify({ data: bytesToBase64(data), printer_id: printerId || undefined }),
  });
}

export async function testPrint({ printerId } = {}) {
  return request(activeApiBase, '/test-print', {
    method: 'POST',
    body: JSON.stringify({ printer_id: printerId || undefined }),
  });
}

export const OPS_INSTALLER_PATH = OPS_INSTALL_PATH;
export const OPS_TLS_TRUST_URL = TLS_TRUST_URL;
