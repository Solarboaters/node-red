// SPDX-License-Identifier: Apache-2.0
const fs = require("fs"),
  net = require("net"),
  cp = require("child_process"),
  assert = require("assert");
const root = process.env.NODE_RED_ROOT;
const helper = require(root + "/node_modules/node-red-node-test-helper");
helper.init(root + "/packages/node_modules/node-red/lib/red.js");
const mqttNodes = require(
  root + "/packages/node_modules/@node-red/nodes/core/network/10-mqtt.js",
);
const mqtt = require(
  require.resolve("mqtt", {
    paths: [root + "/packages/node_modules/@node-red/nodes"],
  }),
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 100; i++) {
    if (fn()) return;
    await sleep(50);
  }
  throw new Error("Timed out");
}
(async () => {
  const reserve = net.createServer();
  await new Promise((r) => reserve.listen(0, "127.0.0.1", r));
  const port = reserve.address().port;
  await new Promise((r) => reserve.close(r));
  fs.writeFileSync(
    __dirname + "/mqtt-test.conf",
    `listener ${port} 127.0.0.1\nallow_anonymous true\nallow_duplicate_messages true\n`,
  );
  let log = "";
  const broker = cp.spawn(process.env.MOSQUITTO || "mosquitto", [
    "-c",
    __dirname + "/mqtt-test.conf",
    "-v",
  ]);
  broker.stderr.on("data", (x) => (log += x));
  let publisher;
  try {
    await until(() => log.includes("running"));
    publisher = mqtt.connect(`mqtt://127.0.0.1:${port}`, {
      clientId: "test-publisher",
      protocolVersion: 4,
    });
    await new Promise((r, j) => {
      publisher.once("connect", r);
      publisher.once("error", j);
    });
    await helper.startServer();
    const results = [];
    for (const mode of ["single", "shared", "separate"]) {
      const bc = (id) => ({
        id,
        type: "mqtt-broker",
        broker: "127.0.0.1",
        port,
        clientid: `${mode}-${id}`,
        protocolVersion: "4",
        cleansession: true,
        autoConnect: true,
      });
      const ni = (id, topic, broker) => ({
        id,
        type: "mqtt in",
        broker,
        topic,
        qos: "0",
        datatype: "utf8",
        wires: [[id + "-out"]],
      });
      const flow = [
        bc("b1"),
        ni("wild", "#", "b1"),
        { id: "wild-out", type: "helper" },
      ];
      if (mode !== "single")
        flow.push(
          ni("exact", "example/remote/action", mode === "shared" ? "b1" : "b2"),
          { id: "exact-out", type: "helper" },
        );
      if (mode === "separate") flow.push(bc("b2"));
      await helper.load(mqttNodes, flow);
      const counts = { wild: 0, exact: 0 };
      helper.getNode("wild-out").on("input", () => counts.wild++);
      if (mode !== "single")
        helper.getNode("exact-out").on("input", () => counts.exact++);
      await until(
        () =>
          log
            .split("\n")
            .filter((l) => l.includes("Sending SUBACK to " + mode + "-"))
            .length >= (mode === "single" ? 1 : 2),
      );
      await new Promise((r, j) =>
        publisher.publish(
          "example/remote/action",
          "arrow_left_click",
          { qos: 0 },
          (e) => (e ? j(e) : r()),
        ),
      );
      await until(() => counts.wild > 0);
      await sleep(150);
      const expected =
        mode === "single"
          ? { wild: 1, exact: 0 }
          : mode === "shared"
            ? { wild: 2, exact: 2 }
            : { wild: 1, exact: 1 };
      results.push({ mode, counts, expected });
      assert.deepStrictEqual(counts, expected);
      await helper.unload();
    }
    console.log(
      JSON.stringify(
        {
          broker: "Mosquitto 2.0.22, allow_duplicate_messages=true",
          protocol: "MQTT 3.1.1",
          results,
        },
        null,
        2,
      ),
    );
  } finally {
    if (publisher) await new Promise((r) => publisher.end(true, r));
    await helper.unload();
    await helper.stopServer();
    broker.kill("SIGTERM");
    fs.writeFileSync(__dirname + "/mqtt-broker-run.log", log);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
