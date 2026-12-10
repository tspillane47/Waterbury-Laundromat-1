export function assess() {
  const query = new URLSearchParams(window.location.search);
  const force2d = query.get("force2d") === "1";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = !!(connection && connection.saveData);
  const memory = typeof navigator.deviceMemory === "number" ? navigator.deviceMemory : null;
  const cores = navigator.hardwareConcurrency || 0;
  let webgl2 = false;
  if (!force2d) {
    try {
      const canvas = document.createElement("canvas");
      webgl2 = !!canvas.getContext("webgl2");
    } catch (err) {
      webgl2 = false;
    }
  }
  const weak = (memory !== null && memory <= 4) || (cores > 0 && cores <= 4);
  return {
    capable: webgl2 && !force2d,
    force2d,
    webgl2,
    reduced,
    saveData,
    weak,
    memory,
    cores,
    perf: query.get("perf") === "1"
  };
}
