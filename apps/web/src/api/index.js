import { createMockApi, parseFault } from "./mock.js";

/**
 * @typedef {ReturnType<typeof createMockApi>} ApiClient Métodos de la API que usa la
 *   interfaz. Rechazan con `ApiError` o `NetworkError`.
 */

/**
 * Crea el cliente de la API.
 * @param {ReturnType<import("../storage.js").createStore>} store
 * @returns {ApiClient}
 */
export function createApi(store) {
  return createMockApi({
    store,
    origin: location.origin,
    fault: () => parseFault(location.search),
  });
}
