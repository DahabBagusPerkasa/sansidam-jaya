import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ADMIN_CHALLENGE_SECONDS } from "./admin-auth-constants";

export const ADMIN_CHALLENGE_COOKIE = "sansidam_admin_challenge";
export const ADMIN_SESSION_COOKIE = "sansidam_admin_session";

export type AdminRole = "admin" | "super-admin";

export type AdminRecord = {
  nama: string;
  role: AdminRole;
  email: string;
};

type Challenge = {
  email: string;
  role: AdminRole;
  expiresAt: number;
  nonce: string;
};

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

async function findAdminRecords(
  filters: Record<string, string>
): Promise<AdminRecord[]> {
  const config = getSupabaseConfig();
  const query = new URLSearchParams({
    select: "nama,role,email",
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

  return rows.filter(
    (row): row is AdminRecord =>
      typeof row === "object" &&
      row !== null &&
      typeof row.nama === "string" &&
      (row.role === "admin" || row.role === "super-admin") &&
      typeof row.email === "string"
  );
}

export function lookupAdminByNameAndRole(
  nama: string,
  role: AdminRole
): Promise<AdminRecord[]> {
  return findAdminRecords({
    nama: `eq.${nama}`,
    role: `eq.${role}`,
  });
}

export function lookupAdminByEmail(email: string): Promise<AdminRecord[]> {
  return findAdminRecords({ email: `eq.${email}` });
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
  const payload = Buffer.from(JSON.stringify(challenge)).toString("base64url");
  const signature = createHmac("sha256", getChallengeSecret())
    .update(payload)
    .digest("base64url");

  return {
    token: `${payload}.${signature}`,
    expiresAt: challenge.expiresAt,
  };
}

export function readChallengeToken(token: string): Challenge | null {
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
    const challenge: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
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
  } catch {
    return null;
  }
}

export async function getSignedInAdmin(): Promise<AdminRecord | null> {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;

  const config = getSupabaseConfig();
  const response = await fetch(`${config.url}/auth/v1/user`, {
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) {
    throw new Error(`Supabase session check failed with status ${response.status}.`);
  }

  const authUser: unknown = await response.json();
  if (
    typeof authUser !== "object" ||
    authUser === null ||
    !("email" in authUser) ||
    typeof authUser.email !== "string"
  ) {
    return null;
  }

  const records = await lookupAdminByEmail(authUser.email);
  return records.length === 1 ? records[0] : null;
}

export async function getSupabaseAuthConfig(): Promise<{
  url: string;
  anonKey: string;
}> {
  const { url, anonKey } = getSupabaseConfig();
  return { url, anonKey };
}
