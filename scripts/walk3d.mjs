// V11: a headless Film and Drive run of one scene, in Chrome or Edge, with no extra packages.
//
//   npm run build
//   node scripts/walk3d.mjs --scene 3 --mode drive --size 1366x768 --out docs/evidence/v11
//   node scripts/walk3d.mjs --scene 3 --mode film
//
// Serves dist/ on a free port (and passes /api to 127.0.0.1:4273 if --api is given),
// opens the app, jumps to the scene, walks every step (Drive: right arrow; Film: waits
// each step), and screenshots each step. Prints a JSON report: steps seen, console
// errors and exceptions, requests outside 127.0.0.1, frame rate and whether the scene
// used the 3D stage. Exit code 1 if there were errors.
//
// Frame rates in headless Chrome use software WebGL (SwiftShader): far lower than on
// the presenting laptop. Record those numbers from a real browser (window.__relockStage.fps()).

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]?.startsWith("--") || all[i + 1] === undefined ? "1" : all[i + 1]]] : acc), []),
);
const scene = Number(args.scene ?? 1);
const mode = args.mode === "film" ? "film" : "drive";
const [W, H] = String(args.size ?? "1366x768").split("x").map(Number);
const outDir = args.out ? path.resolve(ROOT, args.out) : null;
const query = args.query ? `?${args.query}` : "";
const maxSteps = Number(args.max ?? 40);

const BROWSERS = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const browserPath = BROWSERS.find((p) => fs.existsSync(p));
if (!browserPath) {
  console.error("No Chrome or Edge found. Set CHROME to its path.");
  process.exit(2);
}

const DIST = path.join(ROOT, "dist");
if (!fs.existsSync(path.join(DIST, "index.html"))) {
  console.error("No dist/: run npm run build first.");
  process.exit(2);
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".glb": "model/gltf-binary", ".usdz": "model/vnd.usdz+zip", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api") && args.api) {
    const p = http.request({ host: "127.0.0.1", port: 4273, path: req.url, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    p.on("error", () => (res.writeHead(502), res.end()));
    req.pipe(p);
    return;
  }
  let file = path.join(DIST, decodeURIComponent(url.pathname));
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html");
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const appPort = server.address().port;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "relock-walk-"));
const debugPort = 9300 + Math.floor(Math.random() * 600);
const chrome = spawn(
  browserPath,
  [
    "--headless=new",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profile}`,
    `--window-size=${W},${H}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--autoplay-policy=no-user-gesture-required",
    "about:blank",
  ],
  { stdio: "ignore" },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) {
  await sleep(250);
  try {
    const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    target = list.find((t) => t.type === "page");
  } catch {}
}
if (!target) {
  console.error("The browser did not start.");
  chrome.kill();
  process.exit(2);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let nextId = 1;
const pending = new Map();
const report = { scene, mode, size: `${W}x${H}`, steps: [], errors: [], outside: [], fps: [], used3D: false, screenshots: [] };
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === "Runtime.exceptionThrown") report.errors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text);
  else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") report.errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  else if (m.method === "Network.requestWillBeSent") {
    const u = m.params.request.url;
    if (!/^(data:|blob:|about:|http:\/\/127\.0\.0\.1|https:\/\/127\.0\.0\.1|ws:\/\/127\.0\.0\.1)/.test(u)) report.outside.push(u);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const key = async (k, code = k) => {
  const vk = { ArrowRight: 39, ArrowLeft: 37 }[k] ?? k.toUpperCase().charCodeAt(0);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};
const shot = async (name) => {
  if (!outDir) return;
  const r = await send("Page.captureScreenshot", { format: "png" });
  if (!r.result?.data) return;
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, name);
  fs.writeFileSync(file, Buffer.from(r.result.data, "base64"));
  report.screenshots.push(path.relative(ROOT, file).replaceAll("\\", "/"));
};
const film = () => evaluate("JSON.stringify(window.__relockFilm ?? null)").then((s) => JSON.parse(s ?? "null"));
const sample = async () => {
  const f = await evaluate("window.__relockStage && !window.__relockStage.disposed ? window.__relockStage.fps() : null");
  if (typeof f === "number" && f > 0) {
    report.fps.push(Math.round(f));
    report.used3D = true;
  }
};

await send("Runtime.enable");
await send("Network.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `http://127.0.0.1:${appPort}/${query}` });
await sleep(2500);

const tag = `scene${scene}-${mode}-${W}x${H}`;
if (scene === 0) {
  // --scene 0: the landing only
  await sleep(2500);
  await sample();
  await shot(`landing-${W}x${H}.png`);
  report.steps.push({ step: 0, of: 1, caption: null, mode: "landing" });
  report.ok = report.errors.length === 0 && report.outside.length === 0;
  console.log(JSON.stringify(report, null, 2));
  ws.close();
  chrome.kill();
  server.close();
  process.exit(report.ok ? 0 : 1);
}
if (mode === "film") {
  await key("p"); // start the film from the landing
  await sleep(600);
}
await key(String(scene), `Digit${scene}`);
await sleep(1500);

let prev = null;
for (let i = 0; i < maxSteps; i++) {
  const f = await film();
  if (!f || f.mark !== scene) break;
  const id = `${f.sceneId}:${f.step}`;
  if (id === prev) {
    if (mode === "drive") break; // the arrow did nothing: last step
  } else {
    report.steps.push({ step: f.step, of: f.steps, caption: f.caption, mode: f.mode });
    await sleep(mode === "film" ? 1200 : 1800);
    await sample();
    await shot(`${tag}-step${String(f.step).padStart(2, "0")}.png`);
    prev = id;
  }
  if (mode === "drive") {
    await key("ArrowRight");
    await sleep(500);
  } else {
    await sleep(1000);
  }
}

report.ok = report.errors.length === 0 && report.outside.length === 0 && report.steps.length > 0;
console.log(JSON.stringify(report, null, 2));
ws.close();
chrome.kill();
server.close();
try {
  fs.rmSync(profile, { recursive: true, force: true });
} catch {}
process.exit(report.ok ? 0 : 1);
