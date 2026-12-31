import express from "express";
import { existsSync, readFileSync } from "node:fs";
import { createHmac, timingSafeEqual } from "node:crypto";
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
  const appCheckToken = req.headers["x-firebase-appcheck"];
  if (typeof appCheckToken === "string" && appCheckToken.length > 0 && appCheckToken.length <= 8192) {
    headers.set("X-Firebase-AppCheck", appCheckToken);
  }

  if (method === "GET") {
    const tool = String(req.query.tool || "");
    if (tool !== "ui-builder") {
      return res.status(400).json({ error: "Ferramenta inválida." });
    }
    target.searchParams.set("tool", tool);

    const deviceId = readDeviceCookie(req.headers.cookie);
    if (deviceId) headers.set("Cookie", "forge_device=" + deviceId);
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
        : "Não foi possível conectar ao serviço de processamento da TemperDevWorks.",
    });
  } finally {
    clearTimeout(timeout);
  }
}

app.get("/api/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ status: "ok", service: "tooldev-api-bridge" });
});

function getPublicRequestOrigin(req) {
  const appUrl = String(process.env.APP_URL || "").trim();
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      if (parsed.protocol === "https:") return parsed.origin;
    } catch {
      // Fall back to the current proxied request URL when APP_URL is not absolute.
    }
  }

  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const forwardedHost = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim();
  const protocol = forwardedProto === "https" ? "https" : req.protocol;
  const host = forwardedHost || req.get("host");
  return host ? protocol + "://" + host : null;
}

// GitHub App webhook endpoint. The preview URL is dynamic, so derive the
// displayed URL from the current hosted request instead of hardcoding it.
app.get("/api/webhooks/github", (req, res) => {
  const origin = getPublicRequestOrigin(req);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    service: "forgedev-github-webhook",
    status: "ready",
    configured: Boolean(process.env.GITHUB_WEBHOOK_SECRET),
    method: "POST",
    url: origin ? origin + "/api/webhooks/github" : "/api/webhooks/github",
    signature: "GitHub X-Hub-Signature-256 (HMAC SHA-256)",
  });
});

app.post(
  "/api/webhooks/github",
  express.raw({ type: ["application/json", "application/*+json"], limit: "1mb" }),
  (req, res) => {
    const secret = String(process.env.GITHUB_WEBHOOK_SECRET || "");
    if (!secret) {
      return res.status(503).json({ error: "Webhook não configurado: defina GITHUB_WEBHOOK_SECRET no ambiente do servidor." });
    }

    if (!Buffer.isBuffer(req.body)) {
      return res.status(415).json({ error: "O GitHub deve enviar o payload como application/json." });
    }

    const signature = String(req.get("x-hub-signature-256") || "");
    if (!/^sha256=[a-f0-9]{64}$/i.test(signature)) {
      return res.status(401).json({ error: "Assinatura do webhook ausente ou inválida." });
    }

    const expected = Buffer.from(
      "sha256=" + createHmac("sha256", secret).update(req.body).digest("hex"),
      "utf8"
    );
    const received = Buffer.from(signature, "utf8");
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      return res.status(401).json({ error: "Assinatura do webhook inválida." });
    }

    const event = String(req.get("x-github-event") || "").slice(0, 100);
    const delivery = String(req.get("x-github-delivery") || "").slice(0, 100);
    if (!event) return res.status(400).json({ error: "Cabeçalho x-github-event ausente." });

    // Manual ProofLoop runs do not depend on push notifications. This endpoint
    // securely acknowledges signed deliveries; event-specific automation can
    // be added later without executing repository code or starting scans.
    if (event === "ping") {
      return res.status(200).json({ ok: true, event, message: "Webhook do GitHub conectado." });
    }

    return res.status(202).json({
      ok: true,
      event,
      delivery: delivery || null,
      processed: false,
      message: "Evento recebido e validado; processamento automático não está habilitado.",
    });
  }
);

app.get("/api/usage", (req, res) => {
  void relayToCloudflare(req, res, "/api/usage", "GET");
});

app.post(
  "/api/ui-builder",
  express.json({ limit: "12mb", strict: true }),
  (req, res) => {
    void relayToCloudflare(req, res, "/api/ui-builder", "POST");
  }
);

app.all("/api/*", (_req, res) => {
  res.status(404).json({ error: "Rota de API não encontrada." });
});

const isProduction = process.env.NODE_ENV === "production";

if (isProduction) {
  const distDirectory = path.join(projectRoot, "dist");
  const redirectRules = readFileSync(path.join(distDirectory, "_redirects"), "utf8");
  const routeRedirects = new Map(
    redirectRules.split(/\r?\n/).filter(Boolean).map((rule) => {
      const [source, destination] = rule.trim().split(/\s+/);
      return [source.toLowerCase(), destination];
    })
  );
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }

    const redirectTarget = routeRedirects.get(req.path.toLowerCase());
    if (redirectTarget) {
      const queryIndex = req.url.indexOf("?");
      const queryString = queryIndex >= 0 ? req.url.slice(queryIndex) : "";
      res.redirect(301, redirectTarget + queryString);
      return;
    }

    const relativePath = req.path.replace(/^\/+|\/+$/g, "");
    if (relativePath) {
      const routeIndex = path.resolve(distDirectory, relativePath, "index.html");
      if (
        routeIndex.startsWith(path.resolve(distDirectory) + path.sep) &&
        existsSync(routeIndex)
      ) {
        res.sendFile(routeIndex);
        return;
      }
    }
    next();
  });
  app.use(express.static(distDirectory));
  app.get("*", (_req, res) => {
    res.status(404).sendFile(path.join(distDirectory, "404.html"));
  });
} else {
  const { createServer: createViteServer } = await import("vite");
  // Google AI Studio injects APP_URL and serves this preview behind a proxy
  // that does not reliably forward Vite's development WebSocket.
  // Disable HMR only in that hosted preview; local development keeps HMR.
  const isHostedPreview = Boolean(String(process.env.APP_URL || "").trim());
  const disableHmr = process.env.DISABLE_HMR === "true" || isHostedPreview;

  const vite = await createViteServer({
    configFile: path.join(projectRoot, "vite.config.ts"),
    server: {
      middlewareMode: true,
      hmr: disableHmr ? false : { server: httpServer },
      ws: disableHmr ? false : undefined,
      watch: disableHmr ? null : undefined,
    },
    appType: "spa",
  });

  if (disableHmr) {
    console.log("Vite HMR/WebSocket disabled for hosted preview.");
  }
  const { getRouteByPath } = await vite.ssrLoadModule("/src/utils/seoRoutes.ts");
  app.use((req, res, next) => {
    if (
      req.method !== "GET" ||
      getRouteByPath(req.path) ||
      req.path.startsWith("/@") ||
      req.path.startsWith("/src/") ||
      /\.[a-z0-9]+$/i.test(req.path)
    ) {
      next();
      return;
    }
    res.status(404).sendFile(path.join(projectRoot, "public", "404.html"));
  });
  app.use(vite.middlewares);
}

const port = Number(process.env.PORT || 3000);
httpServer.listen(port, "0.0.0.0", () => {
  console.log("TemperDevWorks server listening on port " + port);
});

function shutdown() {
  httpServer.close(() => process.exit(0));
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
