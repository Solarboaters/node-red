# Node-RED reported-issue validation, 1 December 2026

These are disposable local reproductions, not changes proposed for Node-RED's test framework. The code fixes are independent branches based on `cb41af94cd1e0bece24280e49b846ec5d6e85e47`. Tests run on Linux, Node.js 24.22.3 and headless Chromium; no boat, battery or other physical device was used.

## Browser checks

Install the Node-RED checkout's dependencies and run `npm run build`. Install `playwright-core` in a separate tools directory if needed. Set the following paths to your checkout and tools:

```sh
export NODE_RED_ROOT=/absolute/path/to/node-red
export PLAYWRIGHT_CORE=/absolute/path/to/tools/node_modules/playwright-core
export CHROMIUM=/usr/bin/chromium
node ui-server.cjs
```

This starts Node-RED on a randomly assigned loopback port, uses a fresh temporary profile and writes `url.txt` beside the scripts. In another terminal with those same environment variables, run one check:

```sh
node subflow-browser.cjs
node jsonata-browser.cjs
node palette-browser.cjs
```

Each prints observed results and exits nonzero if an assertion fails. Stop the disposable server afterward. Rebuild the checkout when switching between original and fixed branches. Do not point these scripts at your everyday Node-RED editor: they import temporary editor fixtures.

| Issue | Check | Original | Fixed |
|---|---|---|---|
| [#6139](https://github.com/node-red/node-red/issues/6139) | Inherited MQTT configuration, explicit override and explicit none, including saved instance environment | Inheritance fails; two controls pass | All three pass |
| [#4504](https://github.com/node-red/node-red/issues/4504) | Scalar expression, transform addition/deletion and `$clone`; compare actual editor results with the production runtime evaluator; input must remain unchanged | Scalar control passes; other three fail | All four pass |
| [#5433](https://github.com/node-red/node-red/issues/5433) | Palette action from node editor, settings, search, palette already open and palette opening | Three reported scenarios fail; two controls pass | All five pass |

The expression check captures real editor instances but does not replace evaluation. The other checks use actual production editor actions and read displayed/saved values. These are local Chromium checks, not BrowserStack or multi-browser certification.

## Empty credentials: #6142

Four new regression cases are included directly in the credentials PR. Run from the Node-RED root:

```sh
node node_modules/mocha/bin/mocha.js test/unit/@node-red/runtime/lib/nodes/credentials_spec.js
```

The original code fails three new cases; the unchanged-password control passes. The fixed credentials suite passes all 27 tests. The full available suite passed 3,186 tests with 58 pending and three environment failures (Git askpass could not write sockets under the host runtime directory). Those three passed when rerun using a writable temporary `XDG_RUNTIME_DIR`. Build, dependency verification and lint passed. UI changes were also built/linted and tested individually.

## Overlapping MQTT subscriptions: #5962

Use a Mosquitto 2.0.22 executable; the reproduction deliberately enables its supported `allow_duplicate_messages true` option. This is a broker-dependent behaviour, not a claim that all brokers duplicate messages by default.

```sh
export MOSQUITTO=/absolute/path/to/mosquitto
cd "$NODE_RED_ROOT"
node /absolute/path/to/this-directory/mqtt-overlap.cjs
```

This runs real Node-RED MQTT nodes against a disposable loopback broker using MQTT 3.1.1. One publication gives one output with a single subscription, two outputs per matching node with overlapping subscriptions sharing one connection, and one output per node with separate connections. The broker and clients are shut down afterward. The proposed fix is documentation; it does not change MQTT semantics.

## HTTPS chain: #4187

```sh
bash generate-test-certificates.sh
node tls-chain.cjs
```

The script generates short-lived disposable root/intermediate/server certificates, then starts actual Node-RED on loopback HTTPS. The client trusts only the root and keeps certificate validation enabled. Serving the leaf alone fails with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`; serving leaf plus intermediate returns HTTP 200 from `/settings`. Test keys are generated locally, ignored by Git, and are not published. Remove the test fixture directory after use.

Documentation checked against the [Node.js TLS chain requirements](https://nodejs.org/api/tls.html#tlscreatesecurecontextoptions) and [Certbot certificate filenames](https://eff-certbot.readthedocs.io/en/stable/using.html#where-are-my-certificates). The documentation change is in `node-red/node-red.github.io`.
