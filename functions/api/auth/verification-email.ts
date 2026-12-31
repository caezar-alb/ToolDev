import firebaseConfig from "../../../firebase-applet-config.json";
import {
  renderVerificationEmailHtml,
  renderVerificationEmailText,
} from "../../_shared/verificationEmailTemplate";
import {
  getRateLimitClientIp,
  rateLimitHeaders,
  releaseRateLimitReservations,
  reserveRateLimits,
  type RateLimitDatabase,
} from "../../_shared/rateLimit";
import {
  requireAppCheckWhenEnforced,
} from "../../_shared/firebaseAuth";

interface FirebaseAccount {
  localId?: string;
  email?: string;
  emailVerified?: boolean;
  disabled?: boolean;
  displayName?: string;
}

interface FirebaseLookupResponse {
  users?: FirebaseAccount[];
}

interface ServiceAccount {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
}

interface OobLinkResponse {
  oobLink?: string;
}

interface PagesEnv {
  RESEND_API_KEY?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  APP_CHECK_ENFORCE?: string;
  FORGE_USAGE_DB?: RateLimitDatabase;
}

let cachedAccessToken: { value: string; expiresAt: number } | null = null;

function jsonResponse(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (extraHeaders) new Headers(extraHeaders).forEach((value, key) => headers.set(key, value));
  return new Response(JSON.stringify(body), { status, headers });
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function decodePrivateKey(pem: string): ArrayBuffer {
  const normalized = pem.replace(/\\n/g, "\n");
  const contents = normalized
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s/g, "");
  if (!contents) throw new Error("INVALID_SERVICE_ACCOUNT_KEY");

  const binary = atob(contents);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return buffer;
}

function readServiceAccount(raw: string): ServiceAccount {
  let account: ServiceAccount;
  try {
    account = JSON.parse(raw) as ServiceAccount;
  } catch {
    throw new Error("INVALID_SERVICE_ACCOUNT_JSON");
  }

  if (
    account.project_id !== firebaseConfig.projectId ||
    !account.client_email ||
    !account.private_key
  ) {
    throw new Error("INVALID_SERVICE_ACCOUNT_CONFIG");
  }
  return account;
}

async function getGoogleAccessToken(serviceAccount: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessToken.expiresAt > now + 120) {
    return cachedAccessToken.value;
  }

  const issuedAt = now - 5;
  const header = encodeJson({ alg: "RS256", typ: "JWT" });
  const claim = encodeJson({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/identitytoolkit",
    aud: "https://oauth2.googleapis.com/token",
    iat: issuedAt,
    exp: issuedAt + 3600,
  });
  const signingInput = header + "." + claim;
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    decodePrivateKey(serviceAccount.private_key || ""),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(signingInput)
  );
  const assertion = signingInput + "." + base64Url(new Uint8Array(signature));
  const form = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = await response.json() as GoogleTokenResponse;
  if (!response.ok || !data.access_token) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_TOKEN_FAILED");
  }

  cachedAccessToken = {
    value: data.access_token,
    expiresAt: now + Math.max(300, Number(data.expires_in) || 3600),
  };
  return data.access_token;
}

async function lookupCurrentAccount(request: Request): Promise<FirebaseAccount | null> {
  const authorization = request.headers.get("Authorization") || "";
  const idToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!idToken || idToken.length > 8192) return null;

  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
      encodeURIComponent(firebaseConfig.apiKey),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Referer": "https://" + firebaseConfig.authDomain + "/",
      },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!response.ok) return null;

  const data = await response.json() as FirebaseLookupResponse;
  const account = data.users?.[0];
  if (!account?.localId || account.disabled === true || !account.email) return null;
  return account;
}

async function generateVerificationLink(
  accessToken: string,
  email: string
): Promise<string> {
  const endpoint = "https://identitytoolkit.googleapis.com/v1/projects/" +
    encodeURIComponent(firebaseConfig.projectId) +
    "/accounts:sendOobCode";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
      "X-Firebase-Locale": "pt-BR",
    },
    body: JSON.stringify({
      requestType: "VERIFY_EMAIL",
      email,
      continueUrl: "https://temperdevworks.com/?emailVerified=1",
      returnOobLink: true,
    }),
  });

  const data = await response.json() as OobLinkResponse;
  if (!response.ok || typeof data.oobLink !== "string") {
    throw new Error("FIREBASE_VERIFICATION_LINK_FAILED");
  }

  const actionUrl = new URL(data.oobLink);
  if (actionUrl.protocol !== "https:" || actionUrl.hostname !== firebaseConfig.authDomain) {
    throw new Error("FIREBASE_VERIFICATION_LINK_INVALID");
  }
  return actionUrl.toString();
}

