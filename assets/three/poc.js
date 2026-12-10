import { assess } from "./capability.js";
import { showFallback } from "./ui.js";

const cap = assess();

if (!cap.capable) {
  showFallback(cap);
} else {
  const started = performance.now();
  try {
    const scene = await import("./scene.js");
    scene.start(cap, performance.now() - started);
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    showFallback(cap);
  }
}
