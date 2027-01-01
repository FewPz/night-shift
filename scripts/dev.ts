// Starts the whole project: database, migrations, then all three apps.
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

const root = join(import.meta.dir, "..");
const envFile = join(root, ".env");

// Adds what .env.example has and .env lacks, and never touches a value that is already set.
const example = parseEnv(await Bun.file(join(root, ".env.example")).text());
const fileEnv = existsSync(envFile) ? parseEnv(await Bun.file(envFile).text()) : {};
const missing = Object.entries(example)
  .filter(([key]) => !fileEnv[key])
  .map(([key, value]) => {
    // Google and Discord give out theirs themselves. Nothing that is made up here would work.
    const isOurSecret = key.endsWith("_SECRET") && !key.endsWith("_CLIENT_SECRET");
    return [key, isOurSecret && !value ? randomBytes(32).toString("hex") : value] as const;
  })
  // A blank line at the end of the file would win over one that somebody fills in further up.
  .filter(([, value]) => value);
if (missing.length > 0) {
  appendFileSync(envFile, `\n${missing.map(([key, value]) => `${key}=${value}`).join("\n")}\n`);
  console.log(`[dev] added to .env: ${missing.map(([key]) => key).join(", ")}`);
}

// Real environment variables win over the file, as with Bun's own .env loading.
const env: Record<string, string | undefined> = {
  ...fileEnv,
  ...Object.fromEntries(missing),
  ...process.env,
};

async function runStep(label: string, cmd: string[]): Promise<void> {
  console.log(`[dev] ${label}`);
  const step = Bun.spawn(cmd, { cwd: root, env, stdio: ["ignore", "inherit", "inherit"] });
  if ((await step.exited) !== 0) {
    console.error(`[dev] failed: ${label}`);
    process.exit(1);
  }
}

// The web process never needs server-only values, so it does not receive them.
function withoutServerSecrets(source: typeof env): typeof env {
  return Object.fromEntries(
    Object.entries(source).filter(([key]) => key !== "DATABASE_URL" && !key.endsWith("_SECRET")),
  );
}

await runStep("starting PostgreSQL", ["docker", "compose", "up", "-d", "--wait", "postgres"]);
await runStep("applying migrations", ["bun", "run", "db:migrate"]);

const apps = [
  { name: "api", env },
  { name: "game-server", env },
  { name: "web", env: withoutServerSecrets(env) },
].map((app) => ({
  name: app.name,
  process: Bun.spawn(["bun", "run", "dev"], {
    cwd: join(root, "apps", app.name),
    env: app.env,
    stdio: ["ignore", "inherit", "inherit"],
  }),
}));

let stopping = false;
async function stop(exitCode: number): Promise<never> {
  if (!stopping) {
    stopping = true;
    for (const app of apps) {
      if (app.process.exitCode !== null) continue;
      if (process.platform === "win32") {
        // Windows does not forward a kill to grandchildren such as Vite.
        Bun.spawnSync(["taskkill", "/PID", String(app.process.pid), "/T", "/F"]);
      } else {
        app.process.kill("SIGTERM");
      }
    }
    await Promise.all(apps.map((app) => app.process.exited));
  }
  process.exit(exitCode);
}

process.on("SIGINT", () => void stop(0));
process.on("SIGTERM", () => void stop(0));

const firstExit = await Promise.race(
  apps.map(async (app) => ({ name: app.name, code: await app.process.exited })),
);
if (!stopping) {
  console.error(`[dev] ${firstExit.name} exited with code ${firstExit.code}, stopping the rest`);
  await stop(1);
}
