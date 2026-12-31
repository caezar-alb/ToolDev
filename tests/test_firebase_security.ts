import firebaseConfig from "../firebase-applet-config.json";
import {
  PRIVACY_POLICY_VERSION,
  requireAppCheckWhenEnforced,
  verifyFirebaseAppCheckToken,
  verifyPrivacyPolicyAcceptance,
} from "../functions/_shared/firebaseAuth";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
const originalFetch = globalThis.fetch;

function encodeBase64Url(value: Uint8Array | string): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function createSignedAppCheckToken() {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey) as JsonWebKey & { kid?: string };
  jwk.kid = "unit-test-app-check-key";
  const now = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: jwk.kid }));
  const claims = encodeBase64Url(JSON.stringify({
    iss: "https://firebaseappcheck.googleapis.com/" + firebaseConfig.messagingSenderId,
    aud: ["projects/" + firebaseConfig.messagingSenderId],
    sub: firebaseConfig.appId,
    iat: now,
    exp: now + 300,
  }));
  const signingInput = header + "." + claims;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    pair.privateKey,
    new TextEncoder().encode(signingInput),
  );
  return { token: signingInput + "." + encodeBase64Url(new Uint8Array(signature)), jwk };
}

async function run() {
  const plain = new Request("https://temperdevworks.com/api/ui-builder");
  assert(await requireAppCheckWhenEnforced(plain, "false"), "App Check must remain optional until explicitly enforced");
  assert(await requireAppCheckWhenEnforced(plain, undefined), "An unset flag must preserve monitor mode");
  const { requirePrivacyAcceptanceWhenEnforced } = await import("../functions/_shared/firebaseAuth");
  assert(await requirePrivacyAcceptanceWhenEnforced(plain, "user-123", "false"), "Privacy acceptance enforcement must remain off until Firestore rules are deployed");
  assert(await requirePrivacyAcceptanceWhenEnforced(plain, "user-123", undefined), "An unset privacy flag must not block existing users");

  let networkCalls = 0;
  globalThis.fetch = async () => {
    networkCalls += 1;
    throw new Error("Malformed App Check token must not fetch JWKS");
  };
  const malformed = new Request("https://temperdevworks.com", {
    headers: { "X-Firebase-AppCheck": "not-a-jwt" },
  });
  assert(!(await verifyFirebaseAppCheckToken(plain)), "A missing App Check token must be rejected");
  assert(!(await verifyFirebaseAppCheckToken(malformed)), "A malformed App Check token must be rejected");
  assert(networkCalls === 0, "Malformed tokens must be rejected before JWKS lookup");

  const signedToken = await createSignedAppCheckToken();
  globalThis.fetch = async () => new Response(JSON.stringify({ keys: [signedToken.jwk] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
  const validTokenRequest = new Request("https://temperdevworks.com/api/ui-builder", {
    headers: { "X-Firebase-AppCheck": signedToken.token },
  });
  assert(await verifyFirebaseAppCheckToken(validTokenRequest), "A correctly signed token for this Firebase web app must be accepted");
  const tokenParts = signedToken.token.split(".");
  tokenParts[1] = (tokenParts[1][0] === "a" ? "b" : "a") + tokenParts[1].slice(1);
  const tamperedToken = tokenParts.join(".");
  assert(!(await verifyFirebaseAppCheckToken(new Request("https://temperdevworks.com", {
    headers: { "X-Firebase-AppCheck": tamperedToken },
  }))), "A token with a modified payload must be rejected by signature verification");

  let requestedUrl = "";
  let authorization = "";
  globalThis.fetch = async (input, init) => {
    requestedUrl = String(input);
    authorization = new Headers(init?.headers).get("Authorization") || "";
    return new Response(JSON.stringify({
      fields: {
        privacyPolicyVersion: { stringValue: PRIVACY_POLICY_VERSION },
        privacyPolicyAcceptedAt: { timestampValue: "2026-12-31T12:00:00.000Z" },
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const acceptedRequest = new Request("https://temperdevworks.com/api/ui-builder", {
    headers: { Authorization: "Bearer firebase-user-token" },
  });
  assert(await verifyPrivacyPolicyAcceptance(acceptedRequest, "user-123"), "Current policy acceptance should be allowed");
  assert(requestedUrl.includes("/documents/users/user-123"), "The server must read only the authenticated user's profile");
  assert(authorization === "Bearer firebase-user-token", "Firestore REST must receive the Firebase ID token");

  globalThis.fetch = async () => new Response(JSON.stringify({
    fields: {
      privacyPolicyVersion: { stringValue: "2026-11-08" },
      privacyPolicyAcceptedAt: { timestampValue: "2026-12-31T12:00:00.000Z" },
    },
  }), { status: 200 });
  assert(!(await verifyPrivacyPolicyAcceptance(acceptedRequest, "user-123")), "An old policy version must be rejected");

  globalThis.fetch = async () => new Response("{}", { status: 404 });
  assert(!(await verifyPrivacyPolicyAcceptance(acceptedRequest, "user-123")), "A missing profile must be rejected");

  globalThis.fetch = originalFetch;
  console.log("Firebase App Check and privacy security tests passed");
}

run().catch((error) => {
  globalThis.fetch = originalFetch;
  console.error(error);
  throw error;
});
