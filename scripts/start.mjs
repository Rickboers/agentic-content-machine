// `npm start`: run the built app without Docker, on this computer.
// Data goes to ./data unless DATA_DIR says otherwise.
import { cpSync, existsSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("Build it first: npm run build");
  process.exit(1);
}
// The standalone server serves these from its own folder.
cpSync(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true });
cpSync(path.join(root, "public"), path.join(standalone, "public"), { recursive: true });

const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: process.env.PORT || "3000",
  // Only this computer by default. Use Tailscale or a tunnel for other devices.
  HOSTNAME: process.env.HOSTNAME_BIND || "127.0.0.1",
  DATA_DIR: path.resolve(root, process.env.DATA_DIR || "data"),
  NODE_OPTIONS: [process.env.NODE_OPTIONS, "--disable-warning=ExperimentalWarning"].filter(Boolean).join(" "),
};
console.log(`Content Machine on http://localhost:${env.PORT} (data in ${env.DATA_DIR})`);
const child = spawn(process.execPath, [path.join(standalone, "server.js")], { env, stdio: "inherit" });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
