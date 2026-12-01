// SPDX-License-Identifier: Apache-2.0
const fs = require("fs");
const assert = require("assert");
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    headless: true,
  });
  try {
    const page = await browser.newPage();
    await page.goto(
      process.env.NODE_RED_URL ||
        fs.readFileSync(__dirname + "/url.txt", "utf8"),
    );
    await page.waitForFunction(
      () => window.RED && RED.nodes && RED.nodes.getType("mqtt-broker"),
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
    await page.evaluate(() => {
      RED.nodes.import([
        {
          id: "brokerA",
          type: "mqtt-broker",
          name: "Broker A",
          broker: "localhost",
          port: 1883,
        },
        {
          id: "brokerB",
          type: "mqtt-broker",
          name: "Broker B",
          broker: "localhost",
          port: 1884,
        },
        {
          id: "sf-test",
          type: "subflow",
          name: "Config inheritance",
          in: [],
          out: [],
          env: [
            {
              name: "BROKER",
              type: "mqtt-broker",
              value: "brokerA",
              ui: { type: "conf-types" },
            },
          ],
        },
        {
          id: "sf-instance",
          type: "subflow:sf-test",
          z: RED.workspaces.active(),
          x: 150,
          y: 100,
          wires: [],
          env: [],
        },
      ]);
      RED.view.redraw(true);
    });
    const results = [];
    for (const [name, env, expected] of [
      ["inherited", [], "brokerA"],
      [
        "override",
        [{ name: "BROKER", type: "conf-type", value: "brokerB" }],
        "brokerB",
      ],
      [
        "explicit none",
        [{ name: "BROKER", type: "conf-type", value: "" }],
        "_ADD_",
      ],
    ]) {
      await page.evaluate((env) => {
        const n = RED.nodes.node("sf-instance");
        n.env = env;
        RED.editor.edit(n);
      }, env);
      const select = page.locator("#node-input-subflow-env-BROKER");
      await select.waitFor({ state: "visible" });
      const selected = await select.inputValue();
      await page.locator("#node-dialog-ok").click();
      await select.waitFor({ state: "detached" });
      const saved = await page.evaluate(
        () => RED.nodes.node("sf-instance").env,
      );
      results.push({
        name,
        selected,
        expected,
        saved,
        pass:
          selected === expected &&
          require("util").isDeepStrictEqual(saved, env),
      });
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
