import { assess } from "./capability.js";
import { showFallback } from "./ui.js";
import { mountTune } from "./tune.js";

mountTune();

const cap = assess();
const params = new URLSearchParams(window.location.search);
const mock = params.get("mock") === "stale" ? "stale" : (params.get("mock") === "1" ? "live" : "");
const showDemo = params.get("mock") === "1" || params.get("demo") === "1";

if (!cap.capable) {
  const hint = document.getElementById("hint");
  if (hint) hint.hidden = true;
  showFallback(cap);
} else {
  const started = performance.now();
  try {
    const view = await import("./liveView.js");
    view.start(cap, performance.now() - started, { mock, showDemo });
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    showFallback(cap);
  }
}
