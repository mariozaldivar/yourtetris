import { createTokenVerifier } from "../auth.js";
import { createStartGame } from "../start-game.js";
import { repository, telemetry } from "./deps.js";

export const handler = createStartGame({
  repository,
  telemetry,
  verifyToken: createTokenVerifier({
    userPoolId: process.env.USER_POOL_ID,
    clientId: process.env.USER_POOL_CLIENT_ID,
  }),
});
