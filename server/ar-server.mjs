// V11 section 5: the AR gallery server. Opt-in, separate from the demo:
//
//   npm run ar
//
// Serves ONLY public/ar/ (the gallery page and the model files) over HTTPS on
// the laptop's local network address (e.g. https://192.168.137.1:4443/), with a
// certificate made on this laptop. Nothing else: no bank, no wiretap, no API.
// It also answers GET /status on 127.0.0.1:4274 (this laptop only), which the
// app's /api/ar-status reads to draw the QR code. The status says "reachable"
// only after this server has fetched its own gallery over the network address.

import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const AR_DIR = path.join(ROOT, "public", "ar");
export const AR_PORT = 4443;
export const AR_STATUS_PORT = 4274;
const CERT_DIR = path.join(ROOT, ".ar-cert");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".glb": "model/gltf-binary",
  ".usdz": "model/vnd.usdz+zip",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

/** The file a request may get, or null (404). Only files inside public/ar/, never a folder, never a dotfile. */
export function arFile(urlPath, dir = AR_DIR) {
  let p;
  try {
    p = decodeURIComponent(String(urlPath ?? "/").split("?")[0].split("#")[0]);
  } catch {
    return null;
  }
  if (p.includes("\0") || p.includes("\\")) return null;
  if (p === "/" || p === "") p = "/index.html";
  const file = path.resolve(dir, "." + path.posix.normalize("/" + p));
  const base = path.resolve(dir) + path.sep;
  if (!file.startsWith(base)) return null;
  if (path.relative(dir, file).split(path.sep).some((s) => s.startsWith("."))) return null;
  if (!TYPES[path.extname(file)]) return null;
  try {
    if (!fs.statSync(file).isFile()) return null;
  } catch {
    return null;
  }
  return file;
}

/** The request handler: GET and HEAD for gallery files, 404 for everything else. */
export function arHandler(dir = AR_DIR) {
  return (req, res) => {
    const file = req.method === "GET" || req.method === "HEAD" ? arFile(req.url, dir) : null;
    if (!file) {
      res.writeHead(404, { "content-type": "text/plain" });
      return res.end("Not found");
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)],
      "cache-control": "no-cache",
      "x-content-type-options": "nosniff",
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  };
}

/** The laptop's local network IPv4 addresses (hotspot first: Windows' Mobile Hotspot is 192.168.137.1). */
export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) out.push(a.address);
  const rank = (ip) => (ip.startsWith("192.168.137.") ? 0 : ip.startsWith("192.168.") ? 1 : ip.startsWith("172.") ? 2 : ip.startsWith("10.") ? 3 : 4);
  return out.sort((a, b) => rank(a) - rank(b));
}

async function certificateFor(ip) {
  fs.mkdirSync(CERT_DIR, { recursive: true });
  const keyFile = path.join(CERT_DIR, "ar-key.pem"), certFile = path.join(CERT_DIR, "ar-cert.pem"), ipFile = path.join(CERT_DIR, "ip.txt");
  if (fs.existsSync(keyFile) && fs.existsSync(certFile) && fs.existsSync(ipFile) && fs.readFileSync(ipFile, "utf8") === ip) {
    return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) };
  }
  const { generate } = await import("selfsigned");
  const c = await generate([{ name: "commonName", value: ip }, { name: "organizationName", value: "Relock AR gallery (local)" }], {
    keySize: 2048,
    algorithm: "sha256",
    days: 30,
    extensions: [{ name: "subjectAltName", altNames: [{ type: 7, ip }] }],
  });
  fs.writeFileSync(keyFile, c.private);
  fs.writeFileSync(certFile, c.cert);
  fs.writeFileSync(ipFile, ip);
  return { key: c.private, cert: c.cert };
}

export async function startArServer({ ip = process.env.RELOCK_AR_IP ?? lanAddresses()[0], port = AR_PORT, statusPort = AR_STATUS_PORT, dir = AR_DIR, log = console.log } = {}) {
  if (!ip) throw new Error("No local network address. Turn on the laptop's hotspot (or join a Wi-Fi network), then run npm run ar again.");
  if (!fs.existsSync(path.join(dir, "index.html"))) throw new Error("No AR gallery in public/ar/. Run npm run ar:export first.");
  const { key, cert } = await certificateFor(ip);
  const server = https.createServer({ key, cert }, arHandler(dir));
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, ip, resolve);
  });
  const url = `https://${ip}:${port}/`;
  const status = { on: true, url, reachable: false, checkedAt: null };

  const check = () =>
    new Promise((resolve) => {
      const req = https.get(url, { rejectUnauthorized: false, timeout: 3000 }, (r) => {
        r.resume();
        resolve(r.statusCode === 200);
      });
      req.on("error", () => resolve(false));
      req.on("timeout", () => (req.destroy(), resolve(false)));
    });
  const recheck = async () => {
    status.reachable = await check();
    status.checkedAt = new Date().toISOString();
  };
  await recheck();
  const timer = setInterval(recheck, 10_000);
  timer.unref?.();

  // status on this laptop only
  const statusServer = http.createServer((req, res) => {
    if (req.method === "GET" && (req.url ?? "").split("?")[0] === "/status") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      return res.end(JSON.stringify(status));
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve, reject) => {
    statusServer.once("error", reject);
    statusServer.listen(statusPort, "127.0.0.1", resolve);
  });

  log("");
  log("Relock AR gallery (opt-in). Serving only public/ar/ on your local network:");
  log(`  ${url}`);
  log("Phones: join this laptop's hotspot, scan the QR code on the last screen, accept the certificate once.");
  log("The demo itself stays on 127.0.0.1. Press Ctrl+C to stop.");
  log("");

  return {
    url,
    status,
    server,
    statusServer,
    close: () => {
      clearInterval(timer);
      server.close();
      statusServer.close();
    },
  };
}

/** What the app shows: the AR server's status, or off. Used by GET /api/ar-status on the demo server. */
export function readArStatus(statusPort = AR_STATUS_PORT) {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port: statusPort, path: "/status", timeout: 800 }, (r) => {
      let body = "";
      r.on("data", (c) => (body += c));
      r.on("end", () => {
        try {
          const s = JSON.parse(body);
          resolve(s && s.on && typeof s.url === "string" ? { on: true, url: s.url, reachable: !!s.reachable } : { on: false });
        } catch {
          resolve({ on: false });
        }
      });
    });
    req.on("error", () => resolve({ on: false }));
    req.on("timeout", () => (req.destroy(), resolve({ on: false })));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startArServer().catch((e) => {
    console.error(String(e.message ?? e));
    process.exit(1);
  });
}
