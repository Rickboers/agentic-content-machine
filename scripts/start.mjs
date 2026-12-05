// `npm start`: run the built app without Docker, on this computer.
// Data goes to ./data unless DATA_DIR says otherwise.
//
// It also looks after updates: when you press Update in Settings, the app
// exits with code 75, and this script pulls the new version from git,
// installs, builds and starts it again. If anything fails it starts the
// version you had, so the app never stays down.
import { cpSync, existsSync } from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const UPDATE = 75;
const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

function prepare() {
  if (!existsSync(path.join(standalone, "server.js"))) {
    console.error("Build it first: npm run build");
    process.exit(1);
  }
  // The standalone server serves these from its own folder.
  cpSync(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true });
  cpSync(path.join(root, "public"), path.join(standalone, "public"), { recursive: true });
}

const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: process.env.PORT || "3000",
  // Only this computer by default. Use Tailscale or a tunnel for other devices.
  HOSTNAME: process.env.HOSTNAME_BIND || "127.0.0.1",
  DATA_DIR: path.resolve(root, process.env.DATA_DIR || "data"),
  NODE_OPTIONS: [process.env.NODE_OPTIONS, "--disable-warning=ExperimentalWarning"].filter(Boolean).join(" "),
  // Lets Settings offer the one-button update.
  ACM_SUPERVISED: existsSync(path.join(root, ".git")) ? "git" : "",
};

const step = (cmd, args) => spawnSync(cmd, args, { cwd: root, stdio: "inherit" }).status === 0;

function update() {
  console.log("\nUpdating Content Machine…");
  if (!step("git", ["pull", "--ff-only"])) return console.log("git pull failed (local changes?). Keeping this version.");
  if (!step(npm, ["install", "--no-audit", "--no-fund"])) return console.log("npm install failed. Keeping this version.");
  if (!step(npm, ["run", "build"])) {
    console.log("The build failed. Rolling the code back and keeping this version.");
    step("git", ["reset", "--hard", "HEAD@{1}"]);
    step(npm, ["install", "--no-audit", "--no-fund"]);
    step(npm, ["run", "build"]);
    return;
  }
  console.log("Updated.");
}

let child;
function run() {
  prepare();
  console.log(`Content Machine on http://localhost:${env.PORT} (data in ${env.DATA_DIR})`);
  child = spawn(process.execPath, [path.join(standalone, "server.js")], { env, stdio: "inherit" });
  child.on("exit", (code) => {
    if (code === UPDATE) {
      update();
      return run();
    }
    process.exit(code ?? 0);
  });
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child?.kill(sig));
run();
