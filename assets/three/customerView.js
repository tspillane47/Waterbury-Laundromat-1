import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  HemisphereLight,
  DirectionalLight,
  AmbientLight,
  Raycaster,
  Vector3,
  Quaternion,
  SRGBColorSpace,
  ACESFilmicToneMapping
} from "../vendor/three.min.js";
import { createStoreMaterials } from "./storeMaterials.js";
import { createCameraRig } from "./cameraRig.js";
import { addFrontLoaders } from "./models/frontLoader.js";
import { addStackedDryers } from "./models/stackDryer.js";
import { addSingleDryers } from "./models/singleDryer.js";
import { addFixtures } from "./models/fixtures.js";
import { addStoreDetails } from "./models/details.js";
import { addNumbers } from "./models/numberLabels.js";
import { disposeGeos, unitBox, unitCircle, unitTorus, gasketTorus, unitPlane, buttonGeo } from "./models/geos.js";
import { createInstances, setInstance, flush } from "./models/instanceUtil.js";
import { addRoom } from "./room.js";
import { shiftMachines, shiftBlockFixtures } from "./layoutShift.js";
import { groupMachines, footprint, SCALE } from "./storeMath.js";
import { isFiltering, isMatch, mixHex } from "./customerState.js";
import { createPopover } from "./popover.js";

const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const boxPos = new Vector3();
const boxScale = new Vector3();
const corner = new Vector3();

