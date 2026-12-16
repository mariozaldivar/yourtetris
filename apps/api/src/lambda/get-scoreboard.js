import { createGetScoreboard } from "../get-scoreboard.js";
import { repository, telemetry } from "./deps.js";

export const handler = createGetScoreboard({ repository, telemetry });
