import { createApi } from "./api/index.js";
import { createStore } from "./storage.js";
import { mountPlay } from "./ui/play.js";

function localStorageIfAllowed() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const root = document.getElementById("app");
const store = createStore(localStorageIfAllowed());
const api = createApi(store);
const path = location.pathname.replace(/\/+$/, "");
const play = path.match(/^\/s\/([\w-]+)$/);

if (play) mountPlay(root, { api, store, scoreboardId: play[1] });
else if (path === "/me") {
  const { mountCreator } = await import("./ui/creator.js");
  await mountCreator(root, { api });
} else {
  const { mountHome, mountNotFound } = await import("./ui/home.js");
  if (path === "") mountHome(root);
  else mountNotFound(root);
}
