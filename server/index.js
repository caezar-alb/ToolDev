import express from "express";
import { createServer as createHttpServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = express();
const httpServer = createHttpServer(app);

app.disable("x-powered-by");

const pagesApiOrigin = process.env.TOOLDEV_PAGES_API_ORIGIN || "https://tooldev-35l.pages.dev";
const rembgModeOverride = String(process.env.TOOLDEV_REMBG_MODE || "").trim().toLowerCase();

function useDirectRembgService() {
  if (rembgModeOverride === "direct") return true;
  if (rembgModeOverride === "cloudflare") return false;
  // AI Studio's preview runs the Node server in development. Production keeps
  // using the Pages Function unless direct mode is explicitly requested.
  return process.env.NODE_ENV !== "production";
}

function getRembgServiceConfig() {
  const missing = [];
  const rawUrl = String(process.env.REMBG_SERVICE_URL || "").trim();
  const token = String(process.env.REMBG_SERVICE_TOKEN || "").trim();
  let baseUrl = null;

  if (!rawUrl) {
    missing.push("REMBG_SERVICE_URL");
  } else {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
        throw new Error("INVALID_URL");
      }
      parsed.pathname = "/";
      parsed.search = "";
      parsed.hash = "";
      baseUrl = parsed;
    } catch {
      missing.push("REMBG_SERVICE_URL (precisa ser uma URL HTTPS válida)");
    }
  }

  if (token.length < 32) missing.push("REMBG_SERVICE_TOKEN");
  return { baseUrl, token, missing };
}

function requestHasSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;

  try {
    const originUrl = new URL(origin);
    const forwardedHost = String(req.headers["x-forwarded-host"] || "")
      .split(",")[0]
      .trim();
    const requestHost = forwardedHost || req.headers.host || "";
    return originUrl.host.toLowerCase() === requestHost.toLowerCase();
  } catch {
    return false;
  }
}

function readDeviceCookie(cookieHeader) {
  const match = String(cookieHeader || "").match(
    /(?:^|;\s*)forge_device=([A-Za-z0-9_-]{16,80})(?:;|$)/
  );
  return match ? match[1] : null;
}

