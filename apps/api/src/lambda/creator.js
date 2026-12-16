import { createCreator } from "../creator.js";
import { repository, telemetry } from "./deps.js";

export const handler = createCreator({
  repository,
  telemetry,
  siteUrl: process.env.SITE_URL,
});
