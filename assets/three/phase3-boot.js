import { assess } from "./capability.js";
import { showFallback } from "./ui.js";
import { mountTune } from "./tune.js";

mountTune();

const cap = assess();
const overlay = new URLSearchParams(window.location.search).get("overlay") === "1";

if (!cap.capable) {
  const hint = document.getElementById("hint");
  if (hint) hint.hidden = true;
  showFallback(cap);
} else {
  const started = performance.now();
  try {
    const view = await import("./roomView.js");
    view.start(cap, performance.now() - started, { overlay });
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    showFallback(cap);
  }
}
