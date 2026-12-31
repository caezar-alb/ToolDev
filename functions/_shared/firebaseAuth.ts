import firebaseConfig from "../../firebase-applet-config.json";

type FirebaseLookupResponse = {
  users?: Array<{ localId?: string; disabled?: boolean; emailVerified?: boolean }>;
};

export const PRIVACY_POLICY_VERSION = "2026-11-13-local-rewriter";

type AppCheckClaims = {
  iss?: string;
  aud?: string | string[];
  sub?: string;
  exp?: number;
  iat?: number;
};

type AppCheckJwk = JsonWebKey & { kid?: string };

let cachedAppCheckKeys: { keys: AppCheckJwk[]; expiresAt: number } | null = null;

function readBearerToken(request: Request): string | null {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  return token && token.length <= 8192 ? token : null;
}

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("INVALID_BASE64URL");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function decodeJwtSegment<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as T;
}

async function getAppCheckJwks(forceRefresh = false): Promise<AppCheckJwk[]> {
  const now = Date.now();
  if (!forceRefresh && cachedAppCheckKeys && cachedAppCheckKeys.expiresAt > now) {
    return cachedAppCheckKeys.keys;
  }

  const response = await fetch("https://firebaseappcheck.googleapis.com/v1/jwks", {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("APPCHECK_JWKS_UNAVAILABLE");

  const payload = await response.json() as { keys?: AppCheckJwk[] };
  if (!Array.isArray(payload.keys) || payload.keys.length === 0) {
    throw new Error("APPCHECK_JWKS_INVALID");
  }

  const cacheControl = response.headers.get("Cache-Control") || "";
  const maxAge = cacheControl.match(/max-age=(\d+)/i);
  const cacheSeconds = maxAge ? Math.min(6 * 60 * 60, Math.max(60, Number(maxAge[1]))) : 60 * 60;
  cachedAppCheckKeys = { keys: payload.keys, expiresAt: now + cacheSeconds * 1000 };
  return payload.keys;
}

/**
 * Verifies Firebase App Check JWTs for custom Cloudflare Pages endpoints.
 * Enforcement is opt-in through APP_CHECK_ENFORCE until the matching reCAPTCHA
 * Enterprise key has been configured in Firebase Console and Cloudflare Pages.
 */
export async function verifyFirebaseAppCheckToken(request: Request): Promise<boolean> {
  const token = request.headers.get("X-Firebase-AppCheck")?.trim() || "";
  if (!token || token.length > 8192) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  let header: { alg?: string; typ?: string; kid?: string };
  let claims: AppCheckClaims;
  try {
    header = decodeJwtSegment(parts[0]);
    claims = decodeJwtSegment(parts[1]);
  } catch {
    return false;
  }

  const projectNumber = firebaseConfig.messagingSenderId;
  const expectedIssuer = "https://firebaseappcheck.googleapis.com/" + projectNumber;
  const expectedAudience = "projects/" + projectNumber;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];

  if (
    header.alg !== "RS256" ||
    header.typ !== "JWT" ||
    !header.kid ||
    claims.iss !== expectedIssuer ||
    !audiences.includes(expectedAudience) ||
    claims.sub !== firebaseConfig.appId ||
    typeof claims.exp !== "number" ||
    claims.exp <= nowSeconds ||
    typeof claims.iat !== "number" ||
    claims.iat > nowSeconds + 60
  ) return false;

  let keys = await getAppCheckJwks();
  let jwk = keys.find((key) => key.kid === header.kid && key.kty === "RSA");
  if (!jwk) {
    // A key may have rotated while the edge cache is still fresh.
    keys = await getAppCheckJwks(true);
    jwk = keys.find((key) => key.kid === header.kid && key.kty === "RSA");
  }
  if (!jwk) return false;

  try {
    const publicKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const signatureBytes = decodeBase64Url(parts[2]);
    const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(signatureBuffer).set(signatureBytes);
    return await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publicKey,
      signatureBuffer,
      new TextEncoder().encode(parts[0] + "." + parts[1]),
    );
  } catch {
    return false;
  }
}

export async function requireAppCheckWhenEnforced(
  request: Request,
  enforce: string | undefined,
): Promise<boolean> {
  if (String(enforce || "").toLowerCase() !== "true") return true;
  return verifyFirebaseAppCheckToken(request);
}

/** Validate the Firebase ID token and return the UID confirmed by Firebase Auth. */
export async function verifyFirebaseIdToken(request: Request): Promise<string | null> {
  const token = readBearerToken(request);
  if (!token) return null;

  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
      encodeURIComponent(firebaseConfig.apiKey),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Referer": "https://" + firebaseConfig.authDomain + "/",
      },
      body: JSON.stringify({ idToken: token }),
    }
  );
  if (!response.ok) return null;

  const data = await response.json() as FirebaseLookupResponse;
  const account = data.users?.[0];
  if (!account?.localId || account.disabled === true || account.emailVerified !== true) return null;
  return account.localId;
}

/**
 * Reads the authenticated user's own profile through Firestore REST and checks
 * the current policy acceptance. Firebase ID tokens are authorized by the
 * existing Firestore Security Rules; no Admin credentials are needed.
 */
export async function verifyPrivacyPolicyAcceptance(request: Request, uid: string): Promise<boolean> {
  const token = readBearerToken(request);
  if (!token || !uid) return false;

  const endpoint = "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(firebaseConfig.projectId) +
    "/databases/" + encodeURIComponent(firebaseConfig.firestoreDatabaseId) +
    "/documents/users/" + encodeURIComponent(uid);

  const response = await fetch(endpoint, {
    method: "GET",
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
  });
  if (response.status === 404 || response.status === 403) return false;
  if (!response.ok) throw new Error("PRIVACY_ACCEPTANCE_LOOKUP_FAILED");

  const document = await response.json() as {
    fields?: {
      privacyPolicyVersion?: { stringValue?: string };
      privacyPolicyAcceptedAt?: { timestampValue?: string };
    };
  };
  const version = document.fields?.privacyPolicyVersion?.stringValue;
  const acceptedAt = document.fields?.privacyPolicyAcceptedAt?.timestampValue;
  return version === PRIVACY_POLICY_VERSION
    && typeof acceptedAt === "string"
    && Number.isFinite(Date.parse(acceptedAt));
}

/** Keep privacy enforcement gated until the matching Firestore rules are deployed. */
export async function requirePrivacyAcceptanceWhenEnforced(
  request: Request,
  uid: string,
  enforce: string | undefined,
): Promise<boolean> {
  if (String(enforce || "").toLowerCase() !== "true") return true;
  return verifyPrivacyPolicyAcceptance(request, uid);
}
