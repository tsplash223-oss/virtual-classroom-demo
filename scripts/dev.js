import { spawn } from "node:child_process";

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const children = [
  spawn(npmCommand, ["--prefix", "backend", "run", "dev"], {
    stdio: "inherit",
  }),
  spawn(npmCommand, ["--prefix", "frontend", "run", "dev"], {
    stdio: "inherit",
  }),
];

let stopping = false;

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => child.kill());
  process.exitCode = exitCode;
}

children.forEach((child) => {
  child.on("error", (error) => {
    console.error("Unable to start development service:", error.message);
    stop(1);
  });

  child.on("exit", (code, signal) => {
    if (!stopping && code !== 0) {
      console.error(`Development service stopped (${signal || code}).`);
      stop(code || 1);
    }
  });
});

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
