type Env = { GITHUB_WEBHOOK_SECRET?: string };
type Context = { request: Request; env: Env };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function verifySignature(body: ArrayBuffer, signature: string, secret: string): Promise<boolean> {
  if (!/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, body));
  const receivedHex = signature.slice(7);
  const received = new Uint8Array(receivedHex.match(/.{2}/g)!.map((byte) => Number.parseInt(byte, 16)));
  return constantTimeEqual(digest, received);
}

export async function onRequestGet(context: Context): Promise<Response> {
  const secret = String(context.env.GITHUB_WEBHOOK_SECRET || "").trim();
  const url = new URL(context.request.url);
  return json({
    service: "forgedev-github-webhook",
    status: "ready",
    configured: Boolean(secret),
    method: "POST",
    url: url.origin + "/api/webhooks/github",
    signature: "GitHub X-Hub-Signature-256 (HMAC SHA-256)",
    runtime: "cloudflare-pages",
  });
}

export async function onRequestPost(context: Context): Promise<Response> {
  const { request, env } = context;
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ error: "Origem não autorizada." }, 403);
  }

  const secret = String(env.GITHUB_WEBHOOK_SECRET || "").trim();
  if (!secret) {
    return json({ error: "Webhook não configurado: defina GITHUB_WEBHOOK_SECRET nas variáveis do Cloudflare Pages." }, 503);
  }

  const contentType = request.headers.get("Content-Type") || "";
  if (!/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(contentType)) {
    return json({ error: "O GitHub deve enviar o payload como application/json." }, 415);
  }

  const declaredLength = Number(request.headers.get("Content-Length") || "0");
  if (Number.isFinite(declaredLength) && declaredLength > 1024 * 1024) {
    return json({ error: "O payload excede o limite de 1 MB." }, 413);
  }

  const body = await request.arrayBuffer();
  if (body.byteLength > 1024 * 1024) {
    return json({ error: "O payload excede o limite de 1 MB." }, 413);
  }

  const signature = request.headers.get("X-Hub-Signature-256") || "";
  try {
    if (!(await verifySignature(body, signature, secret))) {
      return json({ error: "Assinatura do webhook ausente ou inválida." }, 401);
    }
  } catch {
    return json({ error: "Não foi possível validar a assinatura do webhook." }, 500);
  }

  const event = (request.headers.get("X-GitHub-Event") || "").slice(0, 100);
  const delivery = (request.headers.get("X-GitHub-Delivery") || "").slice(0, 100);
  if (!event) return json({ error: "Cabeçalho X-GitHub-Event ausente." }, 400);

  if (event === "ping") {
    return json({ ok: true, event, message: "Webhook do GitHub conectado." });
  }

  // ProofLoop remains manual: signed events are acknowledged but never start scans.
  return json({
    ok: true,
    event,
    delivery: delivery || null,
    processed: false,
    message: "Evento recebido e validado; processamento automático não está habilitado.",
  }, 202);
}
