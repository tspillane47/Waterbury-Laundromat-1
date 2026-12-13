import { assess } from "./capability.js";
import { showFallback } from "./ui.js";

const cap = assess();

if (!cap.capable) {
  const hint = document.getElementById("hint");
  if (hint) hint.hidden = true;
  showFallback(cap);
} else {
  const started = performance.now();
  try {
    const view = await import("./storeView.js");
    view.start(cap, performance.now() - started);
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    showFallback(cap);
  }
}
