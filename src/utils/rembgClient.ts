const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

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
    let message = "O servidor não conseguiu remover o fundo.";
    try {
      const payload = await response.json() as { error?: unknown };
      if (typeof payload.error === "string" && payload.error.trim()) {
        message = payload.error;
      }
    } catch {
      // Keep the safe generic message when the server does not return JSON.
    }
    throw new Error(message);
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("image/png")) {
    throw new Error("O serviço rembg retornou um formato inesperado em vez de PNG.");
  }

  const result = await response.blob();
  if (result.size === 0) {
    throw new Error("O serviço retornou um arquivo vazio.");
  }

  return result;
}
