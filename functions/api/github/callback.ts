import { apiJson, createInstallationToken, safeError, signPayload, verifyPayload, type GithubEnv } from "../../_shared/githubApp";

type Env = GithubEnv;
type Context = { request: Request; env: Env };

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const url = new URL(request.url);
  const installationId = url.searchParams.get("installation_id") || "";
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const oauthError = url.searchParams.get("error");
  const secret = String(env.GITHUB_CLIENT_SECRET || "").trim();
  const clientId = String(env.GITHUB_CLIENT_ID || "").trim();

  if (oauthError) return apiJson(request, { error: "A autorização do GitHub foi cancelada ou negada. Volte ao ProofLoop e tente novamente." }, 400);
  if (!secret || !clientId || !code || !/^\d{1,20}$/.test(installationId)) {
    return apiJson(request, { error: "Retorno OAuth incompleto. Confira Client ID, Client Secret e a opção de autorização OAuth durante a instalação no GitHub App." }, 400);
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

    // Exchange the one-time OAuth code, then verify the installation belongs
    // to the GitHub account that actually authorized this app.
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "ForgeDev-ProofLoop" },
      body: new URLSearchParams({ client_id: clientId, client_secret: secret, code }),
    });
    const tokenData = await tokenResponse.json() as { access_token?: string; error?: string };
    if (!tokenResponse.ok || !tokenData.access_token) {
      return apiJson(request, { error: "O GitHub não autorizou a conexão. Tente novamente pelo ProofLoop." }, 400);
    }

    const installationsResponse = await fetch("https://api.github.com/user/installations?per_page=100", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "ForgeDev-ProofLoop",
      },
    });
    if (!installationsResponse.ok) return apiJson(request, { error: "Não foi possível confirmar a instalação na conta GitHub autorizada." }, 403);
    const installations = await installationsResponse.json() as { installations?: Array<{ id: number }> };
    const belongsToUser = (installations.installations || []).some((item) => String(item.id) === installationId);
    if (!belongsToUser) return apiJson(request, { error: "Esta instalação não pertence à conta GitHub que autorizou a conexão." }, 403);

    // Validate the App installation itself and discard the temporary user token.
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
