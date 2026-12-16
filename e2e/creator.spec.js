// Flujo del creador contra MockApi. El login real con Google llega en la fase 4.
import { expect, test } from "@playwright/test";
import { WEB, dropUntilGameOver, sign, start, watchErrors } from "./support.js";

test.use({ baseURL: WEB });

const signIn = async (page) => {
  await page.goto("/me");
  await page
    .getByRole("button", { name: "Entrar con la sesión de prueba" })
    .click();
};
const create = async (page, name) => {
  await page.getByLabel("Nombre del scoreboard").fill(name);
  await page.getByRole("button", { name: "Crear" }).click();
  await expect(page.getByRole("link", { name })).toBeVisible();
};

test("E2E-01, CA-01, RF-12: crear un scoreboard y copiar su enlace", async ({
  page,
}) => {
  // El permiso del portapapeles depende del navegador: se sustituye.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => (window.copied = text) },
    });
  });
  const errors = watchErrors(page);
  await signIn(page);
  await create(page, "Oficina <b>1</b>");
  await page.getByRole("button", { name: "Copiar enlace" }).click();
  await expect(
    page.getByRole("button", { name: "Enlace copiado" }),
  ).toBeVisible();
  const copied = await page.evaluate(() => window.copied);
  expect(copied).toMatch(/^http:\/\/localhost:4174\/s\/[0-9a-f-]{36}$/);
  await page.goto(copied);
  await expect(
    page.getByRole("heading", { name: "Oficina <b>1</b>" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("E2E-03, E2E-05, CA-03, CA-05: administrar el ranking y ver el historial", async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await create(page, "Oficina");
  const link = await page
    .getByRole("link", { name: "Oficina" })
    .getAttribute("href");

  await page.goto(link);
  await start(page, isMobile);
  await dropUntilGameOver(page, isMobile);
  await sign(page, "mario");
  const score = await page.getByTestId("official-score").textContent();

  await page.goto("/me");
  await expect(page.getByText(`Tu mejor score: ${score}`)).toBeVisible();
  await expect(page.getByText(`Mejor score: ${score}.`)).toBeVisible();

  await page.getByRole("button", { name: "Renombrar" }).click();
  await page.getByRole("dialog").getByLabel("Nombre").fill("Casa");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("link", { name: "Casa" })).toBeVisible();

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

// Necesitan el backend: se activan en la fase 4.
test.fixme("E2E-04, CA-04: otro usuario no puede ver ni tocar un scoreboard ajeno", () => {});
test.fixme("E2E-07, CA-07, RNF-07: un score alterado en la página no cambia el guardado", () => {});
