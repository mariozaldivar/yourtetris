import { createAuth } from "../auth/session.js";
import { createHttpApi } from "./http.js";
import { createMockApi, parseFault } from "./mock.js";

/**
 * @typedef {ReturnType<typeof createHttpApi>} ApiClient Métodos de la API que usa la
 *   interfaz. Rechazan con `ApiError` o `NetworkError`.
 */

/**
 * Crea el cliente de la API: la real en el build que se despliega, y la simulada en
 * `pnpm dev` y en los e2e que no necesitan backend. Vite resuelve la condición al
 * compilar y el build final no incluye `MockApi`.
 * @param {ReturnType<import("../storage.js").createStore>} store
 * @param {ReturnType<import("../storage.js").createStore>} loginStore
 * @returns {ApiClient}
 */
export function createApi(store, loginStore) {
  if (import.meta.env.MODE !== "production") {
    return createMockApi({
      store,
      origin: location.origin,
      fault: () => parseFault(location.search),
    });
  }
  return createHttpApi({
    auth: createAuth({
      authUrl: import.meta.env.VITE_AUTH_URL,
      clientId: import.meta.env.VITE_AUTH_CLIENT_ID,
      origin: location.origin,
      store,
      loginStore,
    }),
  });
}
