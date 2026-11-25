import { apiJson, createInstallationToken, safeError, signPayload, verifyPayload, type GithubEnv } from "../../_shared/githubApp";

type Env = GithubEnv;
type Context = { request: Request; env: Env };

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const url = new URL(request.url);
  const installationId = url.searchParams.get("installation_id") || "";
  const state = url.searchParams.get("state") || "";
  const secret = String(env.GITHUB_CLIENT_SECRET || "").trim();
  if (!secret || !/^\d{1,20}$/.test(installationId)) {
    return apiJson(request, { error: "Retorno de instalação inválido ou integração não configurada." }, 400);
  }
  try {
    const pending = await verifyPayload<{ uid: string; returnUrl: string; exp: number }>(state, secret);
    if (!pending?.uid || !pending.returnUrl) return apiJson(request, { error: "A sessão de conexão expirou. Volte ao ProofLoop e tente novamente." }, 400);
    const returnUrl = new URL(pending.returnUrl);
    if (returnUrl.protocol !== "https:" || !(
      returnUrl.hostname === "ai.studio" ||
      returnUrl.hostname === "tooldev-35l.pages.dev" ||
      returnUrl.hostname.endsWith(".aistudio.google.com") ||
      returnUrl.hostname.endsWith(".googleusercontent.com")
    )) return apiJson(request, { error: "Origem de retorno não autorizada." }, 400);

    // Confirma que o installation_id realmente pertence a esta GitHub App antes de
    // emitir a credencial de conexão vinculada ao usuário autenticado no ForgeDev.
    await createInstallationToken(env, installationId);
    const connection = await signPayload({
      uid: pending.uid,
      installationId,
      exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
    }, secret);
    returnUrl.searchParams.set("proofloop_connection", connection);
    return Response.redirect(returnUrl.toString(), 302);
  } catch (error) {
    return apiJson(request, { error: safeError(error) }, 400);
  }
}
