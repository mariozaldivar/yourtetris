import { startDynamoDb } from "../../../scripts/dynamodb-local.js";

/** Arranca DynamoDB Local para las pruebas de la API. */
export default async function setup({ provide }) {
  const { endpoint, stop } = await startDynamoDb();
  provide("dynamoEndpoint", endpoint);
  return stop;
}
