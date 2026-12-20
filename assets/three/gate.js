/* Decides whether the machines page should start the 3D view.
   This file does not import Three.js. */

const STORE_KEY = "wl-machines-view";

export function readViewChoice() {
  try {
    const value = localStorage.getItem(STORE_KEY);
    if (value === "3d" || value === "flat") return value;
  } catch (err) {
    return "";
  }
  return "";
}

export function rememberViewChoice(value) {
  try {
    if (value === "3d" || value === "flat") localStorage.setItem(STORE_KEY, value);
  } catch (err) {
    /* private mode can reject storage */
  }
}

export function assessGate() {
  const params = new URLSearchParams(window.location.search);
  const force2d = params.get("force2d") === "1";
  const force3d = params.get("force3d") === "1";
  const webglOff = params.get("webgl") === "0";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let reducedData = false;
  try {
    reducedData = window.matchMedia("(prefers-reduced-data: reduce)").matches;
  } catch (err) {
    reducedData = false;
  }
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = !!(conn && conn.saveData);
  const memory = typeof navigator.deviceMemory === "number" ? navigator.deviceMemory : null;
  const cores = navigator.hardwareConcurrency || 0;
  let webgl = false;
  let webgl2 = false;
  let software = false;
  let rendererName = "";

  if (!webglOff) {
    const probe = glProbe();
    webgl = probe.webgl;
    webgl2 = probe.webgl2;
    software = probe.software;
    rendererName = probe.rendererName;
  }

  // ?tier=high, medium, or low overrides the guess. Used for testing a tier.
  const tier = params.get("tier");
  const quality = tier === "high" || tier === "medium" || tier === "low" ? tier : chooseQuality(memory, cores, webgl2);
  const unreasonable = (memory !== null && memory < 2) || (cores > 0 && cores < 2);
  const ok = webgl && !software && !saveData && !reducedData && !unreasonable;
  let reason = "";
  if (force2d) reason = "force2d";
  else if (!webgl) reason = "no-webgl";
  else if (software) reason = "software";
  else if (saveData) reason = "save-data";
  else if (reducedData) reason = "reduced-data";
  else if (unreasonable) reason = "device";

  return {
    ok,
    reason,
    force2d,
    force3d,
    quality,
    weak: quality !== "high",
    reduced,
    saveData,
    reducedData,
    software,
    webgl,
    webgl2,
    memory,
    cores,
    rendererName,
    perf: params.get("perf") === "1"
  };
}

function chooseQuality(memory, cores, webgl2) {
  if ((memory !== null && memory <= 2) || (cores > 0 && cores <= 2)) return "low";
  if (memory !== null && memory <= 4) return "medium";
  if (!webgl2) return "medium";
  return "high";
}

function glProbe() {
  const canvas = document.createElement("canvas");
  let gl = null;
  let webgl2 = false;
  let software = false;
  try {
    gl = canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (gl) webgl2 = true;
    else gl = canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true });
  } catch (err) {
    gl = null;
  }
  if (!gl) {
    const retry = document.createElement("canvas");
    try {
      gl = retry.getContext("webgl2");
      if (gl) webgl2 = true;
      else gl = retry.getContext("webgl");
    } catch (err) {
      gl = null;
    }
    if (gl) software = true;
  }
  let rendererName = "";
  if (gl) {
    try {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) rendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
    } catch (err) {
      rendererName = "";
    }
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(rendererName)) software = true;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  }
  return { webgl: !!gl, webgl2: webgl2 && !software, software, rendererName };
}
