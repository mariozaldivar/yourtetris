import { createSubmitGame } from "../submit-game.js";
import { repository, telemetry } from "./deps.js";

export const handler = createSubmitGame({ repository, telemetry });