async function relayToCloudflare(req, res, pathname, method) {
  if (!requestHasSameOrigin(req)) {
    return res.status(403).json({ error: "Origem não autorizada." });
  }

  let target;
  try {
    target = new URL(pathname, pagesApiOrigin);
    if (target.protocol !== "https:") throw new Error("HTTPS_REQUIRED");
  } catch {
    return res.status(500).json({ error: "A configuração do serviço de IA é inválida." });
  }

  const headers = new Headers({ Accept: "application/json" });
  const authorization = req.headers.authorization;
  if (typeof authorization === "string" && /^Bearer\s+\S+$/i.test(authorization)) {
    headers.set("Authorization", authorization);
  }

  if (method === "GET") {
    if (pathname === "/api/remove-background") {
      const deviceId = readDeviceCookie(req.headers.cookie);
      if (deviceId) headers.set("Cookie", "forge_device=" + deviceId);
    } else {
      const tool = String(req.query.tool || "");
      if (tool !== "ui-builder" && tool !== "error-explainer" && tool !== "background-removal") {
        return res.status(400).json({ error: "Ferramenta inválida." });
      }
      target.searchParams.set("tool", tool);

      const deviceId = readDeviceCookie(req.headers.cookie);
      if (deviceId) headers.set("Cookie", "forge_device=" + deviceId);
    }
  } else {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);
  req.once("aborted", () => controller.abort());
  res.once("close", () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const upstream = await fetch(target, {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(req.body ?? {}) : undefined,
      signal: controller.signal,
    });

    const responseBody = await upstream.text();
    const contentType = upstream.headers.get("content-type");
    const setCookie = upstream.headers.get("set-cookie");

    res.status(upstream.status);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", contentType || "application/json; charset=utf-8");
    if (setCookie) res.setHeader("Set-Cookie", setCookie);

    return res.send(responseBody);
  } catch (error) {
    if (req.aborted || res.destroyed) return;
    const timedOut = controller.signal.aborted;
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? "O serviço de processamento demorou demais para responder. Tente novamente."
        : "Não foi possível conectar ao serviço de processamento do ToolDev.",
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function relayBinaryToCloudflare(req, res) {
  if (!requestHasSameOrigin(req)) {
    return res.status(403).json({ error: "Origem não autorizada." });
  }

  const contentType = String(req.headers["content-type"] || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!["image/png", "image/jpeg", "image/webp"].includes(contentType)) {
    return res.status(415).json({ error: "Envie uma imagem PNG, JPG ou WebP." });
  }

  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: "O arquivo enviado está vazio." });
  }

  let target;
  try {
    target = new URL("/api/remove-background", pagesApiOrigin);
    if (target.protocol !== "https:") throw new Error("HTTPS_REQUIRED");
    const refine = String(req.query.refine || "0") === "1";
    target.searchParams.set("refine", refine ? "1" : "0");
  } catch {
    return res.status(500).json({ error: "A configuração do serviço rembg é inválida." });
  }

  const headers = new Headers({
    Accept: "image/png, application/json",
    "Content-Type": contentType,
  });
  const deviceId = readDeviceCookie(req.headers.cookie);
  if (deviceId) headers.set("Cookie", "forge_device=" + deviceId);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 160000);
  req.once("aborted", () => controller.abort());
  res.once("close", () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const upstream = await fetch(target, {
      method: "POST",
      headers,
      body: req.body,
      signal: controller.signal,
    });

    const responseBody = Buffer.from(await upstream.arrayBuffer());
    const contentTypeHeader = upstream.headers.get("content-type");
    const setCookie = upstream.headers.get("set-cookie");

    res.status(upstream.status);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", contentTypeHeader || "application/json; charset=utf-8");

    const quotaLimit = upstream.headers.get("x-tooldev-quota-limit");
    const quotaRemaining = upstream.headers.get("x-tooldev-quota-remaining");
    if (quotaLimit) res.setHeader("X-ToolDev-Quota-Limit", quotaLimit);
    if (quotaRemaining) res.setHeader("X-ToolDev-Quota-Remaining", quotaRemaining);
    if (setCookie) res.setHeader("Set-Cookie", setCookie);

    return res.send(responseBody);
  } catch (error) {
    if (req.aborted || res.destroyed) return;
    const timedOut = controller.signal.aborted;
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? "O processamento rembg demorou demais para responder."
        : "Não foi possível conectar ao serviço rembg do ToolDev.",
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function readDirectRembgHealth(req, res) {
  if (!requestHasSameOrigin(req)) {
    return res.status(403).json({ error: "Origem não autorizada." });
  }

  const config = getRembgServiceConfig();
  if (config.missing.length) {
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      service: "tooldev-rembg",
      environment: "google-ai-studio",
      mode: "direct-test",
      ready: false,
      missing: config.missing,
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const healthUrl = new URL("/health", config.baseUrl);
    const upstream = await fetch(healthUrl, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!upstream.ok) {
      throw new Error("O serviço rembg respondeu HTTP " + upstream.status + ".");
    }

    const contentType = (upstream.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("application/json")) {
      throw new Error("O endereço configurado não retornou o diagnóstico JSON do rembg.");
    }
    const upstreamHealth = await upstream.json();

    res.setHeader("Cache-Control", "no-store");
    return res.json({
      service: "tooldev-rembg",
      environment: "google-ai-studio",
      mode: "direct-test",
      ready: true,
      model: typeof upstreamHealth.model === "string" ? upstreamHealth.model : undefined,
      model_loaded: upstreamHealth.model_loaded === true,
      testOnly: true,
      quota: "A prévia não usa o limite persistente do D1.",
    });
  } catch (error) {
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      service: "tooldev-rembg",
      environment: "google-ai-studio",
      mode: "direct-test",
      ready: false,
      missing: [],
      detail: controller.signal.aborted
        ? "A verificação do serviço rembg excedeu 8 segundos."
        : error instanceof Error
          ? error.message
          : "Não foi possível alcançar o serviço rembg.",
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function relayBinaryToDirectRembg(req, res) {
  if (!requestHasSameOrigin(req)) {
    return res.status(403).json({ error: "Origem não autorizada." });
  }

  const config = getRembgServiceConfig();
  if (config.missing.length) {
    return res.status(503).json({
      error: "O modo de teste do Google AI Studio ainda não está configurado. Adicione REMBG_SERVICE_URL e REMBG_SERVICE_TOKEN em Settings > Secrets.",
      missing: config.missing,
    });
  }

  const contentType = String(req.headers["content-type"] || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!["image/png", "image/jpeg", "image/webp"].includes(contentType)) {
    return res.status(415).json({ error: "Envie uma imagem PNG, JPG ou WebP." });
  }

  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: "O arquivo enviado está vazio." });
  }
  if (req.body.length > 12 * 1024 * 1024) {
    return res.status(413).json({ error: "A imagem ultrapassa o limite de 12 MB." });
  }

  const target = new URL("/remove-background", config.baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180000);
  req.once("aborted", () => controller.abort());
  res.once("close", () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const upstream = await fetch(target, {
      method: "POST",
      headers: {
        Accept: "image/png, application/json",
        "Content-Type": contentType,
        "X-RemBG-Token": config.token,
        "X-RemBG-Refine": String(req.query.refine || "0") === "1" ? "1" : "0",
      },
      body: req.body,
      signal: controller.signal,
    });

    if (!upstream.ok) {
      let message = "O motor rembg não conseguiu processar a imagem.";
      try {
        const payload = await upstream.json();
        const candidate = typeof payload.error === "string"
          ? payload.error
          : typeof payload.detail === "string"
            ? payload.detail
            : "";
        if (candidate) message = candidate.slice(0, 500);
      } catch {
        // Do not return raw HTML or an unstructured upstream body.
      }
      const status = upstream.status >= 500 ? 502 : upstream.status;
      return res.status(status).json({ error: message });
    }

    const upstreamType = (upstream.headers.get("content-type") || "").toLowerCase();
    if (!upstreamType.includes("image/png")) {
      return res.status(502).json({
        error: "O serviço rembg respondeu, mas não retornou um PNG. Verifique o serviço Python.",
      });
    }

    const output = Buffer.from(await upstream.arrayBuffer());
    if (!output.length) {
      return res.status(502).json({ error: "O serviço rembg retornou um PNG vazio." });
    }

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-ToolDev-Test-Mode", "true");
    return res.status(200).send(output);
  } catch (error) {
    if (req.aborted || res.destroyed) return;
    const timedOut = controller.signal.aborted;
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? "O processamento rembg excedeu 180 segundos."
        : "Não foi possível conectar ao serviço rembg de teste. Verifique a URL e se o container está ativo.",
    });
  } finally {
    clearTimeout(timeout);
  }
}

