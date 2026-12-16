import { ApiError, NetworkError } from "../api/errors.js";

const REFRESH_KEY = "yt.refresh";
const LOGIN_KEY = "yt.login";
// Renueva el token un poco antes de que caduque.
const MARGIN_MS = 60_000;

const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const randomText = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

// Lee los datos de un token sin verificarlo: llega directo de Cognito por HTTPS y
// solo se usa para mostrar el nombre. Quien verifica es la API.
function readClaims(token) {
  const [, payload] = token.split(".");
  const text = atob(payload.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * Sesión del creador con Cognito: authorization code con PKCE. El access token vive
 * solo en memoria y el refresh token en `localStorage`.
 * @param {object} options
 * @param {string} options.authUrl Dominio de Cognito, con protocolo.
 * @param {string} options.clientId
 * @param {string} options.origin Origen del sitio.
 * @param {ReturnType<import("../storage.js").createStore>} options.store
 * @param {ReturnType<import("../storage.js").createStore>} options.loginStore Almacén
 *   de la pestaña, para lo que dura el viaje a Google.
 * @param {typeof fetch} [options.fetch]
 * @param {(url: string) => void} [options.navigate]
 * @param {() => number} [options.now]
 */
export function createAuth({
  authUrl,
  clientId,
  origin,
  store,
  loginStore,
  fetch = (...args) => globalThis.fetch(...args),
  navigate = (url) => location.assign(url),
  now = Date.now,
}) {
  const redirectUri = `${origin}/auth/callback`;
  let tokens = null;
  let refreshing = null;

  const post = async (path, params) => {
    try {
      return await fetch(`${authUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: clientId, ...params }),
      });
    } catch {
      throw new NetworkError();
    }
  };

  const requestTokens = async (params) => {
    const response = await post("/oauth2/token", params);
    if (!response.ok) throw new ApiError(response.status);
    const body = await response.json();
    const { sub, name, email } = readClaims(body.id_token);
    tokens = {
      access: body.access_token,
      expiresAt: now() + body.expires_in * 1000,
      user: { userId: sub, name: name ?? email ?? "Tu cuenta" },
    };
    if (body.refresh_token) store.set(REFRESH_KEY, body.refresh_token);
  };

  const refresh = async () => {
    try {
      await requestTokens({
        grant_type: "refresh_token",
        refresh_token: store.get(REFRESH_KEY, null),
      });
    } catch (error) {
      // Cognito ya no acepta el refresh token: la sesión terminó.
      if (error.status !== 400) throw error;
      tokens = null;
      store.set(REFRESH_KEY, null);
    }
  };

  // Tokens vigentes, o `null` si no hay sesión.
  const current = async () => {
    if (tokens && tokens.expiresAt - MARGIN_MS > now()) return tokens;
    if (!store.get(REFRESH_KEY, null)) return null;
    refreshing ??= refresh().finally(() => (refreshing = null));
    await refreshing;
    return tokens;
  };

  return {
    /** @returns {Promise<string|null>} */
    accessToken: async () => (await current())?.access ?? null,

    /** @returns {Promise<{ userId: string, name: string } | null>} */
    getUser: async () => (await current())?.user ?? null,

    /** Lleva al login de Google. */
    async signIn() {
      const state = randomText();
      const verifier = randomText();
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(verifier),
      );
      loginStore.set(LOGIN_KEY, { state, verifier });
      const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        identity_provider: "Google",
        scope: "openid email profile",
        state,
        code_challenge: base64url(new Uint8Array(digest)),
        code_challenge_method: "S256",
      });
      navigate(`${authUrl}/oauth2/authorize?${params}`);
    },

    /**
     * Termina el login con los parámetros que Cognito agrega al volver.
     * @param {string} search
     */
    async completeSignIn(search) {
      const params = new URLSearchParams(search);
      const login = loginStore.get(LOGIN_KEY, null);
      loginStore.set(LOGIN_KEY, null);
      const code = params.get("code");
      if (!code || !login || params.get("state") !== login.state) {
        throw new Error("El login no se completó");
      }
      await requestTokens({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: login.verifier,
      });
    },

    /** Cierra la sesión aquí y en Cognito. */
    async signOut() {
      const token = store.get(REFRESH_KEY, null);
      tokens = null;
      store.set(REFRESH_KEY, null);
      // Si falla, la sesión local ya se cerró y el token caduca solo.
      if (token) await post("/oauth2/revoke", { token }).catch(() => {});
      const params = new URLSearchParams({
        client_id: clientId,
        logout_uri: `${origin}/me`,
      });
      navigate(`${authUrl}/logout?${params}`);
    },
  };
}
