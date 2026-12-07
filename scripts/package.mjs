// Builds the zip the Chrome Web Store takes, after the privacy gate passes.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync("node", [join(root, "scripts/check-privacy.mjs")], { stdio: "inherit" });

// A stable name, so /releases/latest/download/tempo-chrome.zip always works.
const zip = join(root, "dist", "tempo-chrome.zip");
mkdirSync(join(root, "dist"), { recursive: true });
rmSync(zip, { force: true });
execFileSync("zip", ["-r", "-X", "-q", zip, ".", "-x", "*.DS_Store"], { cwd: join(root, "extension") });
console.log(zip);
