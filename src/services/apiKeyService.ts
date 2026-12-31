/**
 * ============================================================================
 * API KEY PRIORITY & DIAGNOSTIC SERVICE (Client-Side)
 * ============================================================================
 * Urutan prioritas pembacaan API Key Gemini:
 *   1. (a) API Key yang disimpan pengguna melalui menu "Manual Integrasi API" (localStorage)
 *   2. (b) Environment bawaan AI Studio: import.meta.env.VITE_GEMINI_API_KEY / server process.env.GEMINI_API_KEY
 *
 * Jika kedua sumber kosong, sistem memblokir analisis lebih awal dan menampilkan
 * notifikasi agar pengguna memasukkan API Key pada menu "Manual Integrasi API".
 */

export const MANUAL_GEMINI_API_KEY_STORAGE_KEY = 'adhi_lexia_gemini_api_key';
export const MISSING_API_KEY_CODE = 'MISSING_API_KEY';
export const OPEN_API_MANUAL_EVENT = 'adhi-open-api-manual';
export const API_KEY_CHANGED_EVENT = 'adhi-api-key-changed';

export type ApiKeySource = 'manual-local' | 'vite-env' | 'server-env' | 'none';

export interface ApiKeyStatus {
  hasKey: boolean;
  source: ApiKeySource;
  maskedPreview: string;
  hasManualKey: boolean;
  hasViteEnvKey: boolean;
  hasServerEnvKey: boolean;
}

let cachedServerHasKey: boolean | null = null;
let cachedServerHasKeyCheckedAt = 0;
let pendingServerCheck: Promise<boolean> | null = null;
const NEGATIVE_SERVER_CACHE_TTL_MS = 10_000;

export function getStoredManualApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(MANUAL_GEMINI_API_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function getViteEnvApiKey(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    return String(env?.VITE_GEMINI_API_KEY || '').trim();
  } catch {
    return '';
  }
}

/**
 * Mengembalikan API Key yang tersimpan di sisi klien berdasarkan urutan prioritas:
 * (a) localStorage ("Manual Integrasi API") -> (b) import.meta.env.VITE_GEMINI_API_KEY.
 */
export function getClientResolvedApiKey(): {
  apiKey: string;
  source: 'manual-local' | 'vite-env' | 'none';
} {
  const manualKey = getStoredManualApiKey();
  if (manualKey) {
    return { apiKey: manualKey, source: 'manual-local' };
  }
  const viteKey = getViteEnvApiKey();
  if (viteKey) {
    return { apiKey: viteKey, source: 'vite-env' };
  }
  return { apiKey: '', source: 'none' };
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

export function saveManualApiKey(rawKey: string): string {
  const cleanKey = rawKey.trim();
  if (typeof window !== 'undefined') {
    try {
      if (cleanKey) {
        window.localStorage.setItem(MANUAL_GEMINI_API_KEY_STORAGE_KEY, cleanKey);
      } else {
        window.localStorage.removeItem(MANUAL_GEMINI_API_KEY_STORAGE_KEY);
      }
      window.dispatchEvent(new CustomEvent(API_KEY_CHANGED_EVENT));
    } catch {
      // Abaikan kegagalan quota localStorage
    }
  }
  return cleanKey;
}

export function clearManualApiKey(): void {
  saveManualApiKey('');
}

export function openManualIntegrasiApiModal(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_API_MANUAL_EVENT));
  }
}

/**
 * Header HTTP tambahan untuk setiap pemanggilan API Gemini di backend.
 * Jika pengguna menyimpan API Key di localStorage atau VITE_GEMINI_API_KEY tersedia,
 * header X-Gemini-Api-Key dikirim agar diprioritaskan di server Express sebelum process.env.GEMINI_API_KEY.
 */
export function getGeminiRequestHeaders(
  extraHeaders: Record<string, string> = {}
): Record<string, string> {
  const { apiKey } = getClientResolvedApiKey();
  const headers: Record<string, string> = { ...extraHeaders };
  if (apiKey) {
    headers['X-Gemini-Api-Key'] = apiKey;
  }
  return headers;
}

/**
 * Mengecek ketersediaan GEMINI_API_KEY bawaan server Express melalui /api/health
 * tanpa pernah mengekspos nilai kunci ke frontend.
 */
export async function checkServerHasApiKey(forceRefresh = false): Promise<boolean> {
  const isCacheFresh =
    cachedServerHasKey === true ||
    (cachedServerHasKey === false &&
      Date.now() - cachedServerHasKeyCheckedAt < NEGATIVE_SERVER_CACHE_TTL_MS);

  if (!forceRefresh && isCacheFresh && cachedServerHasKey !== null) {
    return cachedServerHasKey;
  }
  if (!forceRefresh && pendingServerCheck) {
    return pendingServerCheck;
  }

  pendingServerCheck = (async () => {
    try {
      const resp = await fetch('/api/health', { cache: 'no-store' });
      if (!resp.ok) {
        cachedServerHasKey = false;
        cachedServerHasKeyCheckedAt = Date.now();
        return false;
      }
      const data = await resp.json().catch(() => null);
      const hasKey = Boolean(data?.hasServerApiKey);
      cachedServerHasKey = hasKey;
      cachedServerHasKeyCheckedAt = Date.now();
      return hasKey;
    } catch {
      return false;
    } finally {
      pendingServerCheck = null;
    }
  })();

  return pendingServerCheck;
}

