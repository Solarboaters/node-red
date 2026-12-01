// SPDX-License-Identifier: Apache-2.0
const fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    headless: true,
  });
  try {
    const results = [];
    for (const state of ["node", "settings", "search", "palette", "opening"]) {
      const page = await browser.newPage();
      await page.goto(
        process.env.NODE_RED_URL ||
          fs.readFileSync(__dirname + "/url.txt", "utf8"),
      );
      await page.waitForFunction(
        () => window.RED && RED.actions && RED.nodes.getType("inject"),
      );
      const notice = page.getByRole("button", {
        name: "No, do not enable notifications",
      });
      try {
        await notice.waitFor({ state: "visible", timeout: 1500 });
        await notice.click();
      } catch (e) {
        if (e.name !== "TimeoutError") throw e;
      }
      await page.evaluate((state) => {
        if (state === "node") {
          RED.nodes.import([
            {
              id: "test-inject",
              type: "inject",
              z: RED.workspaces.active(),
              x: 100,
              y: 100,
              wires: [[]],
            },
          ]);
          RED.editor.edit(RED.nodes.node("test-inject"));
        }
        if (state === "settings") RED.userSettings.show("env");
        if (state === "search") RED.search.show("inject");
        if (state === "palette" || state === "opening")
          RED.userSettings.show("palette");
      }, state);
      if (state !== "opening") await page.waitForTimeout(400);
      await page.evaluate(() =>
        RED.actions.invoke("core:manage-palette", {
          view: "install",
          filter: '"node-red-node-random"',
        }),
      );
      await page.waitForTimeout(700);
      const r = await page.evaluate(() => ({
        paletteVisible: $("#red-ui-settings-tab-palette").is(":visible"),
        searchVisible: $("#red-ui-search").is(":visible"),
        filter: $(".red-ui-palette-search input").last().val(),
        installVisible: $(".red-ui-palette-search input").last().is(":visible"),
      }));
      r.state = state;
      r.pass =
        r.paletteVisible &&
        r.installVisible &&
        !r.searchVisible &&
        r.filter === '"node-red-node-random"';
      results.push(r);
      await page.close();
    }
    console.log(JSON.stringify(results, null, 2));
    process.exitCode = results.some((x) => !x.pass) ? 1 : 0;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
