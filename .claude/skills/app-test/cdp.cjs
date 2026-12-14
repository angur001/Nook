// cdp.cjs eval "<js>" | shot <file.png> — drives Nook's main window over the WebView2 debug port.
const fs = require("fs");
(async () => {
  const list = await (await fetch("http://127.0.0.1:9333/json")).json();
  const page = list.find((p) => p.type === "page" && !/capture/.test(p.url));
  if (!page) throw new Error("no page: " + JSON.stringify(list.map((p) => p.url)));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok) => (ws.onopen = ok));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; wait.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "eval") {
    const r = await send("Runtime.evaluate", { expression: arg, awaitPromise: true, returnByValue: true });
    console.log(JSON.stringify(r.result.result?.value ?? r.result.exceptionDetails ?? r.result, null, 1));
  } else if (cmd === "shot") {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(arg, Buffer.from(r.result.data, "base64")); console.log("saved", arg);
  }
  ws.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