export function start(cap, loadMs, options) {
  const client = options.client;
  const chrome = options.chrome;
  const stage = document.getElementById("stage");
  const machines = shiftMachines(window.MACHINES || []);
  const fixtures = shiftBlockFixtures((window.FIXTURES || []).filter((item) => {
    return item.kind !== "windows" && item.kind !== "door" && item.kind !== "label";
  }));
  const grouped = groupMachines(machines);
  const quality = cap.quality || (cap.weak ? "medium" : "high");
  const renderer = new WebGLRenderer({
    antialias: quality === "high",
    alpha: false,
    powerPreference: quality === "low" ? "low-power" : "high-performance"
  });
  const ratioCap = cap.saveData ? 1 : (quality === "high" ? 2 : 1.5);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratioCap));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x07142a, 1);
  stage.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("aria-label", "3D store map");
  renderer.domElement.tabIndex = 0;

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.08, 80);
  const materials = createStoreMaterials(renderer, scene, { env: quality !== "low" });
  const hemi = new HemisphereLight(0xc5d4e4, 0x3a342c, 0.32);
  const warm = new DirectionalLight(0xffe2b0, 0.72);
  warm.position.set(5, 8, 4);
  const cool = new DirectionalLight(0xb7d4ee, 0.38);
  cool.position.set(5, 3, 16);
  scene.add(hemi, new AmbientLight(0xfff2e2, quality === "low" ? 0.22 : 0.1));
  if (quality === "low") warm.intensity = 0.4;
  scene.add(warm);
  if (quality !== "low") scene.add(cool);

  // Running machines show suds or clothes behind the glass and blinking start
  // buttons. "full" animates every frame, "half" is capped near 30 fps for
  // mid-range phones, and "still" draws one frame (low tier or reduced motion).
  const fxMode = cap.reduced || quality === "low" ? "still" : (quality === "medium" ? "half" : "full");
  materials.fxAnimated = fxMode !== "still";
  const fxSets = [];
  let lastFx = 0;

  const room = addRoom(scene, {
    pools: quality === "high" ? "all" : (quality === "medium" ? "few" : "none")
  });
  const washers = addFrontLoaders(scene, grouped.washers, materials);
  const stacks = addStackedDryers(scene, grouped.pairs, materials);
  const singles = addSingleDryers(scene, grouped.singles, materials);
  const fixtureMeshes = addFixtures(scene, fixtures, materials, { detailed: true });
  const details = addStoreDetails(scene, { room, machines, fixtures, quality, onAsset: () => queue() });
  // Fans and the little AC lights move, so they ride the same animation clock.
  // They only run while someone is touching the map (or has a machine open), so an
  // idle page can sit still and save battery.
  let lastTouch = 0;
  const touched = () => { lastTouch = performance.now(); requestFrame(); };
  ["pointerdown", "pointermove", "wheel", "keydown", "touchstart"].forEach((name) => {
    stage.addEventListener(name, touched, { passive: true });
  });
  if (details && details.tick) {
    // Other sets tick this one too whenever a machine is running, so it checks itself.
    const decorOn = () => selected != null || performance.now() - lastTouch < 6000;
    fxSets.push({
      tick: (t) => { if (decorOn()) details.tick(t); },
      running: () => (decorOn() ? 1 : 0)
    });
  }
  addDryerShadows(scene, grouped.pairs, materials);
  [washers, stacks, singles].forEach((set) => {
    if (set.tick && set.running) fxSets.push(set);
  });
  const handles = washers.handles.concat(stacks.handles, singles.handles);
  const byId = new Map(handles.map((handle) => [handle.id, handle]));
  addNumbers(scene, materials.number, handles.map((handle) => handle.number));

  let selected = null;
  const pop = createPopover(stage, {
    fill: (el, id) => options.fillPopover && options.fillPopover(el, id),
    onClose: () => dismiss()
  });
  const raycaster = new Raycaster();
  const pointer = { x: 0, y: 0 };
  const pickMeshes = [];
  handles.forEach((handle) => {
    handle.meshRoles.forEach((role) => {
      if (role.mesh && pickMeshes.indexOf(role.mesh) < 0) pickMeshes.push(role.mesh);
    });
  });

  let raf = 0;
  let dirty = true;
  let dead = false;
  let onScreen = true;
  let frames = 0;
  let fpsStamp = performance.now();
  let lastFrame = 0;
  let lastStep = performance.now();
  let fps = 0;
  const perf = cap.perf ? perfBox() : null;
  const probeMs = options.probe ? 1000 : 0;
  let probeStart = 0;
  let probeFrames = 0;
  let probeWarm = 0;
  let probeSent = false;
  let probeStamp = 0;

  function canDraw() {
    return !dead && !document.hidden && onScreen;
  }

  function queue() {
    dirty = true;
    requestFrame();
  }

  function requestFrame() {
    if (!canDraw() || raf) return;
    raf = requestAnimationFrame(loop);
  }

  function fxActive() {
    if (fxMode === "still") return false;
    for (let i = 0; i < fxSets.length; i++) {
      if (fxSets[i].running() > 0) return true;
    }
    return false;
  }

  function flushAll() {
    washers.flush();
    stacks.flush();
    singles.flush();
  }

  function tone(handle) {
    const view = handle.view || { color: 0x8a9096, fill: 0 };
    const active = isFiltering(chrome.getFilter());
    const match = isMatch(handle.machine, view, chrome.getFilter());
    if (!active || match) {
      const color = active ? mixHex(view.color, 0xf6efe3, 0.42) : view.color;
      return { color, fill: view.fill, kind: view.kind, buttons: buttonState(view), selected: selected === handle.id };
    }
    return {
      color: mixHex(view.color, 0x141820, 0.78),
      fill: view.fill * 0.2,
      kind: view.kind,
      dim: true,
      buttons: "off",
      selected: false
    };
  }

  function paint(handle) {
    const look = tone(handle);
    const shown = handle.shown == null ? look.fill : handle.shown;
    const full = handle.view ? handle.view.fill : 0;
    const fill = look.fill === full ? shown : shown * 0.2;
    handle.apply({ color: look.color, fill, kind: look.kind, dim: look.dim, buttons: look.buttons }, look.selected);
  }

  function paintAll() {
    handles.forEach((handle) => paint(handle));
    flushAll();
  }

  function sync() {
    handles.forEach((handle) => {
      handle.view = client.getStatus(handle.id);
      if (cap.reduced || handle.shown == null) handle.shown = handle.view.fill;
    });
    paintAll();
    pop.refresh();
    queue();
  }

  function stepFills(now) {
    const dt = Math.min(80, now - lastStep);
    lastStep = now;
    let moving = false;
    handles.forEach((handle) => {
      const target = handle.view ? handle.view.fill : 0;
      if (handle.shown == null) handle.shown = cap.reduced ? target : 0;
      const next = cap.reduced ? target : handle.shown + (target - handle.shown) * Math.min(1, dt / 480);
      const settled = Math.abs(next - target) < 0.004;
      const shown = settled ? target : next;
      if (Math.abs(shown - handle.shown) > 0.0004) {
        handle.shown = shown;
        paint(handle);
        moving = true;
      } else {
        handle.shown = shown;
      }
      if (!settled) moving = true;
    });
    if (moving) flushAll();
    return moving;
  }

  handles.forEach((handle) => {
    handle.view = client.getStatus(handle.id);
    handle.shown = cap.reduced ? handle.view.fill : 0;
    paint(handle);
  });
  flushAll();

  function idFromHit(hit) {
    for (let i = 0; i < handles.length; i++) {
      const handle = handles[i];
      for (let r = 0; r < handle.meshRoles.length; r++) {
        const role = handle.meshRoles[r];
        if (role.mesh !== hit.object || role.instanceId !== hit.instanceId) continue;
        if (role.stack) {
          const mid = (role.stack.y + role.stack.h / 2) * SCALE;
          return hit.point.z < mid ? role.stack.top.id : role.stack.bottom.id;
        }
        return handle.id;
      }
    }
    return null;
  }

  function pickAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickMeshes, false);
    for (let i = 0; i < hits.length; i++) {
      const id = idFromHit(hits[i]);
      if (id) return id;
    }
    return null;
  }

  // moveCamera is true when the pick came from the list, where the machine may
  // be off screen. A tap on the map keeps the camera where the person put it.
  function focus(id, moveCamera) {
    const handle = byId.get(id);
    if (!handle) return;
    selected = id;
    if (moveCamera !== false) {
      const box = footprint(handle.machine);
      rig.focus(box.cx, box.cz);
    }
    pop.show(id);
    autoFocus = true;
    pop.focusClose();
    autoFocus = false;
    startPopTimer(POP_MS);
    paintAll();
    queue();
  }

  // The popover goes away on its own after a few seconds. Holding a finger or the
  // mouse on it, or tabbing into it, keeps it open until the person lets go.
  const POP_MS = 4000;
  let popTimer = 0;
  let autoFocus = false;
  function stopPopTimer() {
    if (popTimer) clearTimeout(popTimer);
    popTimer = 0;
  }
  function startPopTimer(ms) {
    stopPopTimer();
    popTimer = setTimeout(() => {
      popTimer = 0;
      dismiss();
    }, ms);
  }
  const popEl = pop.element;
  if (popEl) {
    popEl.addEventListener("pointerenter", stopPopTimer);
    popEl.addEventListener("pointerdown", stopPopTimer);
    popEl.addEventListener("pointerleave", () => { if (selected != null) startPopTimer(2000); });
    popEl.addEventListener("focusin", () => { if (!autoFocus) stopPopTimer(); });
    popEl.addEventListener("focusout", () => { if (selected != null) startPopTimer(2000); });
  }

  // Called by the page when the machine is closed from outside (Escape, list).
  function clear() {
    stopPopTimer();
    selected = null;
    pop.hide();
    paintAll();
    queue();
  }

  // Called from inside the map (X, tap the machine again, tap empty floor).
  function dismiss() {
    if (selected == null) return;
    clear();
    if (options.onDismiss) options.onDismiss();
  }

  function machineRect(handle) {
    const box = footprint(handle.machine);
    const top = Math.max(0.3, handle.anchor.y - 0.05);
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    camera.updateMatrixWorld();
    let l = Infinity;
    let t = Infinity;
    let r = -Infinity;
    let b = -Infinity;
    const xs = [box.x0, box.x1];
    const zs = [box.z0, box.z1];
    const ys = [0, top];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        for (let k = 0; k < 2; k++) {
          corner.set(xs[i], ys[k], zs[j]).project(camera);
          if (corner.z > 1) return null;
          const px = (corner.x * 0.5 + 0.5) * w;
          const py = (-corner.y * 0.5 + 0.5) * h;
          if (px < l) l = px;
          if (px > r) r = px;
          if (py < t) t = py;
          if (py > b) b = py;
        }
      }
    }
    return { l, t, r, b };
  }

  function placePopover() {
    if (selected == null || !pop.isOpen()) return;
    const handle = byId.get(selected);
    if (!handle) return;
    pop.place(machineRect(handle), stage.clientWidth || 1, stage.clientHeight || 1);
  }

  function loop(now) {
    raf = 0;
    if (!canDraw()) return;
    let probing = false;
    if (probeMs > 0 && !probeSent) {
      if (probeStamp && now - probeStamp > 120) {
        probeWarm = 0;
        probeStart = 0;
        probeFrames = 0;
      }
      probeStamp = now;
      probing = true;
      if (probeWarm < 20) probeWarm += 1;
      else if (!probeStart) probeStart = now;
      else probeFrames += 1;
    }
    const moving = rig.update();
    const filling = stepFills(now);
    const fx = fxActive();
    let fxDue = false;
    if (fx && (fxMode === "full" || now - lastFx >= 32)) {
      fxDue = true;
      lastFx = now;
      materials.fxTime.value = now / 1000;
      fxSets.forEach((set) => set.tick(now / 1000));
    }
    if (probing || moving || dirty || filling || fxDue) {
      room.update(camera);
      renderer.render(scene, camera);
      placePopover();
      dirty = false;
      sample(now);
    }
    if (probing || moving || filling || fx) requestFrame();
    if (probeStart && !probeSent && now - probeStart >= probeMs) {
      probeSent = true;
      probing = false;
      const measured = Math.round(probeFrames * 1000 / Math.max(1, now - probeStart));
      if (!dead && options.onProbe) options.onProbe(measured);
    }
  }

  function sample(now) {
    if (now - lastFrame > 80) {
      frames = 0;
      fpsStamp = now;
    }
    lastFrame = now;
    frames += 1;
    if (!perf || now - fpsStamp < 500) return;
    fps = Math.round(frames * 1000 / (now - fpsStamp));
    frames = 0;
    fpsStamp = now;
    const info = renderer.info.render;
    perf.textContent = [
      "fps " + fps,
      "draws " + info.calls,
      "triangles " + info.triangles,
      "load " + Math.round(loadMs) + " ms",
      "units " + handles.length,
      "pixel ratio " + renderer.getPixelRatio()
    ].join("\n");
  }

  function resize() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    rig.resize(camera.aspect);
    queue();
  }

  const rig = createCameraRig(camera, renderer.domElement, {
    bounds: room.config.bounds,
    reduced: cap.reduced,
    pageScroll: !!options.pageScroll,
    onChange: queue,
    onGrab(grabbed) {
      stage.classList.toggle("is-orbit", grabbed);
      if (options.onGrab) options.onGrab(grabbed);
    },
    onTap(x, y) {
      const id = pickAt(x, y);
      if (!id || id === selected) {
        dismiss();
        return;
      }
      focus(id, false);
      // A tap from the top view also eases into the 3D tilt, without zooming in.
      if (rig.pose().mode === "top") rig.tilt();
      if (options.onPick) options.onPick(id);
    },
    onHint() {
      const hint = document.getElementById("hint");
      if (hint) hint.classList.add("is-gone");
    }
  });

  const cameraButtons = [];
  document.querySelectorAll("[data-camera]").forEach((button) => {
    const onClick = () => {
      if (dead) return;
      const name = button.getAttribute("data-camera");
      if (name === "tilt") rig.tilt();
      if (name === "top") rig.topView();
      if (name === "reset") rig.reset();
    };
    button.addEventListener("click", onClick);
    cameraButtons.push([button, onClick]);
  });

  function onVis() {
    if (!canDraw()) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      return;
    }
    queue();
  }

  const observer = new IntersectionObserver((entries) => {
    onScreen = entries.some((entry) => entry.isIntersecting);
    onVis();
  }, { threshold: 0.05 });
  observer.observe(stage);

  function onLost(event) {
    event.preventDefault();
    if (dead) return;
    if (options.onContextLost) options.onContextLost();
    else dispose(false);
  }

  renderer.domElement.addEventListener("webglcontextlost", onLost, false);

  function dispose(releaseShared) {
    if (dead) return;
    dead = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    observer.disconnect();
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pagehide", onPageHide);
    cameraButtons.forEach(([button, onClick]) => button.removeEventListener("click", onClick));
    renderer.domElement.removeEventListener("webglcontextlost", onLost);
    rig.dispose();
    stopPopTimer();
    pop.destroy();
    releaseScene();
    materials.dispose();
    room.dispose();
    if (releaseShared) disposeGeos();
    try {
      renderer.dispose();
      if (renderer.forceContextLoss) renderer.forceContextLoss();
    } catch (err) {
      console.error(err);
    }
    if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    if (perf && perf.parentNode) perf.parentNode.removeChild(perf);
    stage.classList.remove("is-ready", "is-orbit");
  }

  function releaseScene() {
    const shared = new Set([unitBox, unitCircle, unitTorus, gasketTorus, unitPlane, buttonGeo]);
    const store = new Set();
    Object.keys(materials).forEach((key) => {
      const value = materials[key];
      if (value && value.isMaterial) store.add(value);
    });
    scene.traverse((obj) => {
      if (obj.geometry && !shared.has(obj.geometry)) obj.geometry.dispose();
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if (!mat || store.has(mat)) return;
        if (mat.map) mat.map.dispose();
        mat.dispose();
      });
    });
  }

  function onPageHide() {
    dispose(true);
  }

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("pagehide", onPageHide);

  resize();
  queue();

  return {
    sync,
    repaint() {
      paintAll();
      queue();
    },
    focus,
    clear,
    resize,
    dispose() {
      dispose(false);
    },
    pose: () => rig.pose(),
    // Test helper: where a machine is on screen, in stage pixels.
    rectOf(id) {
      const handle = byId.get(id);
      return handle ? machineRect(handle) : null;
    },
    stats() {
      if (dead) return null;
      renderer.render(scene, camera);
      return {
        loadMs: Math.round(loadMs),
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        units: handles.length,
        fixtures: fixtureMeshes.length,
        objects: scene.children.length,
        pixelRatio: renderer.getPixelRatio(),
        quality,
        fps
      };
    }
  };
}

function addDryerShadows(scene, pairs, materials) {
  if (!pairs.length) return;
  const mesh = createInstances(unitCircle, materials.shadow, pairs.length);
  pairs.forEach((pair, index) => {
    const box = footprint(pair.top);
    const span = Math.max(box.x1 - box.x0, box.z1 - box.z0) * 0.55;
    setInstance(mesh, index, boxPos.set(box.cx, 0.008, box.cz), flat, boxScale.set(span, span, 1));
  });
  flush(mesh);
  scene.add(mesh);
}

function buttonState(view) {
  if (view.kind === "running" || view.kind === "soon") return "run";
  if (view.kind === "idle") return "idle";
  return "off";
}

function perfBox() {
  const el = document.createElement("div");
  el.className = "perf";
  document.body.appendChild(el);
  return el;
}
