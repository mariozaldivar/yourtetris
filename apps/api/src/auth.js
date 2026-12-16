import { CognitoJwtVerifier } from "aws-jwt-verify";
import { FetchError } from "aws-jwt-verify/error";
import { Unauthorized } from "./http.js";

/**
 * Verificador de access tokens del user pool.
 * @param {object} options
 * @param {string} options.userPoolId
 * @param {string} options.clientId
 * @param {{ keys: object[] }} [options.jwks] Llaves ya conocidas, para pruebas.
 * @returns {(authorization: string) => Promise<string>} Recibe el header
 *   `Authorization` y devuelve el `sub`, o lanza `Unauthorized`.
 */
export function createTokenVerifier({ userPoolId, clientId, jwks }) {
  const verifier = CognitoJwtVerifier.create({
    userPoolId,
    clientId,
    tokenUse: "access",
  });
  if (jwks) verifier.cacheJwks(jwks);
  return async (authorization) => {
    const token = /^Bearer (\S+)$/i.exec(authorization)?.[1];
    if (!token) throw new Unauthorized();
    try {
      return (await verifier.verify(token)).sub;
    } catch (error) {
      // Sin las llaves de Cognito no se sabe si el token es válido.
      if (error instanceof FetchError) throw error;
      throw new Unauthorized();
    }
  };
}
