// API completa en local para las pruebas: los mismos handlers y verificación de
// tokens que en producción, con DynamoDB Local y llaves generadas en cada ejecución.
import { createSign, generateKeyPairSync } from "node:crypto";
import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { createTokenVerifier } from "../src/auth.js";
import { createCreator } from "../src/creator.js";
import { createGetScoreboard } from "../src/get-scoreboard.js";
import { createRepository } from "../src/repository.js";
import { createStartGame } from "../src/start-game.js";
import { createSubmitGame } from "../src/submit-game.js";
import { createTelemetry } from "../src/telemetry.js";

const TABLE = "yourtetris-main";
const USER_POOL_ID = "us-east-2_pruebas";
const CLIENT_ID = "cliente-de-pruebas";
const ISSUER = `https://cognito-idp.us-east-2.amazonaws.com/${USER_POOL_ID}`;

const key = (name, KeyType) => ({ AttributeName: name, KeyType });
const index = (name, Projection) => ({
  IndexName: name === "gsi1" ? "byUser" : "ranking",
  KeySchema: [key(`${name}pk`, "HASH"), key(`${name}sk`, "RANGE")],
  Projection,
});

// La misma tabla que crea infra/api.tf.
const TABLE_DEFINITION = {
  TableName: TABLE,
  BillingMode: "PAY_PER_REQUEST",
  AttributeDefinitions: [
    ...["pk", "sk", "gsi1pk", "gsi1sk", "gsi2pk"].map((AttributeName) => ({
      AttributeName,
      AttributeType: "S",
    })),
    { AttributeName: "gsi2sk", AttributeType: "N" },
  ],
  KeySchema: [key("pk", "HASH"), key("sk", "RANGE")],
  GlobalSecondaryIndexes: [
    index("gsi1", { ProjectionType: "ALL" }),
    index("gsi2", {
      ProjectionType: "INCLUDE",
      NonKeyAttributes: ["nickname", "lines", "level", "finishedAt"],
    }),
  ],
};

const base64url = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

/** Emisor de tokens con la forma de los de Cognito. */
export function createIssuer() {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const jwk = {
    ...publicKey.export({ format: "jwk" }),
    kid: "pruebas",
    use: "sig",
    alg: "RS256",
  };
  const sign = (claims) => {
    const iat = Math.floor(Date.now() / 1000);
    const content = [
      base64url({ alg: "RS256", kid: jwk.kid }),
      base64url({ iss: ISSUER, iat, exp: iat + 3600, ...claims }),
    ].join(".");
    const signature = createSign("RSA-SHA256")
      .update(content)
      .sign(privateKey, "base64url");
    return `${content}.${signature}`;
  };
  return {
    jwks: { keys: [jwk] },
    clientId: CLIENT_ID,
    accessToken: (sub, claims) =>
      sign({ sub, client_id: CLIENT_ID, token_use: "access", ...claims }),
    idToken: (sub, claims) =>
      sign({ sub, aud: CLIENT_ID, token_use: "id", ...claims }),
  };
}

const ROUTES = [
  ["GET", /^\/api\/scoreboards\/(?<sid>[^/]+)$/, "getScoreboard"],
  ["POST", /^\/api\/scoreboards\/(?<sid>[^/]+)\/games$/, "startGame"],
  ["POST", /^\/api\/games\/(?<gameId>[^/]+)\/submit$/, "submitGame"],
  [null, /^\/api\/me\/(?<proxy>.+)$/, "creator"],
];

/**
 * @param {object} options
 * @param {string} options.endpoint DynamoDB Local.
 * @param {ReturnType<typeof createIssuer>} options.issuer
 * @param {string} [options.siteUrl]
 * @param {() => number} [options.now]
 */
export async function createLocalApi({
  endpoint,
  issuer,
  siteUrl = "https://ejemplo.test",
  now = Date.now,
}) {
  const raw = new DynamoDBClient({
    endpoint,
    region: "us-east-2",
    // DynamoDB Local separa los datos por access key: cada API empieza vacía.
    credentials: {
      accessKeyId: crypto.randomUUID().replaceAll("-", ""),
      secretAccessKey: "local",
    },
  });
  await raw.send(new CreateTableCommand(TABLE_DEFINITION));
  const client = DynamoDBDocumentClient.from(raw);
  const repository = createRepository({ client, table: TABLE });
  const output = [];
  const telemetry = createTelemetry({
    write: (line) => output.push(JSON.parse(line)),
    now,
  });
  const verifyToken = createTokenVerifier({
    userPoolId: USER_POOL_ID,
    clientId: CLIENT_ID,
    jwks: issuer.jwks,
  });
  const deps = { repository, telemetry, verifyToken, siteUrl, now };
  const handlers = {
    getScoreboard: createGetScoreboard(deps),
    startGame: createStartGame(deps),
    submitGame: createSubmitGame(deps),
    creator: createCreator(deps),
  };

  // Hace lo que API Gateway: elegir la ruta, verificar el JWT de /api/me/* y armar
  // el evento 2.0.
  const handle = async ({ method, url, headers = {}, body }) => {
    const { pathname, searchParams } = new URL(url, "http://local");
    const route = ROUTES.find(
      ([verb, pattern]) =>
        (verb === null || verb === method) && pattern.test(pathname),
    );
    if (!route) return { statusCode: 404, headers: {}, body: "{}" };
    const [, pattern, name] = route;
    const requestContext = {
      requestId: "peticion-de-prueba",
      http: { method, path: pathname },
    };
    if (name === "creator") {
      try {
        const sub = await verifyToken(headers.authorization ?? "");
        requestContext.authorizer = { jwt: { claims: { sub } } };
      } catch {
        return { statusCode: 401, headers: {}, body: "{}" };
      }
    }
    return handlers[name]({
      rawPath: pathname,
      headers,
      pathParameters: { ...pattern.exec(pathname).groups },
      queryStringParameters: Object.fromEntries(searchParams),
      requestContext,
      body,
      isBase64Encoded: false,
    });
  };

  return { handle, repository, output };
}
