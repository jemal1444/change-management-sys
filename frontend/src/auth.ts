let inMemorySessionToken: string | null = null;

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  department: string;
  mfaEnabled: boolean;
  mfaVerified?: boolean;
  active?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
};

export type MfaSetupPayload = {
  secret: string;
  otpauthUri: string;
};

export type AuthStatusResponse = {
  bootstrapRequired: boolean;
  envAdminConfigured?: boolean;
  hasRegisteredUsers?: boolean;
  authenticated: boolean;
  user: AuthUser | null;
  availableRoles: string[];
};

export const READ_ONLY_ROLES = new Set(['Internal Auditor', 'Executive']);
export const ADMIN_ROLES = new Set(['IS Security Director', 'System Administrator']);

export function setSessionToken(token: string | null) {
  inMemorySessionToken = token;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

export function clearSessionToken() {
  inMemorySessionToken = null;
}

export async function initializeAuth(): Promise<void> {
  return Promise.resolve();
}

export async function authHeaders(): Promise<Record<string, string>> {
  return inMemorySessionToken
    ? { Authorization: `Bearer ${inMemorySessionToken}` }
    : {};
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const raw = await res.text().catch(() => '');
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') return parsed.error;
  } catch {
    // ignore non-JSON text
  }
  return raw;
}

const AUTH_API = (import.meta.env.VITE_API_BASE || '') + '/api/v1/auth';

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  const r = await fetch(`${AUTH_API}/status`, { headers: await authHeaders() });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `Auth status check failed (${r.status})`));
  }
  return r.json();
}

export async function bootstrapAdmin(payload: {
  email: string;
  displayName: string;
  password: string;
  enableMfa?: boolean;
}): Promise<{ token: string; user: AuthUser; mfaSetup: MfaSetupPayload | null }> {
  const r = await fetch(`${AUTH_API}/bootstrap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `Bootstrap failed (${r.status})`));
  }
  const data = await r.json();
  setSessionToken(data.token);
  return data;
}

export async function loginWithPassword(
  email: string,
  password: string
): Promise<
  | { mfaRequired: true; mfaChallengeToken: string }
  | { mfaRequired: false; token: string; user: AuthUser }
> {
  const r = await fetch(`${AUTH_API}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `Sign-in failed (${r.status})`));
  }
  const data = await r.json();
  if (!data.mfaRequired && data.token) {
    setSessionToken(data.token);
  }
  return data;
}

export async function verifyMfaChallenge(
  mfaChallengeToken: string,
  code: string
): Promise<{ token: string; user: AuthUser }> {
  const r = await fetch(`${AUTH_API}/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mfaChallengeToken, code }),
  });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `MFA verification failed (${r.status})`));
  }
  const data = await r.json();
  setSessionToken(data.token);
  return data;
}

export async function logoutSession(): Promise<void> {
  try {
    if (inMemorySessionToken) {
      await fetch(`${AUTH_API}/logout`, {
        method: 'POST',
        headers: await authHeaders(),
      });
    }
  } finally {
    clearSessionToken();
  }
}

export async function enrollMfa(): Promise<MfaSetupPayload> {
  const r = await fetch(`${AUTH_API}/mfa/enroll`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `MFA enrollment failed (${r.status})`));
  }
  return r.json();
}

export async function activateMfa(
  code: string
): Promise<{ token?: string; mfaVerified?: boolean; user: AuthUser }> {
  const r = await fetch(`${AUTH_API}/mfa/activate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ code }),
  });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `MFA activation failed (${r.status})`));
  }
  const data = await r.json();
  if (data?.token) {
    setSessionToken(data.token);
  }
  return data;
}

export async function listRbacUsers(): Promise<{ users: AuthUser[]; roles: string[] }> {
  const r = await fetch(`${AUTH_API}/users`, { headers: await authHeaders() });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `Unable to load RBAC users (${r.status})`));
  }
  return r.json();
}

export async function createRbacUser(payload: {
  email: string;
  displayName: string;
  role: string;
  department: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  const r = await fetch(`${AUTH_API}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `Unable to provision user (${r.status})`));
  }
  return r.json();
}

export async function toggleRbacUser(id: string): Promise<{ user: AuthUser }> {
  const r = await fetch(`${AUTH_API}/users/${encodeURIComponent(id)}/toggle`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) {
    throw new Error(await parseErrorMessage(r, `Unable to update user status (${r.status})`));
  }
  return r.json();
}
