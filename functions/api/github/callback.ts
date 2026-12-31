import { apiJson, createInstallationToken, safeError, signPayload, verifyPayload, type GithubEnv } from "../../_shared/githubApp";

type Env = GithubEnv;
type Context = { request: Request; env: Env };

async function readGithubJson<T>(response: Response, label: string): Promise<T> {
  const body = await response.text();
  if (!body.trim()) throw new Error(`${label} retornou uma resposta vazia (HTTP ${response.status}).`);
  try {
    return JSON.parse(body) as T;
  } catch {
    const params = new URLSearchParams(body);
    if (params.has("access_token")) return Object.fromEntries(params.entries()) as T;
    throw new Error(`${label} retornou uma resposta inválida (HTTP ${response.status}).`);
  }
}

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const url = new URL(request.url);
  const requestedInstallationId = url.searchParams.get("installation_id") || "";
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const oauthError = url.searchParams.get("error");
  const secret = String(env.GITHUB_CLIENT_SECRET || "").trim();
  const clientId = String(env.GITHUB_CLIENT_ID || "").trim();
  const appId = String(env.GITHUB_APP_ID || "").trim();

  if (oauthError) return apiJson(request, { error: "A autorização do GitHub foi cancelada ou negada. Volte ao ProofLoop e tente novamente." }, 400);
  if (!secret || !clientId || !appId || !code) {
    return apiJson(request, { error: "Retorno OAuth incompleto. Confira Client ID, Client Secret e a opção de autorização OAuth durante a instalação no GitHub App." }, 400);
  }

  try {
    const pending = await verifyPayload<{ uid: string; returnUrl: string; installationId?: string; exp: number }>(state, secret);
    if (!pending?.uid || !pending.returnUrl) return apiJson(request, { error: "A sessão de conexão expirou. Volte ao ProofLoop e tente novamente." }, 400);

    const returnUrl = new URL(pending.returnUrl);
    if (returnUrl.protocol !== "https:" || !(
      returnUrl.hostname === "ai.studio" ||
      returnUrl.hostname === "temperdevworks.com" ||
      returnUrl.hostname === "tooldev-35l.pages.dev" ||
      /^ais-dev-[a-z0-9-]+\.us-east1\.run\.app$/i.test(returnUrl.hostname) ||
      returnUrl.hostname.endsWith(".aistudio.google.com") ||
      returnUrl.hostname.endsWith(".googleusercontent.com")
    )) return apiJson(request, { error: "Origem de retorno não autorizada." }, 400);

    const tokenUrl = new URL("https://github.com/login/oauth/access_token");
    tokenUrl.searchParams.set("client_id", clientId);
    tokenUrl.searchParams.set("client_secret", secret);
    tokenUrl.searchParams.set("code", code);
    tokenUrl.searchParams.set("redirect_uri", "https://tooldev-35l.pages.dev/api/github/callback");
    const tokenResponse = await fetch(tokenUrl.toString(), {
      method: "POST",
      headers: { Accept: "application/json", "User-Agent": "TemperDevWorks-ProofLoop" },
    });
    const tokenData = await readGithubJson<{ access_token?: string }>(tokenResponse, "A troca do código OAuth no GitHub");
    if (!tokenResponse.ok || !tokenData.access_token) {
      return apiJson(request, { error: "O GitHub não autorizou a conexão. Tente novamente pelo ProofLoop." }, 400);
    }

    const installationsResponse = await fetch("https://api.github.com/user/installations?per_page=100", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "TemperDevWorks-ProofLoop",
      },
    });
    if (!installationsResponse.ok) return apiJson(request, { error: "Não foi possível confirmar as instalações na conta GitHub autorizada." }, 403);
    const installations = await readGithubJson<{ installations?: Array<{ id: number; app_id: number }> }>(installationsResponse, "A consulta de instalações do GitHub");
    const appInstallations = (installations.installations || []).filter((item) => String(item.app_id) === appId);
    const expectedInstallationId = requestedInstallationId || pending.installationId || "";
    const installation = expectedInstallationId
      ? appInstallations.find((item) => String(item.id) === expectedInstallationId)
      : appInstallations.length === 1 ? appInstallations[0] : undefined;

    if (!installation) {
      return apiJson(request, {
        error: appInstallations.length > 1
          ? "Sua conta tem mais de uma instalação deste GitHub App. Remova instalações duplicadas ou entre em contato com o suporte."
          : "Não encontramos uma instalação deste GitHub App vinculada à conta GitHub que autorizou a conexão. Confirme a instalação e tente novamente.",
      }, 403);
    }

    await createInstallationToken(env, String(installation.id));
    const connection = await signPayload({
      uid: pending.uid,
      installationId: String(installation.id),
      exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
    }, secret);
    returnUrl.searchParams.set("proofloop_connection", connection);
    return Response.redirect(returnUrl.toString(), 302);
  } catch (error) {
    return apiJson(request, { error: safeError(error) }, 400);
  }
}
