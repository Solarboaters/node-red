// SPDX-License-Identifier: Apache-2.0
const https = require("https"),
  fs = require("fs"),
  assert = require("assert");
const root = process.env.NODE_RED_ROOT;
const RED = require(root + "/packages/node_modules/node-red");
const express = require(root + "/node_modules/express");
(async () => {
  const app = express();
  const fixture = (name) =>
    fs.readFileSync(__dirname + "/tls-fixtures/" + name);
  const server = https.createServer(
    { key: fixture("leaf.key"), cert: fixture("leaf.pem") },
    app,
  );
  RED.init(server, {
    userDir: fs.mkdtempSync(require("os").tmpdir() + "/node-red-tls-proof-"),
    httpAdminRoot: "/",
    httpNodeRoot: "/api",
    logging: { console: { level: "warn" } },
    editorTheme: { tours: false },
  });
  app.use("/", RED.httpAdmin);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  await RED.start();
  const get = () =>
    new Promise((resolve) => {
      https
        .get(
          {
            hostname: "127.0.0.1",
            port: server.address().port,
            path: "/settings",
            ca: fixture("root.pem"),
            agent: false,
          },
          (res) => {
            res.resume();
            res.on("end", () => resolve({ status: res.statusCode }));
          },
        )
        .on("error", (e) => resolve({ code: e.code }));
    });
  try {
    const leafOnly = await get();
    assert.strictEqual(leafOnly.code, "UNABLE_TO_VERIFY_LEAF_SIGNATURE");
    server.setSecureContext({
      key: fixture("leaf.key"),
      cert: fixture("fullchain.pem"),
    });
    const fullChain = await get();
    assert.strictEqual(fullChain.status, 200);
    console.log(
      JSON.stringify(
        {
          leafOnly,
          fullChain,
          certificateVerification: "enabled; client trusts root only",
          application: "Node-RED /settings over loopback HTTPS",
        },
        null,
        2,
      ),
    );
  } finally {
    await RED.stop();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
