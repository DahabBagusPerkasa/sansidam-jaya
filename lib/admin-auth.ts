import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  ADMIN_CHALLENGE_SECONDS,
  ADMIN_DEVICE_SECONDS,
  ADMIN_SESSION_SECONDS,
} from "./admin-auth-constants";

export const ADMIN_CHALLENGE_COOKIE = "sansidam_admin_challenge";
export const ADMIN_SESSION_COOKIE = "sansidam_admin_session";
export const ADMIN_DEVICE_COOKIE = "sansidam_admin_device";

export type AdminRole = "admin" | "super-admin";

export type AdminRecord = {
  nama: string;
  role: AdminRole;
  email: string;
};

export type AdminCredentialRecord = AdminRecord & {
  password: string | null;
};

export type AdminSessionRow = {
  id: string;
  user_email: string;
  user_nama: string;
  user_role: AdminRole;
  is_active: boolean;
  login_at: string;
  last_seen_at: string;
  expires_at: string;
  logout_at: string | null;
  user_agent: string | null;
  ip_address: string | null;
  device_id_hash?: string | null;
};

export type SignedInSession = {
  admin: AdminRecord;
  session: {
    id: string;
    loginAt: string;
    lastSeenAt: string;
    expiresAt: string;
  };
};

type Challenge = {
  email: string;
  role: AdminRole;
  expiresAt: number;
  nonce: string;
};

type SessionCookiePayload = {
  sid: string;
  token: string;
  exp: number;
};

type DeviceCookiePayload = {
  deviceId: string;
  exp: number;
};

export class AdminDeviceLimitError extends Error {
  constructor() {
    super(
      "Akun ini sudah aktif di maksimal dua browser/perangkat. Logout dari salah satu browser atau minta Super-admin menutup sesi lama."
    );
    this.name = "AdminDeviceLimitError";
  }
}

type SupabaseConfig = {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
};

function getSupabaseConfig(): SupabaseConfig {
  const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } =
    process.env;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase server environment variables are not configured.");
  }

  const projectUrl = new URL(SUPABASE_URL);
  projectUrl.pathname = projectUrl.pathname
    .replace(/\/rest\/v1(?:\/user)?\/?$/i, "")
    .replace(/\/+$/, "");
  projectUrl.search = "";
  projectUrl.hash = "";

  return {
    url: projectUrl.toString().replace(/\/$/, ""),
    anonKey: SUPABASE_ANON_KEY,
    serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY,
  };
}

function getChallengeSecret(): string {
  const secret = process.env.ADMIN_CHALLENGE_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_CHALLENGE_SECRET must contain at least 32 characters.");
  }
  return secret;
}

async function fetchUserRows(
  select: string,
  filters: Record<string, string>
): Promise<unknown[]> {
  const config = getSupabaseConfig();
  const query = new URLSearchParams({
    select,
    limit: "2",
    ...filters,
  });
  const response = await fetch(`${config.url}/rest/v1/user?${query}`, {
    headers: {
      apikey: config.serviceRoleKey,
      Authorization: `Bearer ${config.serviceRoleKey}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Supabase user lookup failed with status ${response.status}.`);
  }

  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Supabase returned an invalid user lookup response.");
  }

  return rows;
}

function isAdminRecord(row: unknown): row is AdminRecord {
  return (
    typeof row === "object" &&
    row !== null &&
    "nama" in row &&
    typeof row.nama === "string" &&
    "role" in row &&
    (row.role === "admin" || row.role === "super-admin") &&
    "email" in row &&
    typeof row.email === "string"
  );
}

async function findAdminRecords(
  filters: Record<string, string>
): Promise<AdminRecord[]> {
  const rows = await fetchUserRows("nama,role,email", filters);
  return rows.filter(isAdminRecord);
}

export async function lookupAdminCredentialsByName(
  nama: string
): Promise<AdminCredentialRecord[]> {
  const rows = await fetchUserRows("nama,role,email,password", {
    nama: `eq.${nama}`,
  });

  return rows.filter(
    (row): row is AdminCredentialRecord =>
      isAdminRecord(row) &&
      (!("password" in row) ||
        row.password === null ||
        typeof row.password === "string")
  );
}

export function verifyAdminPassword(
  inputPassword: string,
  storedPassword: string
): boolean {
  if (!inputPassword || !storedPassword) return false;
  const inputDigest = createHash("sha256").update(inputPassword, "utf8").digest();
  const storedDigest = createHash("sha256")
    .update(storedPassword, "utf8")
    .digest();
  return timingSafeEqual(inputDigest, storedDigest);
}

