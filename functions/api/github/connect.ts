import { verifyFirebaseIdToken } from "../../_shared/firebaseAuth";
import { apiJson, corsHeaders, options, safeError, signPayload, type GithubEnv } from "../../_shared/githubApp";

type Env = GithubEnv;
type Context = { request: Request; env: Env };

export function onRequestOptions({ request }: Context): Response { return options(request); }

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  try {
    const uid = await verifyFirebaseIdToken(request);
    if (!uid) return apiJson(request, { error: "Entre na ForgeDev com uma conta verificada para conectar o GitHub." }, 401);
    const secret = String(env.GITHUB_CLIENT_SECRET || "").trim();
    const slug = String(env.GITHUB_APP_SLUG || "forgedevsworks").trim();
    if (!secret || !env.GITHUB_APP_ID || !env.GITHUB_PRIVATE_KEY) {
      return apiJson(request, { error: "A integração GitHub App ainda não está completa nos Secrets do Cloudflare." }, 503);
    }
    const body = await request.json() as { returnUrl?: string };
    const returnUrl = new URL(String(body.returnUrl || ""));
    const origin = request.headers.get("Origin");
    if (returnUrl.protocol !== "https:" || returnUrl.origin !== origin) {
      return apiJson(request, { error: "Endereço de retorno inválido." }, 400);
    }
    const state = await signPayload({
      uid,
      returnUrl: returnUrl.toString(),
      exp: Math.floor(Date.now() / 1000) + 10 * 60,
      nonce: crypto.randomUUID(),
    }, secret);
    const installUrl = new URL(`https://github.com/apps/${encodeURIComponent(slug)}/installations/new`);
    installUrl.searchParams.set("state", state);
    return apiJson(request, { url: installUrl.toString() });
  } catch (error) {
    return apiJson(request, { error: safeError(error) }, 400);
  }
}
