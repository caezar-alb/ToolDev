export type AiToolId = "ui-builder" | "error-explainer";

export interface AiUsageSnapshot {
  limit: number;
  used: number;
  remaining: number;
  resetAt: string | null;
}

const STORAGE_KEY = "forgedev_anonymous_device_v1";

function createDeviceId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  const values = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(values);
  } else {
    for (let index = 0; index < values.length; index += 1) {
      values[index] = Math.floor(Math.random() * 256);
    }
  }

  return Array.from(values)
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

export function getAnonymousClientId(): string {
  if (typeof window === "undefined") {
    return "server-render-placeholder";
  }

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && /^[A-Za-z0-9_-]{16,80}$/.test(saved)) {
      return saved;
    }

    const created = createDeviceId();
    window.localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return createDeviceId();
  }
}

export async function getToolUsage(tool: AiToolId): Promise<AiUsageSnapshot> {
  const clientId = getAnonymousClientId();
  const query = new URLSearchParams({ tool, clientId });
  const response = await fetch("/api/usage?" + query.toString(), {
    method: "GET",
    cache: "no-store",
  });

  const data = (await response.json()) as {
    usage?: AiUsageSnapshot;
    error?: string;
  };

  if (!response.ok || !data.usage) {
    throw new Error(data.error || "Não foi possível consultar seus usos restantes.");
  }

  return data.usage;
}

export function formatUsageReset(resetAt: string | null): string {
  if (!resetAt) return "O período de 24 horas começa no primeiro uso.";
  const date = new Date(resetAt);

  if (Number.isNaN(date.getTime())) {
    return "Seu limite será renovado após 24 horas.";
  }

  return "Renova em " + date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
