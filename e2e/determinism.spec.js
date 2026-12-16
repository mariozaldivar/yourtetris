// E2E-06 (CA-06, RNF-03, RNF-11): el navegador da el mismo resultado que Node.
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const GAMES = new URL("../fixtures/games/", import.meta.url);

for (const name of readdirSync(GAMES)) {
  test(`E2E-06, RNF-03: ${name}`, async ({ page }) => {
    const game = JSON.parse(readFileSync(new URL(name, GAMES), "utf8"));
    await page.goto("/packages/game-logic/harness/");
    const actual = await page.evaluate(
      async ({ seed, log, ticks, wanted }) => {
        const { replay } = await import("/packages/game-logic/src/index.js");
        const { snapshotsAt } =
          await import("/packages/game-logic/harness/snapshot.js");
        return {
          replay: replay(seed, log, ticks),
          checkpoints: snapshotsAt({ seed, log, ticks }, wanted),
        };
      },
      { ...game, wanted: game.checkpoints.map(({ tick }) => tick) },
    );
    expect(actual).toEqual({
      replay: { ok: true, ...game.result, ticks: game.ticks, gameOver: true },
      checkpoints: game.checkpoints,
    });
  });
}
