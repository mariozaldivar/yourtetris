import { createApi } from "./api/index.js";
import { createStore } from "./storage.js";
import { mountPlay } from "./ui/play.js";

function storageIfAllowed(name) {
  try {
    return window[name];
  } catch {
    return undefined;
  }
}

const root = document.getElementById("app");
const store = createStore(storageIfAllowed("localStorage"));
const api = createApi(store, createStore(storageIfAllowed("sessionStorage")));
const path = location.pathname.replace(/\/+$/, "");
const play = path.match(/^\/s\/([\w-]+)$/);

if (play) mountPlay(root, { api, store, scoreboardId: play[1] });
else if (path === "/me") {
  const { mountCreator } = await import("./ui/creator.js");
  await mountCreator(root, { api });
} else if (path === "/auth/callback" && api.completeSignIn) {
  const { mountCallback } = await import("./ui/callback.js");
  await mountCallback(root, { api });
} else {
  const { mountHome, mountNotFound } = await import("./ui/home.js");
  if (path === "") mountHome(root, { api });
  else mountNotFound(root);
}
