import {
  createUsageUserKey,
  readUsage,
  type AiUsageTool,
  type D1DatabaseLike,
} from "../_shared/usage";

type PagesEnv = {
  FORGE_USAGE_DB?: D1DatabaseLike;
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function onRequestGet(context: {
  request: Request;
  env: PagesEnv;
}): Promise<Response> {
  const { request, env } = context;
  const origin = request.headers.get("Origin");

  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Origem não autorizada." }, 403);
  }

  if (!env.FORGE_USAGE_DB) {
    return jsonResponse(
      { error: "O armazenamento de limites ainda não está configurado." },
      503
    );
  }

  const url = new URL(request.url);
  const tool = url.searchParams.get("tool");
  const clientId = url.searchParams.get("clientId");

  if (tool !== "ui-builder" && tool !== "error-explainer") {
    return jsonResponse({ error: "Ferramenta inválida." }, 400);
  }

  const userKey = await createUsageUserKey(request, clientId);
  if (!userKey) {
    return jsonResponse({ error: "Identificador de dispositivo inválido." }, 400);
  }

  try {
    const usage = await readUsage(env.FORGE_USAGE_DB, userKey, tool as AiUsageTool);
    return jsonResponse({ usage });
  } catch {
    return jsonResponse(
      { error: "Não foi possível consultar seu limite de uso agora." },
      503
    );
  }
}
