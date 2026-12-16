// Sistema completo contra la API real (ver server.js). El login con Google de verdad
// se comprueba a mano en producción.
import { expect, test } from "@playwright/test";
import {
  BACKEND,
  dropUntilGameOver,
  sign,
  start,
  watchErrors,
} from "./support.js";

test.use({ baseURL: BACKEND });

const signIn = async (page, user) => {
  await page
    .context()
    .addCookies([{ name: "usuario", value: user, url: BACKEND }]);
  await page.goto("/me");
  await page.getByRole("button", { name: "Entrar con Google" }).click();
  await expect(page.getByText(user, { exact: true })).toBeVisible();
};
const create = async (page, name) => {
  await page.getByLabel("Nombre del scoreboard").fill(name);
  await page.getByRole("button", { name: "Crear" }).click();
  const link = page.getByRole("link", { name });
  await expect(link).toBeVisible();
  return link.getAttribute("href");
};
// Usuario distinto en cada prueba: todas comparten el mismo servidor.
const newUser = (name) => `${name}-${crypto.randomUUID()}`;

test("CA-01, CA-02, RF-11, RF-12: un creador comparte y un jugador anónimo entra al ranking", async ({
  page,
  browser,
  isMobile,
}) => {
  const errors = watchErrors(page);
  await signIn(page, newUser("ana"));
  expect(new URL(page.url()).pathname).toBe("/me");
  const link = await create(page, "Oficina");
  const other = await create(page, "Casa");

  const player = await browser.newContext();
  const game = await player.newPage();
  const playerErrors = watchErrors(game);
  await game.goto(link);
  await expect(game.getByRole("heading", { name: "Oficina" })).toBeVisible();
  await start(game, isMobile);
  await dropUntilGameOver(game, isMobile);
  const shown = await game.getByTestId("score").textContent();
  await sign(game, "Íñigo");
  await expect(game.getByRole("heading", { name: "Lugar 1" })).toBeVisible();
  await expect(game.getByTestId("official-score")).toHaveText(shown);
  await game.getByRole("button", { name: "Ver ranking" }).click();
  await expect(game.getByRole("row", { name: /Íñigo/ })).toContainText(shown);
  await expect(game.getByRole("dialog")).not.toContainText("null");
  await game.goto(other);
  await game.getByRole("button", { name: "Top 100" }).click();
  await expect(game.getByText("Todavía no hay partidas.")).toBeVisible();
  await player.close();

  // La sesión sobrevive a recargar, y la partida anónima no es del creador.
  await page.reload();
  await expect(page.getByText(`Mejor score: ${shown}.`)).toBeVisible();
  await expect(page.getByText(/Las partidas que juegues/)).toBeVisible();
  expect(errors).toEqual([]);
  expect(playerErrors).toEqual([]);
});

test("CA-03, CA-05, RF-14, RF-15, RF-16: historial, quitar una entrada y borrar", async ({
  page,
  isMobile,
}) => {
  await signIn(page, newUser("ana"));
  const link = await create(page, "Oficina");
  await page.goto(link);
  await start(page, isMobile);
  await dropUntilGameOver(page, isMobile);
  await sign(page, "mario");
  const score = await page.getByTestId("official-score").textContent();

  await page.goto("/me");
  await expect(page.getByText(`Tu mejor score: ${score}`)).toBeVisible();
  await page.getByRole("button", { name: "Ver ranking" }).click();
  await page
    .getByRole("button", { name: "Quitar la partida de mario" })
    .click();
  await expect(page.getByText("Todavía no hay partidas.")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar" }).click();

  await page.getByRole("button", { name: "Borrar" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Borrar scoreboard" })
    .click();
  await expect(page.getByText("Todavía no tienes scoreboards.")).toBeVisible();
  await page.goto(link);
  await expect(
    page.getByRole("heading", { name: "Scoreboard no encontrado" }),
  ).toBeVisible();
});

test("E2E-04, CA-04: otro usuario no puede ver ni tocar un scoreboard ajeno", async ({
  page,
  browser,
}) => {
  await signIn(page, newUser("ana"));
  const link = await create(page, "Oficina");
  const sid = link.split("/").at(-1);

  const context = await browser.newContext();
  const intruder = await context.newPage();
  let token;
  intruder.on("request", (request) => {
    token ??= request.headers().authorization;
  });
  await signIn(intruder, newUser("beto"));
  await expect(
    intruder.getByText("Todavía no tienes scoreboards."),
  ).toBeVisible();
  for (const [method, path, data] of [
    ["PATCH", "", { name: "Mío" }],
    ["DELETE", ""],
    ["DELETE", `/entries/${sid}`],
  ]) {
    const response = await intruder.request.fetch(
      `/api/me/scoreboards/${sid}${path}`,
      { method, data, headers: { authorization: token } },
    );
    expect(response.status()).toBe(404);
  }
  await context.close();
  await page.reload();
  await expect(page.getByRole("link", { name: "Oficina" })).toBeVisible();
});

test("E2E-07, CA-07, RNF-07: un score alterado en la página no cambia el guardado", async ({
  page,
  isMobile,
}) => {
  await signIn(page, newUser("ana"));
  await page.goto(await create(page, "Oficina"));
  await start(page, isMobile);
  await dropUntilGameOver(page, isMobile);
  const real = await page.getByTestId("score").textContent();
  await page.evaluate(() => {
    for (const element of document.querySelectorAll(
      ".final-score, [data-testid=score]",
    )) {
      element.textContent = "999999";
    }
  });
  await sign(page, "tramposo");
  await expect(page.getByTestId("official-score")).toHaveText(real);
  await page.getByRole("button", { name: "Ver ranking" }).click();
  await expect(page.getByRole("row", { name: /tramposo/ })).toContainText(real);
});

test("RF-11: cancelar el login y salir", async ({ page }) => {
  await page.goto("/me");
  await page.getByRole("button", { name: "Entrar con Google" }).click();
  await expect(
    page.getByRole("heading", { name: "No se pudo iniciar sesión" }),
  ).toBeVisible();

  await signIn(page, newUser("ana"));
  // Salir pasa por Cognito y vuelve: hay que esperar a que termine esa navegación.
  await Promise.all([
    page.waitForEvent("load"),
    page.getByRole("button", { name: "Salir" }).click(),
  ]);
  await expect(
    page.getByRole("button", { name: "Entrar con Google" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Entrar con Google" }),
  ).toBeVisible();
});
