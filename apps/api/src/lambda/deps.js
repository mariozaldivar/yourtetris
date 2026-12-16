import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { createRepository } from "../repository.js";
import { createTelemetry } from "../telemetry.js";

/** Dependencias de producción, que se crean una vez por entorno de Lambda. */
export const repository = createRepository({
  client: DynamoDBDocumentClient.from(new DynamoDBClient()),
  table: process.env.TABLE_NAME,
});

export const telemetry = createTelemetry();
