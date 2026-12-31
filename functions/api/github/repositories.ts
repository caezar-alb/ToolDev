import { verifyFirebaseIdToken } from "../../_shared/firebaseAuth";
import { apiJson, createInstallationToken, options, safeError, verifyPayload, type GithubEnv, githubFetch } from "../../_shared/githubApp";

type Env = GithubEnv;
type Context = { request: Request; env: Env };

export function onRequestOptions({ request }: Context): Response { return options(request); }

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  try {
    const uid = await verifyFirebaseIdToken(request);
    if (!uid) return apiJson(request, { error: "Sessão TemperDevWorks inválida. Entre novamente." }, 401);
    const secret = String(env.GITHUB_CLIENT_SECRET || "").trim();
    const connection = request.headers.get("X-ProofLoop-Connection") || "";
    const payload = await verifyPayload<{ uid: string; installationId: string; exp: number }>(connection, secret);
    if (!payload || payload.uid !== uid || !/^\d{1,20}$/.test(payload.installationId)) {
      return apiJson(request, { error: "Conecte novamente sua conta GitHub ao ProofLoop." }, 401);
    }
    const token = await createInstallationToken(env, payload.installationId);
    const data = await githubFetch("/installation/repositories?per_page=100", token);
    const repositories = (data.repositories || []).map((repo: any) => ({
      id: repo.id,
      name: repo.name,
      full_name: repo.full_name,
      description: repo.description || null,
      private: Boolean(repo.private),
      default_branch: repo.default_branch || "main",
      updated_at: repo.updated_at || "",
      html_url: repo.html_url || "",
    }));
    return apiJson(request, { repositories, total_count: data.total_count || repositories.length });
  } catch (error) {
    return apiJson(request, { error: safeError(error) }, 400);
  }
}
