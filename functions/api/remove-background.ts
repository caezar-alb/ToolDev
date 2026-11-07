import {
  consumeUsage,
  createUsageUserKeyFromDeviceId,
  createUsageDeviceId,
  readUsageDeviceId,
  usageDeviceCookie,
  type D1DatabaseLike,
} from "../_shared/usage";

type PagesFunctionContext = {
  request: Request;
  env: {
    REMBG_SERVICE_URL?: string;
    REMBG_SERVICE_TOKEN?: string;
    FORGE_USAGE_DB?: D1DatabaseLike;
  };
};

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const ALLOWED_CONTENT_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const { request, env } = context;
  const origin = request.headers.get("Origin");

  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Origem não autorizada." }, 403);
  }

  const missing: string[] = [];
  if (!env.REMBG_SERVICE_URL?.trim()) missing.push("REMBG_SERVICE_URL");
  if (!env.REMBG_SERVICE_TOKEN?.trim() || env.REMBG_SERVICE_TOKEN.trim().length < 32) {
    missing.push("REMBG_SERVICE_TOKEN");
  }
  if (!env.FORGE_USAGE_DB) missing.push("FORGE_USAGE_DB");

  return jsonResponse({
    service: "tooldev-rembg",
    ready: missing.length === 0,
    missing,
    endpoint: "/api/remove-background",
  });
}


function jsonResponse(
  body: unknown,
  status = 200,
  deviceId?: string
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });

  if (deviceId) headers.append("Set-Cookie", usageDeviceCookie(deviceId));
  return new Response(JSON.stringify(body), { status, headers });
}

async function readBodyLimited(request: Request): Promise<ArrayBuffer> {
  const declaredLength = Number(request.headers.get("Content-Length") || "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BYTES) {
    throw new Error("BODY_TOO_LARGE");
  }

  if (!request.body) throw new Error("EMPTY_BODY");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_UPLOAD_BYTES) {
      await reader.cancel();
      throw new Error("BODY_TOO_LARGE");
    }
    chunks.push(value);
  }

  if (total === 0) throw new Error("EMPTY_BODY");
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result.buffer as ArrayBuffer;
}

function getDeviceId(request: Request): { id: string; needsCookie: boolean } {
  const existing = readUsageDeviceId(request);
  if (existing) return { id: existing, needsCookie: false };
  return { id: createUsageDeviceId(), needsCookie: true };
}

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const { request, env } = context;
  const origin = request.headers.get("Origin");

  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Origem não autorizada." }, 403);
  }

  const contentType = (request.headers.get("Content-Type") || "")
    .split(";")[0]
    .trim()
    .toLowerCase();

  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    return jsonResponse({ error: "Envie uma imagem PNG, JPG ou WebP." }, 415);
  }

  if (!env.REMBG_SERVICE_URL?.trim() || !env.REMBG_SERVICE_TOKEN?.trim()) {
    return jsonResponse({
      error: "O serviço rembg ainda não foi conectado ao ToolDev. Configure REMBG_SERVICE_URL e REMBG_SERVICE_TOKEN no Cloudflare.",
    }, 503);
  }

  if (env.REMBG_SERVICE_TOKEN.trim().length < 32) {
    return jsonResponse({ error: "A chave interna do serviço rembg não está configurada corretamente." }, 503);
  }

  if (!env.FORGE_USAGE_DB) {
    return jsonResponse({ error: "O limite de uso do removedor ainda não está configurado no servidor." }, 503);
  }

  let imageBytes: ArrayBuffer;
  try {
    imageBytes = await readBodyLimited(request);
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_TOO_LARGE") {
      return jsonResponse({ error: "A imagem ultrapassa o limite de 12 MB." }, 413);
    }
    return jsonResponse({ error: "O arquivo enviado está vazio ou não pôde ser lido." }, 400);
  }

  const device = getDeviceId(request);
  let quota;
  try {
    const userKey = await createUsageUserKeyFromDeviceId(device.id);
    quota = await consumeUsage(env.FORGE_USAGE_DB, userKey, "background-removal");
  } catch {
    return jsonResponse(
      { error: "Não foi possível reservar um processamento agora. Tente novamente." },
      503,
      device.needsCookie ? device.id : undefined
    );
  }

  if (!quota.allowed) {
    return jsonResponse(
      {
        error: "Você atingiu o limite de 15 processamentos do removedor neste período. O limite será renovado após 24 horas.",
        usage: quota.usage,
      },
      429,
      device.needsCookie ? device.id : undefined
    );
  }

  let target: URL;
  try {
    const serviceBase = new URL(env.REMBG_SERVICE_URL.trim());
    if (serviceBase.protocol !== "https:") throw new Error("HTTPS_REQUIRED");
    target = new URL("/remove-background", serviceBase);
  } catch {
    return jsonResponse(
      { error: "A URL do serviço rembg precisa ser uma URL HTTPS válida." },
      503,
      device.needsCookie ? device.id : undefined
    );
  }

  const refine = new URL(request.url).searchParams.get("refine") === "1";
  try {
    const upstream = await fetch(target.toString(), {
      method: "POST",
      headers: {
        "Content-Type": contentType,
        "X-RemBG-Token": env.REMBG_SERVICE_TOKEN.trim(),
        "X-RemBG-Refine": refine ? "1" : "0",
        Accept: "image/png, application/json",
      },
      body: imageBytes,
      signal: AbortSignal.timeout(150_000),
    });

    if (!upstream.ok) {
      let serviceMessage = "O motor rembg não conseguiu processar a imagem.";
      try {
        const payload = await upstream.json() as { detail?: unknown; error?: unknown };
        const candidate = typeof payload.detail === "string"
          ? payload.detail
          : typeof payload.error === "string"
            ? payload.error
            : "";
        if (candidate) serviceMessage = candidate.slice(0, 500);
      } catch {
        // Do not expose an unstructured upstream response.
      }

      return jsonResponse(
        { error: serviceMessage },
        upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502,
        device.needsCookie ? device.id : undefined
      );
    }

    const upstreamType = (upstream.headers.get("Content-Type") || "").toLowerCase();
    if (!upstreamType.includes("image/png") || !upstream.body) {
      return jsonResponse(
        { error: "O serviço rembg retornou uma resposta inválida." },
        502,
        device.needsCookie ? device.id : undefined
      );
    }

    const headers = new Headers({
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-ToolDev-Quota-Limit": String(quota.usage.limit),
      "X-ToolDev-Quota-Remaining": String(quota.usage.remaining),
    });
    if (device.needsCookie) {
      headers.append("Set-Cookie", usageDeviceCookie(device.id));
    }

    return new Response(upstream.body, { status: 200, headers });
  } catch (error) {
    const timedOut = error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");

    return jsonResponse(
      {
        error: timedOut
          ? "O processamento excedeu o tempo limite. Tente novamente com uma imagem menor ou desative a recuperação de detalhes finos."
          : "Não foi possível conectar ao serviço rembg. Verifique se o servidor de processamento está ativo.",
      },
      503,
      device.needsCookie ? device.id : undefined
    );
  }
}
