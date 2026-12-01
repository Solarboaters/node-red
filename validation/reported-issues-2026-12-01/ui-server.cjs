// SPDX-License-Identifier: Apache-2.0
const fs = require("fs");
const root = process.env.NODE_RED_ROOT;
const express = require(root + "/node_modules/express");
const RED = require(root + "/packages/node_modules/node-red");
const app = express();
const server = require("http").createServer(app);
RED.init(server, {
  userDir: fs.mkdtempSync(require("os").tmpdir() + "/node-red-ui-proof-"),
  httpAdminRoot: "/",
  httpNodeRoot: "/api",
  logging: { console: { level: "warn" } },
  editorTheme: { tours: false },
  credentialSecret: false,
});
app.use("/", RED.httpAdmin);
app.use("/api", RED.httpNode);
server.listen(0, "127.0.0.1", async () => {
  await RED.start();
  fs.writeFileSync(
    __dirname + "/url.txt",
    "http://127.0.0.1:" + server.address().port,
  );
  console.log("READY");
});
process.on("SIGTERM", async () => {
  await RED.stop();
  server.close();
});
