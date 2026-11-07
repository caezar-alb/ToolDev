const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

type ServiceHealth = {
  service?: string;
  ready?: boolean;
  missing?: string[];
  environment?: string;
  detail?: string;
};

async function readErrorMessage(response: Response): Promise<string> {
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  const body = await response.text();

  if (contentType.includes("application/json")) {
    try {
      const payload = JSON.parse(body) as { error?: unknown; detail?: unknown };
      const message = typeof payload.error === "string"
        ? payload.error
        : typeof payload.detail === "string"
          ? payload.detail
          : "";
      if (message.trim()) return message.trim();
    } catch {
      // Fall through to the safe status-based message.
    }
  }

  if (contentType.includes("text/html") || /^\s*<!doctype html|^\s*<html/i.test(body)) {
    return [
      "O endpoint /api/remove-background retornou uma página HTML em vez de uma resposta da API.",
      "A função Cloudflare Pages pode não estar presente na implantação consultada, ou o servidor local pode estar apontando para outro projeto.",
      "Verifique TOOLDEV_PAGES_API_ORIGIN e confirme se functions/api/remove-background.ts foi publicado.",
    ].join(" ");
  }

  const preview = body.trim().slice(0, 240);
  if (preview) {
    return "O servidor respondeu com HTTP " + response.status + " (" +
      (contentType || "tipo desconhecido") + "): " + preview;
  }

  return "O servidor respondeu com HTTP " + response.status +
    ", sem uma mensagem de erro legível.";
}

async function diagnoseUnexpectedResponse(contentType: string): Promise<string> {
  try {
    const response = await fetch("/api/remove-background", {
      method: "GET",
      headers: { Accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    });

    const healthType = (response.headers.get("content-type") || "").toLowerCase();
    if (!healthType.includes("application/json")) {
      return [
        "O processamento retornou " + (contentType || "um tipo de conteúdo desconhecido") + ", não PNG.",
        "A verificação da rota também retornou " + (healthType || "um tipo de conteúdo desconhecido") +
          " (HTTP " + response.status + ").",
        "Isso indica que a função /api/remove-background não está sendo alcançada na implantação configurada.",
      ].join(" ");
    }

    const health = await response.json() as ServiceHealth;
    if (health.ready === false) {
      const missing = Array.isArray(health.missing) ? health.missing : [];
      if (missing.length > 0) {
        return [
          "A função Cloudflare foi encontrada, mas o serviço rembg ainda não está configurado.",
          "Configurações ausentes: " + missing.join(", ") + ".",
          health.environment === "google-ai-studio"
            ? "Adicione essas chaves em Settings > Secrets do Google AI Studio e reinicie a prévia."
            : "Configure essas variáveis no ambiente do Cloudflare Pages e publique novamente.",
        ].join(" ");
      }
      return health.environment === "google-ai-studio"
        ? "O servidor de teste do Google AI Studio está ativo, mas não conseguiu alcançar o serviço Python rembg. " + (health.detail || "Confira a URL configurada.")
        : "A função Cloudflare foi encontrada, mas o serviço rembg ainda não está pronto. Confira a configuração do Pages.";
    }

    return [
      "O processamento retornou " + (contentType || "um tipo de conteúdo desconhecido") + ", não PNG.",
      "A rota de diagnóstico respondeu, mas o serviço não devolveu uma imagem. Confira os logs do serviço Python.",
    ].join(" ");
  } catch {
    return [
      "O serviço retornou " + (contentType || "um tipo de conteúdo desconhecido") + ", não PNG.",
      "Não foi possível consultar o diagnóstico da rota /api/remove-background.",
    ].join(" ");
  }
}

export async function removeBackgroundWithRembg(
  file: File,
  refineDetails = true,
  signal?: AbortSignal
): Promise<Blob> {
  if (!ACCEPTED_TYPES.has(file.type)) {
    throw new Error("Formato não suportado. Use PNG, JPG ou WebP.");
  }

  if (file.size === 0) {
    throw new Error("O arquivo está vazio.");
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("A imagem ultrapassa o limite de 12 MB.");
  }

  const query = new URLSearchParams({ refine: refineDetails ? "1" : "0" });
  let response: Response;

  try {
    response = await fetch("/api/remove-background?" + query.toString(), {
      method: "POST",
      headers: {
        "Content-Type": file.type,
        Accept: "image/png, application/json",
      },
      body: file,
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(
      "Não foi possível conectar ao serviço rembg. Confira se o serviço de processamento está configurado."
    );
  }

  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("image/png")) {
    throw new Error(await diagnoseUnexpectedResponse(contentType));
  }

  const result = await response.blob();
  if (result.size === 0) {
    throw new Error("O serviço retornou um arquivo vazio.");
  }

  const signature = new Uint8Array(await result.slice(0, 8).arrayBuffer());
  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!pngSignature.every((byte, index) => signature[index] === byte)) {
    throw new Error("O servidor informou image/png, mas o conteúdo recebido não é um PNG válido.");
  }

  return result;
}
