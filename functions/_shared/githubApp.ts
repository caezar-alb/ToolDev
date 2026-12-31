const encoder = new TextEncoder();

export type GithubEnv = {
  GITHUB_APP_ID?: string;
  GITHUB_APP_SLUG?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GITHUB_PRIVATE_KEY?: string;
};

function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers },
  });
}

function allowedOrigin(origin: string): boolean {
  if (origin === "https://temperdevworks.com" || origin === "https://tooldev-35l.pages.dev" || origin === "https://ai.studio") return true;
  try {
    const url = new URL(origin);
    const isGoogleAiStudioPreview = /^ais-dev-[a-z0-9-]+\.us-east1\.run\.app$/i.test(url.hostname);
    return url.protocol === "https:" && (
      isGoogleAiStudioPreview ||
      url.hostname.endsWith(".aistudio.google.com") ||
      url.hostname.endsWith(".googleusercontent.com")
    );
  } catch { return false; }
}

export function corsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("Origin") || "";
  if (!allowedOrigin(origin)) return { "Vary": "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, X-ProofLoop-Connection",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

export function options(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function apiJson(request: Request, body: unknown, status = 200): Response {
  return json(body, status, corsHeaders(request));
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signPayload(payload: Record<string, unknown>, secret: string): Promise<string> {
  const body = base64Url(encoder.encode(JSON.stringify(payload)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body)));
  return body + "." + base64Url(signature);
}

export async function verifyPayload<T extends Record<string, any>>(token: string, secret: string): Promise<T | null> {
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra) return null;
  try {
    const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), toArrayBuffer(decodeBase64Url(signature)), encoder.encode(body));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(body))) as T;
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}

function derLength(length: number): Uint8Array {
  if (length < 128) return new Uint8Array([length]);
  const bytes: number[] = [];
  let value = length;
  while (value > 0) { bytes.unshift(value & 255); value >>>= 8; }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function der(tag: number, content: Uint8Array): Uint8Array {
  const length = derLength(content.length);
  const result = new Uint8Array(1 + length.length + content.length);
  result[0] = tag; result.set(length, 1); result.set(content, 1 + length.length);
  return result;
}

function concat(...arrays: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(arrays.reduce((sum, item) => sum + item.length, 0));
  let offset = 0;
  for (const item of arrays) { result.set(item, offset); offset += item.length; }
  return result;
}

function pemToPkcs8(pem: string): Uint8Array {
  const normalized = pem.trim().replace(/\\n/g, "\n");
  const match = normalized.match(/-----BEGIN ([A-Z ]+)-----([\s\S]+?)-----END \1-----/);
  if (!match) throw new Error("GITHUB_PRIVATE_KEY não contém um PEM válido.");
  const derBytes = Uint8Array.from(atob(match[2].replace(/\s/g, "")), (char) => char.charCodeAt(0));
  if (match[1] === "PRIVATE KEY") return derBytes;
  if (match[1] !== "RSA PRIVATE KEY") throw new Error("Formato da chave privada não suportado. Use RSA PRIVATE KEY ou PRIVATE KEY.");
  const algorithm = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);
  const privateKeyOctet = der(0x04, derBytes);
  return der(0x30, concat(new Uint8Array([0x02, 0x01, 0x00]), algorithm, privateKeyOctet));
}

export async function createAppJwt(env: GithubEnv): Promise<string> {
  const appId = String(env.GITHUB_APP_ID || "").trim();
  const privateKey = String(env.GITHUB_PRIVATE_KEY || "");
  if (!appId || !privateKey) throw new Error("Configure GITHUB_APP_ID e GITHUB_PRIVATE_KEY nos Secrets do Cloudflare.");
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64Url(encoder.encode(JSON.stringify({ iat: now - 30, exp: now + 8 * 60, iss: appId })));
  const unsigned = header + "." + payload;
  const key = await crypto.subtle.importKey("pkcs8", toArrayBuffer(pemToPkcs8(privateKey)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(unsigned)));
  return unsigned + "." + base64Url(signature);
}

export async function createInstallationToken(env: GithubEnv, installationId: string): Promise<string> {
  const jwt = await createAppJwt(env);
  const response = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", "User-Agent": "TemperDevWorks-ProofLoop" },
    body: "{}",
  });
  if (!response.ok) throw new Error(response.status === 404 ? "Instalação GitHub não encontrada. Verifique se o aplicativo foi instalado." : "O GitHub recusou a autenticação da instalação.");
  const responseBody = await response.text();
  if (!responseBody.trim()) throw new Error(`O GitHub retornou uma resposta vazia ao criar o token de instalação (HTTP ${response.status}).`);
  let data: { token?: string };
  try {
    data = JSON.parse(responseBody) as { token?: string };
  } catch {
    throw new Error(`O GitHub retornou uma resposta inválida ao criar o token de instalação (HTTP ${response.status}).`);
  }
  if (!data.token) throw new Error("O GitHub não retornou um token de instalação.");
  return data.token;
}

export async function githubFetch(path: string, token: string): Promise<any> {
  const response = await fetch("https://api.github.com" + path, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "TemperDevWorks-ProofLoop" },
  });
  if (!response.ok) {
    if (response.status === 404) throw new Error("Recurso não encontrado ou sem acesso. Confira os repositórios selecionados na instalação do GitHub App.");
    if (response.status === 403) throw new Error("O GitHub limitou ou negou esta solicitação. Tente novamente em instantes.");
    throw new Error("Falha ao consultar a API do GitHub.");
  }
  return response.json();
}

export function safeError(error: unknown): string {
  return error instanceof Error ? error.message : "Erro inesperado na integração GitHub.";
}