export function lookupAdminByEmail(email: string): Promise<AdminRecord[]> {
  return findAdminRecords({ email: `eq.${email}` });
}

function signPayload(payloadObject: unknown): string {
  const payload = Buffer.from(JSON.stringify(payloadObject)).toString("base64url");
  const signature = createHmac("sha256", getChallengeSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

function verifySignedPayload(token: string): unknown | null {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;

  const expected = createHmac("sha256", getChallengeSecret())
    .update(payload)
    .digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export async function supabaseServiceFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const config = getSupabaseConfig();
  const headers = new Headers(init.headers);
  headers.set("apikey", config.serviceRoleKey);
  headers.set("Authorization", `Bearer ${config.serviceRoleKey}`);

  return fetch(`${config.url}/rest/v1/${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
}

export async function supabaseStorageFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const config = getSupabaseConfig();
  const headers = new Headers(init.headers);
  headers.set("apikey", config.serviceRoleKey);
  headers.set("Authorization", `Bearer ${config.serviceRoleKey}`);

  return fetch(
    `${config.url}/storage/v1/${path.replace(/^\/+/, "")}`,
    {
      ...init,
      headers,
      cache: "no-store",
    }
  );
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function isAdminSessionRow(row: unknown): row is AdminSessionRow {
  return (
    typeof row === "object" &&
    row !== null &&
    "id" in row &&
    typeof row.id === "string" &&
    "user_email" in row &&
    typeof row.user_email === "string" &&
    "user_nama" in row &&
    typeof row.user_nama === "string" &&
    "user_role" in row &&
    (row.user_role === "admin" || row.user_role === "super-admin") &&
    "is_active" in row &&
    typeof row.is_active === "boolean" &&
    "login_at" in row &&
    typeof row.login_at === "string" &&
    "last_seen_at" in row &&
    typeof row.last_seen_at === "string" &&
    "expires_at" in row &&
    typeof row.expires_at === "string" &&
    "logout_at" in row &&
    (row.logout_at === null || typeof row.logout_at === "string") &&
    (!("device_id_hash" in row) ||
      row.device_id_hash === null ||
      typeof row.device_id_hash === "string")
  );
}

export function createChallengeToken(
  email: string,
  role: AdminRole
): { token: string; expiresAt: number } {
  const challenge: Challenge = {
    email,
    role,
    expiresAt: Date.now() + ADMIN_CHALLENGE_SECONDS * 1000,
    nonce: randomBytes(16).toString("base64url"),
  };

  return {
    token: signPayload(challenge),
    expiresAt: challenge.expiresAt,
  };
}

export function readChallengeToken(token: string): Challenge | null {
  const challenge = verifySignedPayload(token);
  if (
    typeof challenge !== "object" ||
    challenge === null ||
    !("email" in challenge) ||
    typeof challenge.email !== "string" ||
    !("role" in challenge) ||
    (challenge.role !== "admin" && challenge.role !== "super-admin") ||
    !("expiresAt" in challenge) ||
    typeof challenge.expiresAt !== "number" ||
    challenge.expiresAt <= Date.now() ||
    !("nonce" in challenge) ||
    typeof challenge.nonce !== "string"
  ) {
    return null;
  }

  return challenge as Challenge;
}

function readSessionCookiePayload(
  token: string
): SessionCookiePayload | null {
  const payload = verifySignedPayload(token);
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("sid" in payload) ||
    typeof payload.sid !== "string" ||
    !("token" in payload) ||
    typeof payload.token !== "string" ||
    !("exp" in payload) ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }
  return payload as SessionCookiePayload;
}

function readDeviceCookiePayload(token: string): DeviceCookiePayload | null {
  const payload = verifySignedPayload(token);
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("deviceId" in payload) ||
    typeof payload.deviceId !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(payload.deviceId) ||
    !("exp" in payload) ||
    typeof payload.exp !== "number" ||
    payload.exp <= Date.now()
  ) {
    return null;
  }
  return payload as DeviceCookiePayload;
}

export function getAdminDeviceIdHash(
  cookieValue: string | undefined
): string | null {
  if (!cookieValue) return null;
  const payload = readDeviceCookiePayload(cookieValue);
  return payload ? sha256Hex(payload.deviceId) : null;
}

export function resolveAdminDeviceIdentity(cookieValue?: string): {
  cookieValue: string;
  deviceIdHash: string;
} {
  const existing = cookieValue ? readDeviceCookiePayload(cookieValue) : null;
  const deviceId = existing?.deviceId ?? randomBytes(32).toString("base64url");
  return {
    cookieValue: signPayload({
      deviceId,
      exp: Date.now() + ADMIN_DEVICE_SECONDS * 1000,
    } satisfies DeviceCookiePayload),
    deviceIdHash: sha256Hex(deviceId),
  };
}

export async function createAdminSession(params: {
  email: string;
  nama: string;
  role: AdminRole;
  deviceIdHash: string;
  userAgent?: string | null;
  ipAddress?: string | null;
}): Promise<{ cookieValue: string; sessionId: string; expiresAtMs: number }> {
  const sessionId = randomUUID();
  const rawToken = randomBytes(32).toString("base64url");
  const nowMs = Date.now();
  const expiresAtMs = nowMs + ADMIN_SESSION_SECONDS * 1000;
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  const response = await supabaseServiceFetch(
    "rpc/create_admin_session_for_device",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_id: sessionId,
        p_token_hash: sha256Hex(rawToken),
        p_device_id_hash: params.deviceIdHash,
        p_user_email: params.email,
        p_user_nama: params.nama,
        p_user_role: params.role,
        p_expires_at: expiresAtIso,
        p_user_agent: params.userAgent ? params.userAgent.slice(0, 300) : null,
        p_ip_address: params.ipAddress ? params.ipAddress.slice(0, 120) : null,
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    if (
      response.status === 404 ||
      errorText.includes("PGRST202") ||
      errorText.includes("PGRST205")
    ) {
      throw new Error(
        "Konfigurasi pembatas perangkat public.admin_sessions belum tersedia di Supabase. Jalankan SQL migrasi terlebih dahulu."
      );
    }
    throw new Error(
      `Supabase device-bound session creation failed with status ${response.status}.`
    );
  }

  const admitted: unknown = await response.json();
  if (admitted !== true) throw new AdminDeviceLimitError();

  return {
    cookieValue: signPayload({
      sid: sessionId,
      token: rawToken,
      exp: expiresAtMs,
    } satisfies SessionCookiePayload),
    sessionId,
    expiresAtMs,
  };
}

export async function deactivateSessionById(
  sessionId: string,
  options?: { markLoggedOut?: boolean }
): Promise<boolean> {
  const payload: Record<string, unknown> = { is_active: false };
  if (options?.markLoggedOut !== false) {
    payload.logout_at = new Date().toISOString();
  }

  const query = new URLSearchParams({
    id: `eq.${sessionId}`,
    is_active: "eq.true",
  });
  const response = await supabaseServiceFetch(`admin_sessions?${query}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(payload),
  });
  return response.ok;
}

export async function deactivateSessionsByEmail(email: string): Promise<void> {
  const query = new URLSearchParams({
    user_email: `eq.${email}`,
    is_active: "eq.true",
  });
  await supabaseServiceFetch(`admin_sessions?${query}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      is_active: false,
      logout_at: new Date().toISOString(),
    }),
  });
}

export async function expireStaleAdminSessions(): Promise<void> {
  const nowIso = new Date().toISOString();
  const query = new URLSearchParams({
    is_active: "eq.true",
    expires_at: `lte.${nowIso}`,
  });
  await supabaseServiceFetch(`admin_sessions?${query}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      is_active: false,
    }),
  });
}

