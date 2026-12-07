// Builds the zip the Chrome Web Store takes, after the privacy gate passes.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync("node", [join(root, "scripts/check-privacy.mjs")], { stdio: "inherit" });

const { version } = JSON.parse(readFileSync(join(root, "extension/manifest.json"), "utf8"));
const zip = join(root, "dist", `tempo-chrome-${version}.zip`);
mkdirSync(join(root, "dist"), { recursive: true });
rmSync(zip, { force: true });
execFileSync("zip", ["-r", "-X", "-q", zip, ".", "-x", "*.DS_Store"], { cwd: join(root, "extension") });
console.log(zip);