async function sendWithResend(
  apiKey: string,
  recipient: string,
  displayName: string,
  actionUrl: string
): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Temperdev <noreply@temperdevworks.com>",
      to: [recipient],
      subject: "Confirme seu e-mail para ativar sua conta no Temperdev",
      html: renderVerificationEmailHtml(displayName, actionUrl),
      text: renderVerificationEmailText(displayName, actionUrl),
    }),
  });

  if (!response.ok) {
    throw new Error("RESEND_DELIVERY_FAILED");
  }
}

export async function onRequestPost(context: {
  request: Request;
  env: PagesEnv;
}): Promise<Response> {
  const request = context.request;
  const origin = request.headers.get("Origin");

  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Origem não autorizada." }, 403);
  }

  const database = context.env.FORGE_USAGE_DB;
  if (!database) {
    return jsonResponse({ error: "O serviço de confirmação não está configurado para aplicar os limites de envio." }, 503);
  }

  try {
    if (!(await requireAppCheckWhenEnforced(request, context.env.APP_CHECK_ENFORCE))) {
      return jsonResponse({ error: "Não foi possível validar a integridade desta sessão. Atualize a página e tente novamente." }, 403);
    }
  } catch {
    return jsonResponse({ error: "Não foi possível validar os requisitos de segurança agora." }, 503);
  }

  let ipLimit;
  try {
    ipLimit = await reserveRateLimits(database, [{
      scope: "ip",
      route: "verification-email",
      subject: getRateLimitClientIp(request),
      limit: 10,
      windowSeconds: 60 * 60,
    }]);
  } catch {
    return jsonResponse({ error: "Não foi possível aplicar a proteção de envio de e-mail." }, 503);
  }
  if (!ipLimit.allowed) {
    return jsonResponse(
      { error: "Muitos pedidos de confirmação deste endereço. Aguarde antes de tentar novamente.", retryAfterSeconds: ipLimit.retryAfterSeconds },
      429,
      rateLimitHeaders(ipLimit.retryAfterSeconds),
    );
  }

  let account: FirebaseAccount | null;
  try {
    account = await lookupCurrentAccount(request);
  } catch {
    return jsonResponse({
      code: "auth/session-check-failed",
      error: "Não foi possível validar sua sessão agora. Tente novamente.",
    }, 503);
  }
  if (!account) {
    return jsonResponse({
      code: "auth/invalid-session",
      error: "Sua sessão expirou. Entre novamente para solicitar a confirmação.",
    }, 401);
  }

  if (account.emailVerified === true) {
    return jsonResponse({ alreadyVerified: true });
  }

  if (!context.env.RESEND_API_KEY || !context.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return jsonResponse({
      code: "email/verification-not-configured",
      error: "O envio personalizado de confirmação ainda não está configurado no servidor.",
    }, 503);
  }

  let userLimits;
  try {
    userLimits = await reserveRateLimits(database, [
      {
        scope: "user",
        route: "verification-email",
        subject: account.localId || "",
        limit: 1,
        windowSeconds: 60,
      },
      {
        scope: "product",
        route: "verification-email-daily",
        subject: account.localId || "",
        limit: 5,
        windowSeconds: 24 * 60 * 60,
      },
    ]);
  } catch {
    return jsonResponse({ error: "Não foi possível aplicar o limite de confirmação desta conta." }, 503);
  }
  if (!userLimits.allowed) {
    return jsonResponse(
      { error: "Você solicitou confirmações muitas vezes. Aguarde antes de tentar novamente.", retryAfterSeconds: userLimits.retryAfterSeconds },
      429,
      rateLimitHeaders(userLimits.retryAfterSeconds),
    );
  }

  try {
    const serviceAccount = readServiceAccount(context.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    const accessToken = await getGoogleAccessToken(serviceAccount);
    const actionUrl = await generateVerificationLink(accessToken, account.email || "");
    const displayName = typeof account.displayName === "string" ? account.displayName : "";
    await sendWithResend(
      context.env.RESEND_API_KEY,
      account.email || "",
      displayName,
      actionUrl
    );
    return jsonResponse({ sent: true });
  } catch (error) {
    await releaseRateLimitReservations(database, userLimits.reservations);
    const code = error instanceof Error ? error.message : "VERIFICATION_EMAIL_FAILED";
    if (code === "RESEND_DELIVERY_FAILED") {
      return jsonResponse({
        code: "email/verification-send-failed",
        error: "O serviço de e-mail não conseguiu enviar a mensagem. Confira a configuração do remetente e tente novamente.",
      }, 502);
    }
    return jsonResponse({
      code: "email/verification-send-failed",
      error: "Não foi possível preparar o link de confirmação. Confira as configurações do Firebase e tente novamente.",
    }, 502);
  }
}
