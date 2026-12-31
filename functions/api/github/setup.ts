import { apiJson, safeError, signPayload, verifyPayload, type GithubEnv } from "../../_shared/githubApp";

type Env = GithubEnv;
type Context = { request: Request; env: Env };

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const url = new URL(request.url);
  const installationId = url.searchParams.get("installation_id") || "";
  const state = url.searchParams.get("state") || "";
  const secret = String(env.GITHUB_CLIENT_SECRET || "").trim();
  const clientId = String(env.GITHUB_CLIENT_ID || "").trim();

  if (!secret || !clientId) {
    return apiJson(request, { error: "A integração GitHub App não está configurada corretamente no Cloudflare." }, 503);
  }

  try {
    const pending = await verifyPayload<{ uid: string; returnUrl: string; exp: number }>(state, secret);
    if (!pending?.uid || !pending.returnUrl || !/^\d{1,20}$/.test(installationId)) {
      return apiJson(request, { error: "Não foi possível validar a instalação do GitHub. Volte ao ProofLoop e tente novamente." }, 400);
    }

    const returnUrl = new URL(pending.returnUrl);
    const allowedReturnHost = returnUrl.hostname === "ai.studio" ||
      returnUrl.hostname === "temperdevworks.com" ||
      returnUrl.hostname === "tooldev-35l.pages.dev" ||
      /^ais-dev-[a-z0-9-]+\.us-east1\.run\.app$/i.test(returnUrl.hostname) ||
      returnUrl.hostname.endsWith(".aistudio.google.com") ||
      returnUrl.hostname.endsWith(".googleusercontent.com");
    if (returnUrl.protocol !== "https:" || !allowedReturnHost) {
      return apiJson(request, { error: "Origem de retorno não autorizada." }, 400);
    }

    const oauthState = await signPayload({
      uid: pending.uid,
      returnUrl: returnUrl.toString(),
      installationId,
      exp: Math.floor(Date.now() / 1000) + 10 * 60,
      nonce: crypto.randomUUID(),
    }, secret);
    const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
    authorizeUrl.searchParams.set("client_id", clientId);
    authorizeUrl.searchParams.set("redirect_uri", "https://tooldev-35l.pages.dev/api/github/callback");
    authorizeUrl.searchParams.set("state", oauthState);
    return Response.redirect(authorizeUrl.toString(), 302);
  } catch (error) {
    return apiJson(request, { error: safeError(error) }, 400);
  }
}
