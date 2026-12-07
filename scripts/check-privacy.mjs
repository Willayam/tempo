import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../extension/", import.meta.url));
const allowedTypes = new Set([".json", ".js", ".html", ".css", ".svg", ".png"]);
const forbiddenKeys = [
  "host_permissions", "optional_permissions", "optional_host_permissions", "background",
  "web_accessible_resources", "externally_connectable", "update_url", "content_security_policy",
];
const forbiddenText = [
  [/\bfetch\s*\(/, "fetch()"],
  ...["XMLHttpRequest", "WebSocket", "EventSource", "sendBeacon", "importScripts"]
    .map((name) => [new RegExp(`\\b${name}\\b`), name]),
  [/\beval\s*\(/, "eval()"],
  [/\bnew\s+Function\b/, "new Function"],
  [/\bstorage\s*\.\s*sync\b/, "storage.sync"],
  [/https?:\/\//i, "an HTTP URL"],
  [/<link\b[^>]*\bhref\s*=\s*["']?\s*(?:[a-z][a-z0-9+.-]*:)?\/\//i, "a remote link"],
  [/@import\b/i, "CSS @import"],
  [/\burl\s*\(\s*["']?\s*(?:https?:)?\/\//i, "a remote CSS URL"],
  [/\b(?:src|srcset|href|action)\s*=\s*["']?\s*\/\//i, "a protocol-relative URL"],
];

function violation(file, reason) {
  console.error(`${file}: ${reason}`);
  process.exitCode = 1;
}

async function checkFiles(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const file = relative(root, path);
    if (entry.isDirectory()) {
      await checkFiles(path);
      continue;
    }
    const type = extname(entry.name);
    if (!entry.isFile() || !allowedTypes.has(type)) {
      violation(file, "unexpected file type");
      continue;
    }
    if (type === ".png") continue;
    const source = (await readFile(path, "utf8"))
      .replace(/http:\/\/www\.w3\.org\/2000\/svg(?=["'\s]|$)/g, "");
    for (const [pattern, name] of forbiddenText) {
      if (pattern.test(source)) violation(file, `contains ${name}`);
    }
  }
}

try {
  const manifest = JSON.parse(await readFile(join(root, "manifest.json"), "utf8"));
  if (manifest.manifest_version !== 3) violation("manifest.json", "manifest_version must be 3");
  if (JSON.stringify(manifest.permissions) !== '["storage"]') {
    violation("manifest.json", 'permissions must be ["storage"]');
  }
  for (const key of forbiddenKeys) {
    if (Object.hasOwn(manifest, key)) violation("manifest.json", `contains forbidden key ${key}`);
  }
} catch (error) {
  violation("manifest.json", error.message);
}

await checkFiles(root);
if (!process.exitCode) console.log("privacy check passed");
