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
