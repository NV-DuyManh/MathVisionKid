/**
 * Origin- and path-scoped client for Android Credential Manager Google sign-in.
 * Raw Google ID tokens, JWTs and refresh tokens never enter WebView JS or URLs;
 * only a single-use, nonce-bound opaque handoff code crosses this boundary.
 */
export type AndroidGoogleBridge = {
  postMessage: (message: string) => void;
  addEventListener: (type: 'message', listener: (event: { data?: unknown }) => void) => void;
  removeEventListener: (type: 'message', listener: (event: { data?: unknown }) => void) => void;
};

export type AndroidGoogleHandoffResult =
  | { status: 'ready'; code: string; nonce: string }
  | { status: 'grade_required'; setupCode: string; nonce: string };

const LOGIN_PATHS = new Set(['/login', '/login/']);
const HEX_64 = /^[a-f0-9]{64}$/;

function getBridge(): AndroidGoogleBridge | undefined {
  if (typeof window === 'undefined' || !window.location) return undefined;
  if (!LOGIN_PATHS.has(window.location.pathname)) return undefined;
  const candidate = (window as Window & { MVKAndroidGoogleAuth?: Partial<AndroidGoogleBridge> }).MVKAndroidGoogleAuth;
  if (typeof candidate?.postMessage !== 'function'
      || typeof candidate?.addEventListener !== 'function'
      || typeof candidate?.removeEventListener !== 'function') {
    return undefined;
  }
  return candidate as AndroidGoogleBridge;
}

export function hasAndroidGoogleAuthBridge(): boolean {
  return getBridge() !== undefined;
}

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    throw Object.assign(new Error('Secure random unavailable'), { code: 'mvk/crypto-unavailable' });
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function requestAndroidGoogleHandoff(
  role: 'STUDENT' | 'TEACHER' | undefined,
  signal?: AbortSignal,
): Promise<AndroidGoogleHandoffResult> {
  const bridge = getBridge();
  if (!bridge) {
    return Promise.reject(Object.assign(new Error('Android Google bridge unavailable'), { code: 'mvk/bridge-unavailable' }));
  }
  const nonce = generateNonce();
  return new Promise<AndroidGoogleHandoffResult>((resolve, reject) => {
    let settled = false;
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      bridge.removeEventListener('message', onMessage);
      signal?.removeEventListener('abort', onAbort);
      action();
    };
    const onAbort = () => {
      try {
        bridge.postMessage(JSON.stringify({ type: 'MVK_GOOGLE_AUTH', version: 1, action: 'cancel', nonce }));
      } catch {
        // Native side clears superseded attempts independently.
      }
      finish(() => reject(Object.assign(new Error('Cancelled'), { code: 'auth/popup-closed-by-user' })));
    };
    const onMessage = (event: { data?: unknown }) => {
      if (typeof event?.data !== 'string') return;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }
      if (parsed?.type !== 'MVK_GOOGLE_AUTH_RESULT' || parsed.version !== 1 || parsed.nonce !== nonce) return;
      const status = parsed.status;
      if (status === 'ready' && typeof parsed.code === 'string' && HEX_64.test(parsed.code)) {
        finish(() => resolve({ status: 'ready', code: parsed.code as string, nonce }));
      } else if (status === 'grade_required' && typeof parsed.setupCode === 'string' && HEX_64.test(parsed.setupCode)) {
        finish(() => resolve({ status: 'grade_required', setupCode: parsed.setupCode as string, nonce }));
      } else if (status === 'cancelled') {
        finish(() => reject(Object.assign(new Error('Cancelled'), { code: 'mvk/cancelled' })));
      } else if (status === 'conflict') {
        finish(() => reject(Object.assign(new Error('Google account conflict'), { code: 'mvk/conflict' })));
      } else if (status === 'forbidden') {
        finish(() => reject(Object.assign(new Error('Account is disabled'), { code: 'mvk/forbidden' })));
      } else if (status === 'network') {
        finish(() => reject(Object.assign(new Error('Network error'), { code: 'mvk/network-error' })));
      } else {
        finish(() => reject(Object.assign(new Error('Android Google sign-in failed'), { code: 'mvk/google-failed' })));
      }
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }
    bridge.addEventListener('message', onMessage);
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      bridge.postMessage(JSON.stringify({
        type: 'MVK_GOOGLE_AUTH',
        version: 1,
        action: 'start',
        nonce,
        role: role ?? 'STUDENT',
      }));
    } catch {
      finish(() => reject(Object.assign(new Error('Android Google bridge error'), { code: 'mvk/bridge-error' })));
    }
  });
}
