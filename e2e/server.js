// Entorno local completo para los e2e: el build del sitio, los handlers de la API con
// DynamoDB Local y un sustituto de Cognito. El usuario que "elige" Google sale de la
// cookie `usuario`; sin ella, el login se cancela.
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createIssuer, createLocalApi } from "../apps/api/test/local-api.js";
import { startDynamoDb } from "../scripts/dynamodb-local.js";

const PORT = 4175;
const ORIGIN = `http://localhost:${PORT}`;
const SITE = fileURLToPath(new URL("../apps/web/dist-e2e", import.meta.url));
const CSP = (
  await readFile(new URL("../infra/csp.txt", import.meta.url), "utf8")
).trim();
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
};

const { endpoint } = await startDynamoDb();
const issuer = createIssuer();
const api = await createLocalApi({ endpoint, issuer, siteUrl: ORIGIN });

const codes = new Map();
const refreshTokens = new Map();
const redirect = (location) => ({ status: 302, headers: { location } });
const reply = (status, body) => ({
  status,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

const issueTokens = (user) => ({
  access_token: issuer.accessToken(user),
  id_token: issuer.idToken(user, { name: user }),
  expires_in: 3600,
});

const cognito = {
  "GET /oauth2/authorize": ({ url, headers }) => {
    const { redirect_uri, state, code_challenge } = Object.fromEntries(
      url.searchParams,
    );
    const user = /(?:^|; )usuario=([^;]+)/.exec(headers.cookie ?? "")?.[1];
    if (!user) return redirect(`${redirect_uri}?error=access_denied`);
    const code = randomUUID();
    codes.set(code, { user, code_challenge });
    return redirect(`${redirect_uri}?code=${code}&state=${state}`);
  },
  "POST /oauth2/token": ({ body }) => {
    const params = Object.fromEntries(new URLSearchParams(body));
    if (params.grant_type === "refresh_token") {
      const user = refreshTokens.get(params.refresh_token);
      return user
        ? reply(200, issueTokens(user))
        : reply(400, { error: "invalid_grant" });
    }
    const login = codes.get(params.code);
    codes.delete(params.code);
    const challenge = createHash("sha256")
      .update(params.code_verifier ?? "")
      .digest("base64url");
    if (login?.code_challenge !== challenge) {
      return reply(400, { error: "invalid_grant" });
    }
    const refresh = randomUUID();
    refreshTokens.set(refresh, login.user);
    return reply(200, { ...issueTokens(login.user), refresh_token: refresh });
  },
  "POST /oauth2/revoke": ({ body }) => {
    refreshTokens.delete(new URLSearchParams(body).get("token"));
    return { status: 200 };
  },
  "GET /logout": ({ url }) => redirect(url.searchParams.get("logout_uri")),
};

// Igual que infra/spa-rewrite.js: una ruta sin extensión sirve la SPA.
async function serveSite({ url }) {
  const path = normalize(
    url.pathname.includes(".") ? url.pathname : "/index.html",
  );
  try {
    return {
      status: 200,
      headers: {
        "content-type": TYPES[extname(path)] ?? "application/octet-stream",
        "content-security-policy": CSP,
      },
      body: await readFile(join(SITE, path)),
    };
  } catch {
    return { status: 404 };
  }
}

createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const { method, headers } = request;
  const body = Buffer.concat(chunks).toString("utf8");
  const url = new URL(request.url, ORIGIN);
  let result;
  if (url.pathname.startsWith("/api/")) {
    const { statusCode, ...rest } = await api.handle({
      method,
      url: request.url,
      headers,
      body,
    });
    result = { status: statusCode, ...rest };
  } else {
    const route = cognito[`${method} ${url.pathname}`] ?? serveSite;
    result = await route({ url, headers, body });
  }
  response.writeHead(result.status, result.headers);
  response.end(result.body);
}).listen(PORT, "127.0.0.1", () => console.log(`Listo en ${ORIGIN}`));
