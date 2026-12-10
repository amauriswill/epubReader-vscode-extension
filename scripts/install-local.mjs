import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const rootDir = path.resolve(import.meta.dirname, "..");
const extDir = path.join(rootDir, "packages", "vscode-epub-reader");
const pkg = JSON.parse(fs.readFileSync(path.join(extDir, "package.json"), "utf8"));
const vsixFile = `${pkg.name}-${pkg.version}.vsix`;

function quoteWin(arg) {
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

function run(cmd, args, cwd = rootDir) {
  const safeArgs = process.platform === "win32" ? args.map(quoteWin) : args;
  execFileSync(cmd, safeArgs, { cwd, stdio: "inherit", shell: process.platform === "win32" });
}

function getStorageJsonPath() {
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Code", "User", "globalStorage", "storage.json");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "Code", "User", "globalStorage", "storage.json");
  }
  return path.join(os.homedir(), ".config", "Code", "User", "globalStorage", "storage.json");
}

function getCustomProfileNames() {
  const storagePath = getStorageJsonPath();
  if (!fs.existsSync(storagePath)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(storagePath, "utf8"));
    return (data.userDataProfiles || [])
      .filter((p) => p?.name && !String(p.location || "").startsWith("builtin/"))
      .map((p) => String(p.name));
  } catch {
    return [];
  }
}

run("npm", ["run", "build"]);
run("npx", ["--yes", "@vscode/vsce", "package", "--no-dependencies"], extDir);

run("code", ["--install-extension", vsixFile, "--force"], extDir);
for (const profile of getCustomProfileNames()) {
  run("code", ["--install-extension", vsixFile, "--profile", profile, "--force"], extDir);
}
