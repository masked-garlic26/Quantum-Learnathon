// The one Node program. Everything on 127.0.0.1 only.
//
//   http://127.0.0.1:4273   the app (npm run demo) and its /api
//   https://127.0.0.1:8543  the bank's website
//   https://127.0.0.1:8544  the wiretap, passing visitors through to the bank
//
// In development, Vite (5273) passes /api here. Scenes 1 to 6 never need it:
// if anything here fails, the bank screen says so in one sentence.

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RELOCK_GROUPS } from "../src/core/scan.mjs";
import { NEW_TLS, OLD_TLS, bankKeys, ensureBank, groupFiles, relockFile, relockWebsite, resetBank, scan, websiteLock } from "./bank-server.mjs";
import { BANK, ROOT } from "./make-bank.mjs";
import { readArStatus } from "./ar-server.mjs";
import { BANK_PORT, HOST, TAP_PORT, startLive, supportsNewLock } from "./live.mjs";

export const APP_PORT = 4273;
const DIST = path.join(ROOT, "dist");

/** One clear sentence for the bank screen, or null when all is well. */
let problem = null;
let live = null;
let keys = null;

async function startBank() {
  const [major] = process.versions.node.split(".").map(Number);
  if (major < 22 || !supportsNewLock()) {
    problem = `This Node (${process.versions.node}, OpenSSL ${process.versions.openssl}) is too old for the new lock. Install the current LTS from nodejs.org.`;
    return;
  }
  try {
    await ensureBank();
    resetBank();
    keys = bankKeys();
  } catch (e) {
    problem = `The sample bank could not be made: ${e.message}`;
    return;
  }
  try {
    live = await startLive({
      key: fs.readFileSync(path.join(BANK, "keys", "website-key.pem")),
      cert: fs.readFileSync(path.join(BANK, "original", "website", "certificate.pem")),
      lock: OLD_TLS,
      copies: path.join(BANK, "collected"),
    });
  } catch (e) {
    const port = e.port ?? (String(e.message).includes(String(TAP_PORT)) ? TAP_PORT : BANK_PORT);
    problem =
      e.code === "EADDRINUSE"
        ? `Port ${port} is busy, so the sample bank can't start. Close whatever is using it, then restart.`
        : `The sample bank's website could not start: ${e.message}`;
  }
}

// ---------------- the API ----------------

function json(res, code, body) {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve) => {
    let s = "";
    req.on("data", (d) => (s += d));
    req.on("end", () => {
      try {
        resolve(s ? JSON.parse(s) : {});
      } catch {
        resolve({});
      }
    });
  });
}

/** Wraps a handler: an error becomes one clear sentence. */
const guard = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    json(res, 500, { error: String(e.message ?? e) });
  }
};

const api = {
  // V11: the AR gallery's address, if npm run ar is running and reachable (read from its local status port)
  "GET /api/ar-status": async (req, res) => json(res, 200, await readArStatus()),
  "GET /api/status": (req, res) => json(res, 200, { ok: !problem, problem, lock: live?.lock() ?? null }),

  "GET /api/scan": guard((req, res) => {
    if (problem) return json(res, 503, { error: problem });
    json(res, 200, { ...scan(), at: new Date().toISOString() });
  }),

  "POST /api/relock": guard(async (req, res) => {
    if (problem) return json(res, 503, { error: problem });
    const { group } = await readBody(req);
    if (!RELOCK_GROUPS.includes(group)) return json(res, 400, { error: `Not a group the app may relock: ${group}` });
    let results;
    if (group === "website/settings.json") {
      // The live website first, then its settings file. The wiretap will tell.
      live.setLock(NEW_TLS);
      results = [relockWebsite()];
    } else {
      results = groupFiles(group).map((f) => relockFile(f, keys));
    }
    // The new state comes from the scanner, not from the button.
    json(res, 200, { group, results, ...scan(), at: new Date().toISOString() });
  }),

  "POST /api/reset": guard((req, res) => {
    if (problem) return json(res, 503, { error: problem });
    resetBank();
    live.setLock(websiteLock() === NEW_TLS ? NEW_TLS : OLD_TLS);
    live.resetStats();
    json(res, 200, { ok: true });
  }),

  // The Collector's copies, read from the real files in bank/collected/.
  "GET /api/copies": guard((req, res) => {
    if (problem) return json(res, 503, { error: problem });
    const s = live.stats();
    json(res, 200, { total: s.visits, byCategory: s.byCategory, ...live.copies() });
  }),

  // Server-sent events, one per visit: { id, lock, group, category, bytes, at }.
  "GET /api/live": (req, res) => {
    if (problem) return json(res, 503, { error: problem });
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    res.write(": the wiretap is listening\n\n");
    const stop = live.onVisit((v) => res.write(`data: ${JSON.stringify(v)}\n\n`));
    const ping = setInterval(() => res.write(": ping\n\n"), 15000);
    // Closing the page closes the stream, which also stops the visitors.
    req.on("close", () => {
      clearInterval(ping);
      stop();
    });
  },
};

// ---------------- the built app (npm run demo) ----------------

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".md": "text/markdown" };

function serveApp(req, res) {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  let file = path.join(DIST, url);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html");
  if (!fs.existsSync(file)) {
    res.writeHead(404, { "content-type": "text/plain" });
    return res.end("The app isn't built. Run npm run demo.");
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

export async function startServer({ open = false } = {}) {
  await startBank();
  if (problem) console.log(problem);
  const server = http.createServer((req, res) => {
    const route = api[`${req.method} ${(req.url ?? "").split("?")[0]}`];
    if (route) return route(req, res);
    if ((req.url ?? "").startsWith("/api/")) return json(res, 404, { error: "No such endpoint" });
    serveApp(req, res);
  });
  await new Promise((resolve, reject) => {
    server.once("error", (e) => {
      if (e.code === "EADDRINUSE") console.log(`Port ${APP_PORT} is busy. Relock may already be running: open http://${HOST}:${APP_PORT}`);
      reject(e);
    });
    server.listen(APP_PORT, HOST, resolve);
  });
  // The bank (8543) and the wiretap (8544) run in the background; nobody needs to open them.
  console.log(`Open Relock: http://${HOST}:${APP_PORT}`);
  if (open) {
    const url = `http://${HOST}:${APP_PORT}`;
    const [cmd, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : [process.platform === "darwin" ? "open" : "xdg-open", [url]];
    spawn(cmd, args, { detached: true, stdio: "ignore" }).unref();
  }
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer({ open: process.argv.includes("--open") }).catch(() => process.exit(1));
}
