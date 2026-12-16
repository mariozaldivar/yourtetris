/**
 * Lee y guarda JSON en `localStorage`. Si el navegador no lo permite (modo privado,
 * cuota llena), el juego sigue: los datos solo duran lo que dure la página.
 * @param {Storage|undefined} backend
 */
export function createStore(backend) {
  const memory = new Map();
  return {
    /**
     * @param {string} key
     * @param {*} fallback Valor si la llave no existe o no se puede leer.
     */
    get(key, fallback) {
      if (memory.has(key)) return structuredClone(memory.get(key));
      try {
        const text = backend?.getItem(key);
        return text == null ? fallback : JSON.parse(text);
      } catch {
        return fallback;
      }
    },
    /**
     * @param {string} key
     * @param {*} value
     */
    set(key, value) {
      try {
        if (!backend) throw new Error("sin almacenamiento");
        backend.setItem(key, JSON.stringify(value));
        memory.delete(key);
      } catch {
        memory.set(key, structuredClone(value));
      }
    },
  };
}