export async function endAdminSessionByCookie(
  cookieValue: string
): Promise<void> {
  const parsed = readSessionCookiePayload(cookieValue);
  if (!parsed) return;

  const query = new URLSearchParams({
    id: `eq.${parsed.sid}`,
    token_hash: `eq.${sha256Hex(parsed.token)}`,
    is_active: "eq.true",
  });
  const response = await supabaseServiceFetch(`admin_sessions?${query}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      is_active: false,
      logout_at: new Date().toISOString(),
    }),
  });
  if (!response.ok) {
    throw new Error(`Could not close admin session (HTTP ${response.status}).`);
  }
}

export async function getSignedInSession(): Promise<SignedInSession | null> {
  await connection();
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!cookieValue) return null;
  const deviceIdHash = getAdminDeviceIdHash(
    cookieStore.get(ADMIN_DEVICE_COOKIE)?.value
  );
  if (!deviceIdHash) return null;

  const parsed = readSessionCookiePayload(cookieValue);
  if (!parsed) return null;

  if (parsed.exp <= Date.now()) {
    await deactivateSessionById(parsed.sid, { markLoggedOut: false }).catch(
      () => {}
    );
    return null;
  }

  const query = new URLSearchParams({
    select:
      "id,user_email,user_nama,user_role,is_active,login_at,last_seen_at,expires_at,logout_at,user_agent,ip_address,device_id_hash",
    id: `eq.${parsed.sid}`,
    token_hash: `eq.${sha256Hex(parsed.token)}`,
    limit: "1",
  });
  const response = await supabaseServiceFetch(`admin_sessions?${query}`);
  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error(
      `Supabase session lookup failed with status ${response.status}.`
    );
  }

  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.length !== 1 || !isAdminSessionRow(rows[0])) {
    return null;
  }

  const sessionRow = rows[0];
  if (!sessionRow.is_active || sessionRow.logout_at !== null) {
    return null;
  }
  if (sessionRow.device_id_hash !== deviceIdHash) return null;

  const expiresAtMs = new Date(sessionRow.expires_at).getTime();
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    await deactivateSessionById(sessionRow.id, { markLoggedOut: false }).catch(
      () => {}
    );
    return null;
  }

  const records = await lookupAdminByEmail(sessionRow.user_email);
  if (records.length !== 1) {
    await deactivateSessionById(sessionRow.id).catch(() => {});
    return null;
  }

  const admin = records[0];
  const nowIso = new Date().toISOString();
  const lastSeenMs = new Date(sessionRow.last_seen_at).getTime();
  const needsSync =
    !Number.isFinite(lastSeenMs) ||
    Date.now() - lastSeenMs > 60_000 ||
    sessionRow.user_nama !== admin.nama ||
    sessionRow.user_role !== admin.role;

  if (needsSync) {
    const syncQuery = new URLSearchParams({ id: `eq.${sessionRow.id}` });
    await supabaseServiceFetch(`admin_sessions?${syncQuery}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        last_seen_at: nowIso,
        user_nama: admin.nama,
        user_role: admin.role,
      }),
    }).catch(() => {});
  }

  return {
    admin,
    session: {
      id: sessionRow.id,
      loginAt: sessionRow.login_at,
      lastSeenAt: needsSync ? nowIso : sessionRow.last_seen_at,
      expiresAt: sessionRow.expires_at,
    },
  };
}

