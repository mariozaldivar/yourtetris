// Descarga DynamoDB Local la primera vez y lo ejecuta en memoria. Necesita Java 17+.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const SOURCE =
  "https://d1ni2b6xgvw0s0.cloudfront.net/v2.x/dynamodb_local_latest.tar.gz";
const CACHE = fileURLToPath(
  new URL("../node_modules/.cache/", import.meta.url),
);
const HOME = join(CACHE, "dynamodb-local");
const START_TIMEOUT_MS = 20_000;

const download = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
};

async function install() {
  if (existsSync(HOME)) return;
  const [archive, checksum] = await Promise.all([
    download(SOURCE),
    download(`${SOURCE}.sha256`),
  ]);
  const actual = createHash("sha256").update(archive).digest("hex");
  if (!checksum.toString("utf8").startsWith(actual)) {
    throw new Error("La descarga de DynamoDB Local no coincide con su sha256");
  }
  // Se prepara aparte y se renombra: una instalación a medias no cuenta.
  const partial = `${HOME}.${process.pid}`;
  mkdirSync(partial, { recursive: true });
  const file = join(partial, "archive.tar.gz");
  writeFileSync(file, archive);
  execFileSync("tar", ["xzf", file, "-C", partial]);
  rmSync(file);
  try {
    renameSync(partial, HOME);
  } catch (error) {
    rmSync(partial, { recursive: true });
    // Otro proceso lo instaló primero.
    if (!existsSync(HOME)) throw error;
  }
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/**
 * Arranca DynamoDB Local en un puerto libre.
 * @returns {Promise<{ endpoint: string, stop: () => void }>}
 */
export async function startDynamoDb() {
  await install();
  const port = await freePort();
  const child = spawn(
    "java",
    [
      "-Djava.library.path=DynamoDBLocal_lib",
      "-jar",
      "DynamoDBLocal.jar",
      "-inMemory",
      "-port",
      String(port),
    ],
    { cwd: HOME, stdio: "ignore" },
  );
  let failure = null;
  child.on("error", (error) => (failure = error));
  child.on("exit", (code) => (failure ??= new Error(`Java terminó: ${code}`)));
  const stop = () => child.kill();
  process.on("exit", stop);

  const endpoint = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (failure) throw failure;
    try {
      await fetch(endpoint);
      return { endpoint, stop };
    } catch {
      await wait(100);
    }
  }
  stop();
  throw new Error("DynamoDB Local no arrancó");
}