export async function getApiKeyStatus(forceRefresh = false): Promise<ApiKeyStatus> {
  const manualKey = getStoredManualApiKey();
  const viteKey = getViteEnvApiKey();
  const hasServerEnvKey = await checkServerHasApiKey(forceRefresh);

  if (manualKey) {
    return {
      hasKey: true,
      source: 'manual-local',
      maskedPreview: maskApiKey(manualKey),
      hasManualKey: true,
      hasViteEnvKey: Boolean(viteKey),
      hasServerEnvKey,
    };
  }

  if (viteKey) {
    return {
      hasKey: true,
      source: 'vite-env',
      maskedPreview: maskApiKey(viteKey),
      hasManualKey: false,
      hasViteEnvKey: true,
      hasServerEnvKey,
    };
  }

  if (hasServerEnvKey) {
    return {
      hasKey: true,
      source: 'server-env',
      maskedPreview: 'AI Studio Env (GEMINI_API_KEY)',
      hasManualKey: false,
      hasViteEnvKey: false,
      hasServerEnvKey: true,
    };
  }

  return {
    hasKey: false,
    source: 'none',
    maskedPreview: '',
    hasManualKey: false,
    hasViteEnvKey: false,
    hasServerEnvKey: false,
  };
}

export const MISSING_API_KEY_USER_MESSAGE =
  'API Key Gemini belum ditemukan di "Manual Integrasi API" (localStorage) maupun environment server (GEMINI_API_KEY / VITE_GEMINI_API_KEY). Silakan buka menu "Manual Integrasi API" dan masukkan API Key Gemini Anda sebelum memulai analisis.';

/**
 * Validasi pra-analisis: memastikan minimal salah satu sumber API Key tersedia
 * sesuai urutan prioritas (a) localStorage -> (b) env AI Studio.
 */
export async function ensureApiKeyBeforeAnalysis(): Promise<
  { ok: true; source: ApiKeySource } | { ok: false; message: string; technicalDetail: string }
> {
  const status = await getApiKeyStatus();
  if (status.hasKey) {
    return { ok: true, source: status.source };
  }
  return {
    ok: false,
    message: MISSING_API_KEY_USER_MESSAGE,
    technicalDetail:
      '[Detail Teknis: Error 401 - API Key Gemini kosong di localStorage maupun environment server/VITE]',
  };
}

/**
 * Error kustom untuk menyimpan detail teknis asli dari server Gemini & kode error (mis. MISSING_API_KEY).
 */
export class ApiRequestError extends Error {
  status?: number;
  code?: string;
  technicalError?: string;

  constructor(
    message: string,
    options?: { status?: number; code?: string; technicalError?: string }
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options?.status;
    this.code = options?.code;
    this.technicalError = options?.technicalError;
  }
}

/**
 * Mengekstrak string `[Detail Teknis: Error ...]` dari pesan error atau objek Error.
 */
export function extractTechnicalDetailFromError(errOrMessage: unknown): string | null {
  if (!errOrMessage) return null;
  if (
    typeof errOrMessage === 'object' &&
    errOrMessage !== null &&
    'technicalError' in errOrMessage &&
    typeof (errOrMessage as { technicalError?: unknown }).technicalError === 'string'
  ) {
    const t = (errOrMessage as { technicalError: string }).technicalError.trim();
    if (t) return t;
  }

  const msg =
    errOrMessage instanceof Error
      ? errOrMessage.message
      : typeof errOrMessage === 'string'
      ? errOrMessage
      : '';

  if (!msg) return null;
  const match = msg.match(/\[Detail Teknis:[^\]]+\]/i);
  if (match) return match[0];

  return null;
}

export function isMissingApiKeyError(errOrMessage: unknown): boolean {
  if (!errOrMessage) return false;
  if (
    typeof errOrMessage === 'object' &&
    errOrMessage !== null &&
    'code' in errOrMessage &&
    (errOrMessage as { code?: unknown }).code === MISSING_API_KEY_CODE
  ) {
    return true;
  }
  const msg =
    errOrMessage instanceof Error
      ? errOrMessage.message
      : typeof errOrMessage === 'string'
      ? errOrMessage
      : '';
  return /MISSING_API_KEY|API Key Gemini belum ditemukan|Manual Integrasi API/i.test(msg);
}