export async function getSignedInAdmin(): Promise<AdminRecord | null> {
  const signedIn = await getSignedInSession();
  return signedIn ? signedIn.admin : null;
}

export async function listAdminSessions(): Promise<AdminSessionRow[]> {
  await expireStaleAdminSessions();
  const query = new URLSearchParams({
    select:
      "id,user_email,user_nama,user_role,is_active,login_at,last_seen_at,expires_at,logout_at,user_agent,ip_address",
    order: "login_at.desc",
    limit: "100",
  });
  const response = await supabaseServiceFetch(`admin_sessions?${query}`);
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    if (response.status === 404 || errorText.includes("PGRST205")) {
      throw new Error(
        "Tabel public.admin_sessions belum tersedia di Supabase. Jalankan SQL migrasi terlebih dahulu."
      );
    }
    throw new Error(
      `Supabase sessions list failed with status ${response.status}.`
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) return [];
  return rows.filter(isAdminSessionRow);
}

export async function listAllAdmins(): Promise<AdminRecord[]> {
  const query = new URLSearchParams({
    select: "nama,role,email",
    order: "nama.asc",
    limit: "200",
  });
  const response = await supabaseServiceFetch(`user?${query}`);
  if (!response.ok) {
    throw new Error(`Supabase user list failed with status ${response.status}.`);
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) return [];
  return rows.filter(isAdminRecord);
}

export async function requireSuperAdminSession(): Promise<
  | { ok: true; session: SignedInSession }
  | { ok: false; status: 401 | 403; error: string }
> {
  const signedIn = await getSignedInSession();
  if (!signedIn) {
    return {
      ok: false,
      status: 401,
      error: "Sesi Anda telah berakhir. Silakan login kembali.",
    };
  }
  if (signedIn.admin.role !== "super-admin") {
    return {
      ok: false,
      status: 403,
      error: "Akses ditolak. Fitur ini hanya untuk Super-admin.",
    };
  }
  return { ok: true, session: signedIn };
}

export async function getSupabaseAuthConfig(): Promise<{
  url: string;
  anonKey: string;
}> {
  const { url, anonKey } = getSupabaseConfig();
  return { url, anonKey };
}
