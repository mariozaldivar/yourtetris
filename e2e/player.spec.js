// Flujo del jugador contra MockApi (docs/fases/fase-1-pruebas.md, sección 8).
import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import {
  WEB,
  dropUntilGameOver,
  sign,
  start,
  swipe,
  watchErrors,
} from "./support.js";

test.use({ baseURL: WEB });

test("E2E-02, CA-02, RF-01, RF-07, RF-08: jugar, firmar y aparecer en el ranking", async ({
  page,
  isMobile,
}) => {
  const errors = watchErrors(page);
  await page.goto("/s/demo");
  await expect(page.getByRole("heading", { name: "Demo" })).toBeVisible();
  await start(page, isMobile);
  await dropUntilGameOver(page, isMobile);
  const shown = await page.getByTestId("score").textContent();
  await sign(page, "Íñigo");

  await expect(page.getByRole("heading", { name: "Lugar 1" })).toBeVisible();
  await expect(page.getByTestId("official-score")).toHaveText(shown);
  await page.getByRole("button", { name: "Ver ranking" }).click();
  const row = page.getByRole("row", { name: /Íñigo/ });
  await expect(row).toContainText(shown);
  await page.getByRole("button", { name: "Cerrar" }).click();

  // RF-08: otra partida con un solo toque, y el nickname se propone (RF-07).
  await page.getByRole("button", { name: "Jugar de nuevo" }).click();
  await expect(page.getByRole("button", { name: "Pausa" })).toBeEnabled();
  await dropUntilGameOver(page, isMobile);
  await expect(page.getByLabel("Firma con tu nickname")).toHaveValue("Íñigo");
  expect(errors).toEqual([]);
});

test("RF-01: un scoreboard que no existe muestra un mensaje", async ({
  page,
}) => {
  await page.goto("/s/00000000-0000-4000-8000-000000000000");
  await expect(
    page.getByRole("heading", { name: "Scoreboard no encontrado" }),
  ).toBeVisible();
});

test("RF-07: un nickname no válido no se envía", async ({ page, isMobile }) => {
  await page.goto("/s/demo");
  await start(page, isMobile);
  await dropUntilGameOver(page, isMobile);
  await sign(page, "mario!");
  await expect(page.getByRole("alert")).toContainText("Usa de 1 a 16 letras");
  await expect(page.getByLabel("Firma con tu nickname")).toBeVisible();
});

test("RF-07: una firma ofensiva no se envía", async ({ page, isMobile }) => {
  await page.goto("/s/demo");
  await start(page, isMobile);
  await dropUntilGameOver(page, isMobile);
  await sign(page, "n1gg4");
  await expect(page.getByRole("alert")).toHaveText(
    "Ese nickname no está permitido. Elige otro.",
  );
  await expect(
    page.getByRole("heading", { name: "Fin de la partida" }),
  ).toBeVisible();
});

test("E2E-08, CA-10: una partida que termina por gravedad se acepta", async ({
  page,
}) => {
  test.slow();
  // Adelanta el reloj del navegador: la partida real dura unos dos minutos.
  await page.clock.install();
  await page.goto("/s/demo");
  await page.getByRole("button", { name: /jugar|tecla/ }).click();
  const over = page.getByRole("heading", { name: "Fin de la partida" });
  for (let i = 0; i < 40 && !(await over.isVisible()); i++) {
    await page.clock.runFor(10_000);
  }
  await expect(over).toBeVisible();
  await page.clock.runFor(1000);
  await sign(page, "mario");
  await expect(page.getByRole("heading", { name: "Lugar 1" })).toBeVisible();
});

test("E2E-09, CA-15, RF-09, RNF-04: sin red se guarda y se envía después", async ({
  page,
  isMobile,
}) => {
  await page.goto("/s/demo?mock=offline");
  await start(page, isMobile);
  await dropUntilGameOver(page, isMobile);
  await sign(page, "mario");
  await expect(
    page.getByRole("heading", { name: "Partida guardada" }),
  ).toBeVisible();

  await page.goto("/s/demo");
  await expect(page.getByRole("status")).toContainText(
    "Se envió tu partida pendiente",
  );
  await page.getByRole("button", { name: "Top 100" }).click();
  await expect(page.getByRole("row", { name: /mario/ })).toBeVisible();
});

