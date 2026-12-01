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
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      process.env.NODE_RED_URL ||
        fs.readFileSync(__dirname + "/url.txt", "utf8"),
    );
    await page.waitForFunction(
      () => window.RED && RED.editor && RED.nodes.getType("change"),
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
      window.testEditors = {};
      const create = RED.editor.createEditor;
      RED.editor.createEditor = function (opts) {
        const ed = create.call(this, opts);
        window.testEditors[opts.id] = ed;
        return ed;
      };
      RED.editor.editExpression({ value: "payload", complete: () => {} });
    });
    await page.waitForFunction(
      () => window.testEditors["red-ui-editor-type-expression-test-result"],
    );
    const data = {
      payload: [
        { w1: "This", w2: "is", w3: "Big!" },
        { w1: "Big", w2: "as", w3: "this?" },
      ],
    };
    await page.evaluate(
      (data) =>
        testEditors["red-ui-editor-type-expression-test-data"].setValue(
          JSON.stringify(data),
        ),
      data,
    );
    await page.waitForTimeout(500);
    const util = require(
      process.env.NODE_RED_ROOT +
        "/packages/node_modules/@node-red/util/lib/util",
    );
    const results = [];
    for (const expression of [
      "payload[0].w1",
      '$$.payload ~> |$| {"a":"a"} |',
      "$clone(payload)",
      '$$.payload ~> |$| {}, "w3" |',
    ]) {
      const prepared = util.prepareJSONataExpression(expression, {});
      const expected = await new Promise((resolve, reject) =>
        util.evaluateJSONataExpression(prepared, data, (err, r) =>
          err ? reject(err) : resolve(r),
        ),
      );
      errors.length = 0;
      await page.evaluate(
        (expression) =>
          testEditors["red-ui-editor-type-expression"].setValue(expression),
        expression,
      );
      await page.waitForTimeout(600);
      const output = await page.evaluate(() =>
        testEditors["red-ui-editor-type-expression-test-result"].getValue(),
      );
      let actual;
      try {
        actual = JSON.parse(output);
      } catch (e) {
        actual = output;
      }
      results.push({
        expression,
        expected,
        actual,
        errors: [...errors],
        pass: JSON.stringify(actual) === JSON.stringify(expected),
      });
    }
    const input = await page.evaluate(() =>
      testEditors["red-ui-editor-type-expression-test-data"].getValue(),
    );
    assert.deepStrictEqual(JSON.parse(input), data);
    console.log(JSON.stringify(results, null, 2));
    process.exitCode = results.some((x) => !x.pass) ? 1 : 0;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
