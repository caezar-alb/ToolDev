import { verifyFirebaseIdToken } from "../../_shared/firebaseAuth";
import { apiJson, createInstallationToken, options, safeError, verifyPayload, type GithubEnv, githubFetch } from "../../_shared/githubApp";

type Env = GithubEnv;
type Context = { request: Request; env: Env };

export function onRequestOptions({ request }: Context): Response { return options(request); }

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  try {
    const uid = await verifyFirebaseIdToken(request);
    if (!uid) return apiJson(request, { error: "Sessão TemperDevWorks inválida. Entre novamente." }, 401);
    const url = new URL(request.url);
    const repository = url.searchParams.get("repository") || "";
    const match = repository.match(/^([A-Za-z0-9_.-]{1,100})\/([A-Za-z0-9_.-]{1,100})$/);
    if (!match) return apiJson(request, { error: "Repositório inválido." }, 400);
    const secret = String(env.GITHUB_CLIENT_SECRET || "").trim();
    const connection = request.headers.get("X-ProofLoop-Connection") || "";
    const payload = await verifyPayload<{ uid: string; installationId: string; exp: number }>(connection, secret);
    if (!payload || payload.uid !== uid || !/^\d{1,20}$/.test(payload.installationId)) {
      return apiJson(request, { error: "Conecte novamente sua conta GitHub ao ProofLoop." }, 401);
    }
    const token = await createInstallationToken(env, payload.installationId);
    const encodedRepo = match[1] + "/" + match[2];
    // Confirm the repository belongs to this installation before exposing branch names.
    const repos = await githubFetch("/installation/repositories?per_page=100", token);
    const allowed = (repos.repositories || []).some((repo: any) => repo.full_name?.toLowerCase() === encodedRepo.toLowerCase());
    if (!allowed) return apiJson(request, { error: "Este repositório não foi autorizado nesta instalação do GitHub App." }, 403);
    const branches = await githubFetch(`/repos/${encodeURIComponent(match[1])}/${encodeURIComponent(match[2])}/branches?per_page=100`, token);
    return apiJson(request, { branches: branches.map((branch: any) => ({ name: branch.name, protected: Boolean(branch.protected) })) });
  } catch (error) {
    return apiJson(request, { error: safeError(error) }, 400);
  }
}