app.get("/api/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ status: "ok", service: "tooldev-api-bridge" });
});

app.get("/api/usage", (req, res) => {
  void relayToCloudflare(req, res, "/api/usage", "GET");
});

app.get("/api/remove-background", (req, res) => {
  if (useDirectRembgService()) {
    void readDirectRembgHealth(req, res);
    return;
  }
  void relayToCloudflare(req, res, "/api/remove-background", "GET");
});

app.post(
  "/api/ui-builder",
  express.json({ limit: "12mb", strict: true }),
  (req, res) => {
    void relayToCloudflare(req, res, "/api/ui-builder", "POST");
  }
);

app.post(
  "/api/ai",
  express.json({ limit: "64kb", strict: true }),
  (req, res) => {
    void relayToCloudflare(req, res, "/api/ai", "POST");
  }
);

app.post(
  "/api/remove-background",
  express.raw({
    type: ["image/png", "image/jpeg", "image/webp"],
    limit: "12mb",
  }),
  (req, res) => {
    if (useDirectRembgService()) {
      void relayBinaryToDirectRembg(req, res);
      return;
    }
    void relayBinaryToCloudflare(req, res);
  }
);

app.all("/api/*", (_req, res) => {
  res.status(404).json({ error: "Rota de API não encontrada." });
});

const isProduction = process.env.NODE_ENV === "production";

if (isProduction) {
  const distDirectory = path.join(projectRoot, "dist");
  app.use(express.static(distDirectory, { index: false }));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(distDirectory, "index.html"));
  });
} else {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    configFile: path.join(projectRoot, "vite.config.ts"),
    server: {
      middlewareMode: true,
      hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
    },
    appType: "spa",
  });
  app.use(vite.middlewares);
}

const port = Number(process.env.PORT || 3000);
httpServer.listen(port, "0.0.0.0", () => {
  console.log("ToolDev server listening on port " + port);
});

function shutdown() {
  httpServer.close(() => process.exit(0));
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
