import { expect } from "@playwright/test";

/** Build de la web con MockApi (ver playwright.config.js). */
export const WEB = "http://localhost:4174";

/** Build de la web con la API completa en local (ver server.js). */
export const BACKEND = "http://localhost:4175";

/** Desliza un dedo sobre el tablero, de `from` a `from + [dx, dy]`, en `ms`. */
export async function swipe(page, [dx, dy], ms = 0) {
  await page.evaluate(
    async ([dx, dy, ms]) => {
      const stage = document.querySelector(".stage");
      const box = stage.getBoundingClientRect();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const send = (type, left, top) =>
        stage.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 7,
            pointerType: "touch",
            clientX: left,
            clientY: top,
          }),
        );
      const steps = ms === 0 ? 1 : 8;
      send("pointerdown", x, y);
      for (let i = 1; i <= steps; i++) {
        if (ms > 0) await new Promise((done) => setTimeout(done, ms / steps));
        send("pointermove", x + (dx * i) / steps, y + (dy * i) / steps);
      }
      send("pointerup", x + dx, y + dy);
    },
    [dx, dy, ms],
  );
}

/** Empieza la partida con un toque o una tecla. */
export async function start(page, isMobile) {
  const button = page.getByRole("button", {
    name: isMobile ? "Toca para jugar" : "Pulsa cualquier tecla",
  });
  await expect(button).toBeVisible();
  if (isMobile) await button.tap();
  else await page.keyboard.press("KeyA");
  await expect(page.getByRole("button", { name: "Pausa" })).toBeEnabled();
}

/** Suelta piezas hasta el fin de la partida. */
export async function dropUntilGameOver(page, isMobile) {
  const over = page.getByRole("heading", { name: "Fin de la partida" });
  for (let i = 0; i < 60 && !(await over.isVisible()); i++) {
    if (isMobile) await swipe(page, [0, 120]);
    else await page.keyboard.press("Space");
    await page.waitForTimeout(40);
  }
  await expect(over).toBeVisible();
}

/** Firma la partida terminada y la envía. */
export async function sign(page, nickname) {
  await page.getByLabel("Firma con tu nickname").fill(nickname);
  await page.getByRole("button", { name: "Enviar" }).click();
}

/** Falla la prueba si la página registra errores, como los de la CSP. */
export function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}
