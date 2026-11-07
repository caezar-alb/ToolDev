import express from "express";
import { createServer as createHttpServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = express();
const httpServer = createHttpServer(app);

app.disable("x-powered-by");

const pagesApiOrigin = process.env.TOOLDEV_PAGES_API_ORIGIN || "https://tooldev-35l.pages.dev";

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

app.get("/api/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ status: "ok", service: "tooldev-api-bridge" });
});

app.get("/api/usage", (req, res) => {
  void relayToCloudflare(req, res, "/api/usage", "GET");
});

app.get("/api/remove-background", (req, res) => {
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