test("RF-09: una entrega rechazada se informa y no se reintenta", async ({
  page,
  isMobile,
}) => {
  await page.goto("/s/demo?mock=410");
  await start(page, isMobile);
  await dropUntilGameOver(page, isMobile);
  await sign(page, "mario");
  await expect(
    page.getByRole("heading", { name: "La partida no se registró" }),
  ).toBeVisible();
  await expect(page.getByText(/La partida caducó/)).toBeVisible();
});

test("E2E-10, RF-05, RF-06: HUD y pausa", async ({ page, isMobile }) => {
  await page.goto("/s/demo");
  await start(page, isMobile);
  for (const name of ["Puntos", "Nivel", "Líneas", "Guardada", "Siguientes"]) {
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  }
  const board = page.getByTestId("board");
  const pixels = () => board.evaluate((canvas) => canvas.toDataURL());
  // Un tablero sin dibujar y uno en pausa son iguales: espera a la primera pieza.
  await expect(page.getByTestId("score")).toHaveText("0");
  await page.waitForTimeout(200);
  const playing = await pixels();

  await page.getByRole("button", { name: "Pausa" }).click();
  await expect(page.getByRole("heading", { name: "Pausa" })).toBeVisible();
  await expect.poll(pixels).not.toBe(playing);
  const paused = await pixels();
  await page.waitForTimeout(1500);
  expect(await pixels()).toBe(paused);

  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Pausa" })).toBeHidden();

  // Perder el foco también pausa.
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.getByRole("heading", { name: "Pausa" })).toBeVisible();
});

test("RF-04: cambiar una tecla se guarda", async ({ page, isMobile }) => {
  test.skip(isMobile, "Solo con teclado");
  await page.goto("/s/demo");
  await page.getByRole("button", { name: "Controles" }).click();
  const key = page.getByRole("button", {
    name: "Cambiar tecla: Caída directa",
  });
  await key.click();
  await page.keyboard.press("KeyQ");
  await expect(key).toHaveText("Q");
  await page.reload();
  await start(page, isMobile);
  await page.keyboard.press("KeyQ");
  await expect(page.getByTestId("score")).not.toHaveText("0");
});

test("E2E-11, CA-20, RF-18, RNF-13: partida completa con gestos", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Solo en móvil");
  await page.goto("/s/demo");
  await start(page, isMobile);
  const board = page.getByTestId("board");
  const pixels = () => board.evaluate((canvas) => canvas.toDataURL());
  for (const gesture of [
    [60, 0, 120],
    [-60, 0, 120],
    [0, -80, 120],
  ]) {
    const before = await pixels();
    await swipe(page, gesture.slice(0, 2), gesture[2]);
    await expect.poll(pixels).not.toBe(before);
  }
  // Soft drop: suma menos de los 2 puntos por celda de un hard drop.
  await swipe(page, [0, 60], 400);
  await expect(page.getByTestId("score")).not.toHaveText("0");
  await dropUntilGameOver(page, isMobile);
  await expect(page.getByLabel("Firma con tu nickname")).not.toBeFocused();

  const layout = await page.evaluate(() => ({
    scrolls:
      document.documentElement.scrollHeight > innerHeight ||
      document.documentElement.scrollWidth > innerWidth,
    zoom: visualViewport.scale,
    touchAction: getComputedStyle(document.querySelector(".stage")).touchAction,
  }));
  expect(layout).toEqual({ scrolls: false, zoom: 1, touchAction: "none" });
});

test("E2E-12, CA-20, RNF-12: menos de 150 KB de JavaScript inicial", async ({
  page,
}) => {
  const scripts = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") scripts.push(response);
  });
  await page.goto("/s/demo");
  await expect(page.getByRole("button", { name: /jugar|tecla/ })).toBeVisible();
  const sizes = await Promise.all(
    scripts.map(async (script) => gzipSync(await script.body()).length),
  );
  expect(sizes.length).toBeGreaterThan(0);
  expect(sizes.reduce((a, b) => a + b)).toBeLessThan(150_000);
});

test("E2E-12, CA-20, RNF-12: tablero listo en menos de 2 s en 4G", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Simular la red necesita CDP");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto("/s/demo");
  const lcp = await page.evaluate(
    () =>
      new Promise((resolve) => {
        new PerformanceObserver((list) =>
          resolve(list.getEntries().at(-1).startTime),
        ).observe({ type: "largest-contentful-paint", buffered: true });
      }),
  );
  expect(lcp).toBeLessThan(2000);
});
