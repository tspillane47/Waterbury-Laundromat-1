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
import { addNumbers } from "./models/numberLabels.js";
import { disposeGeos, unitCircle } from "./models/geos.js";
import { createInstances, setInstance, flush } from "./models/instanceUtil.js";
import { addRoom } from "./room.js";
import { shiftMachines, shiftBlockFixtures } from "./layoutShift.js";
import { groupMachines, machineTitle, footprint, SCALE } from "./storeMath.js";
import { createStatusClient } from "./statusClient.js";

const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const boxPos = new Vector3();
const boxScale = new Vector3();

export function start(cap, loadMs, options) {
  const showDemo = !!(options && options.showDemo);
  const stage = document.getElementById("stage");
  const machines = shiftMachines(window.MACHINES || []);
  const fixtures = shiftBlockFixtures((window.FIXTURES || []).filter((item) => {
    return item.kind !== "windows" && item.kind !== "door" && item.kind !== "label";
  }));
  const grouped = groupMachines(machines);
  const renderer = new WebGLRenderer({
    antialias: !cap.weak,
    alpha: false,
    powerPreference: "high-performance"
  });
  const ratioCap = cap.saveData ? 1 : (cap.weak ? 1.5 : 2);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratioCap));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x10141a, 1);
  stage.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.08, 80);
  const materials = createStoreMaterials(renderer, scene);
  const hemi = new HemisphereLight(0xc5d4e4, 0x3a342c, 0.32);
  const warm = new DirectionalLight(0xffe2b0, 0.72);
  warm.position.set(5, 8, 4);
  const cool = new DirectionalLight(0xb7d4ee, 0.38);
  cool.position.set(5, 3, 16);
  scene.add(hemi, warm, cool, new AmbientLight(0xfff2e2, 0.1));

  const room = addRoom(scene);
  const washers = addFrontLoaders(scene, grouped.washers, materials);
  const stacks = addStackedDryers(scene, grouped.pairs, materials);
  const singles = addSingleDryers(scene, grouped.singles, materials);
  const fixtureMeshes = addFixtures(scene, fixtures, materials);
  addDryerShadows(scene, grouped.pairs, materials);
  const handles = washers.handles.concat(stacks.handles, singles.handles);
  const byId = new Map(handles.map((handle) => [handle.id, handle]));
  addNumbers(scene, materials.number, handles.map((handle) => handle.number));

  const demoPanel = document.getElementById("demoPanel");
  if (demoPanel) demoPanel.hidden = !showDemo;

  let selected = null;
  const raycaster = new Raycaster();
  const pointer = { x: 0, y: 0 };
  const popover = document.getElementById("popover");
  const popTitle = popover.querySelector("[data-title]");
  const popSize = popover.querySelector("[data-size]");
  const popStatus = popover.querySelector("[data-status]");
  const popPrice = popover.querySelector("[data-price]");
  const pickMeshes = [];
  handles.forEach((handle) => {
    handle.meshRoles.forEach((role) => {
      if (role.mesh && pickMeshes.indexOf(role.mesh) < 0) pickMeshes.push(role.mesh);
    });
  });

  let raf = 0;
  let dirty = true;
  let frames = 0;
  let fpsStamp = performance.now();
  let lastFrame = 0;
  let lastStep = performance.now();
  let fps = 0;
  const perf = cap.perf ? perfBox() : null;
  let client = null;

  function queue() {
    dirty = true;
    if (!document.hidden && !raf) raf = requestAnimationFrame(loop);
  }

  function requestFrame() {
    if (!document.hidden && !raf) raf = requestAnimationFrame(loop);
  }

  function flushAll() {
    washers.flush();
    stacks.flush();
    singles.flush();
  }

  function paint(handle, fill) {
    handle.apply({ color: handle.view.color, fill: fill }, selected === handle.id);
  }

  function applyStatuses() {
    handles.forEach((handle) => {
      handle.view = client.getStatus(handle.id);
      if (cap.reduced || handle.shown == null) handle.shown = handle.view.fill;
      paint(handle, handle.shown);
    });
    flushAll();
    if (selected) placePopover(byId.get(selected));
    paintBadge();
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
      if (!settled) moving = true;
      if (Math.abs(shown - handle.shown) > 0.0004) {
        handle.shown = shown;
        paint(handle, shown);
        moving = true;
      } else {
        handle.shown = shown;
      }
    });
    if (moving) flushAll();
    return moving;
  }

  client = createStatusClient(machines, {
    mock: options && options.mock,
    onChange: applyStatuses
  });

  handles.forEach((handle) => {
    handle.view = client.getStatus(handle.id);
    handle.shown = cap.reduced ? handle.view.fill : 0;
    paint(handle, handle.shown);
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

  function select(id) {
    selected = id;
    handles.forEach((handle) => paint(handle, handle.shown));
    flushAll();
    if (!id) {
      popover.hidden = true;
      queue();
      return;
    }
    placePopover(byId.get(id));
    queue();
  }

  function placePopover(handle) {
    if (!handle) {
      popover.hidden = true;
      return;
    }
    const view = handle.view;
    popTitle.textContent = machineTitle(handle.machine);
    if (popSize) popSize.textContent = handle.machine.sizeLb + " lb";
    popStatus.textContent = view.label;
    if (popPrice) popPrice.textContent = priceLine(handle.machine);
    const rect = stage.getBoundingClientRect();
    const point = handle.anchor.clone();
    point.project(camera);
    const x = (point.x * 0.5 + 0.5) * rect.width;
    const y = (-point.y * 0.5 + 0.5) * rect.height;
    popover.hidden = point.z > 1;
    const left = x > rect.width - 190 ? x - 176 : x + 12;
    popover.style.left = Math.max(8, left) + "px";
    popover.style.top = Math.max(8, y - 18) + "px";
  }

  function loop(now) {
    raf = 0;
    const moving = rig.update();
    const filling = stepFills(now);
    if (moving || dirty || filling) {
      room.update(camera);
      if (selected) placePopover(byId.get(selected));
      renderer.render(scene, camera);
      dirty = false;
      sample(now);
    }
    if (moving || filling) requestFrame();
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
    onChange: queue,
    onTap(x, y) {
      select(pickAt(x, y));
    },
    onHint() {
      const hint = document.getElementById("hint");
      if (hint) hint.classList.add("is-gone");
    }
  });

  document.querySelectorAll("[data-demo]").forEach((button) => {
    button.addEventListener("click", () => runDemo(button.getAttribute("data-demo")));
  });
  document.querySelectorAll("[data-camera]").forEach((button) => {
    button.addEventListener("click", () => {
      const name = button.getAttribute("data-camera");
      if (name === "top") rig.topView();
      if (name === "reset") rig.reset();
    });
  });

  function runDemo(name) {
    client.previewAll((machine) => {
      if (name === "idle") return { state: "idle", minutes: 0 };
      if (name === "running") return { state: "running", minutes: 4 + (machine.paintedNumber * 3) % 32 };
      if (name === "offline") {
        if (!runDemo.marked && machine.hasCard) {
          runDemo.marked = true;
          return { state: "offline", minutes: 0 };
        }
        return { state: "idle", minutes: 0 };
      }
      const roll = machine.paintedNumber % 5;
      if (roll === 1) return { state: "running", minutes: 24 };
      if (roll === 2) return { state: "running", minutes: 6 };
      if (roll === 3) return { state: "offline", minutes: 0 };
      if (roll === 4) return { state: "unknown", minutes: 0 };
      return { state: "idle", minutes: 0 };
    });
    runDemo.marked = false;
  }

  const badgeTimer = setInterval(paintBadge, 1000);

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else queue();
  });
  window.addEventListener("pagehide", () => {
    if (raf) cancelAnimationFrame(raf);
    clearInterval(badgeTimer);
    client.stop();
    rig.dispose();
    materials.dispose();
    room.dispose();
    disposeGeos();
    renderer.dispose();
  });

  resize();
  queue();

  const ready = client.start().then(() => {
    const coverage = reportCoverage(machines, client);
    window.__phase4.coverage = coverage;
    window.__phase4.loaded = true;
    return coverage;
  });

  window.__phase4 = {
    loaded: false,
    ready,
    getStatus: (id) => client.getStatus(id),
    snapshot: () => client.snapshot(),
    select,
    demo: runDemo,
    pose: () => rig.pose(),
    stats() {
      renderer.render(scene, camera);
      return {
        loadMs: Math.round(loadMs),
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        units: handles.length,
        fixtures: fixtureMeshes.length,
        pixelRatio: renderer.getPixelRatio(),
        fps
      };
    }
  };
  paintBadge();
}

function reportCoverage(machines, client) {
  const gaps = [];
  const counts = {};
  machines.forEach((machine) => {
    const status = client.getStatus(machine.id);
    if (!status || !status.label) gaps.push(machine.id);
    const kind = status ? status.kind : "missing";
    counts[kind] = (counts[kind] || 0) + 1;
  });
  if (!gaps.length) console.info("status map: " + machines.length + " of " + machines.length, counts);
  else console.warn("status map gaps", gaps);
  return { gaps, counts, total: machines.length };
}

function paintBadge() {
  const node = document.getElementById("liveBadge");
  const text = document.querySelector("[data-live-text]");
  if (!node || !text || !window.__phase4 || !window.__phase4.snapshot) return;
  const snap = window.__phase4.snapshot();
  node.classList.toggle("is-stale", snap.stale);
  node.classList.toggle("is-live", !snap.stale && snap.hasData);
  if (!snap.hasData) {
    text.textContent = "Status unavailable";
    return;
  }
  if (snap.stale) {
    text.textContent = "Offline data, last updated " + ago(snap.ageMs);
    return;
  }
  const sec = Math.max(0, Math.round((snap.ageMs || 0) / 1000));
  text.textContent = "Live. Updated " + sec + " sec ago";
}

function ago(ms) {
  if (ms == null || ms < 45000) return "less than 1 min ago";
  const min = Math.round(ms / 60000);
  return min + " min ago";
}

function money(amount) {
  return "$" + Number(amount).toFixed(2);
}

function priceLine(machine) {
  const prices = machine.prices;
  if (!prices) return "";
  if (prices.kind === "single") return money(prices.amount);
  if (prices.kind === "temps") {
    return "Cold " + money(prices.cold) + ", warm " + money(prices.warm) + ", hot " + money(prices.hot);
  }
  if (prices.kind === "timed" && prices.steps && prices.steps.length) {
    const first = prices.steps[0];
    const last = prices.steps[prices.steps.length - 1];
    return money(first.amount) + " for " + first.minutes + " min, up to " + money(last.amount);
  }
  return "";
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

function perfBox() {
  const el = document.createElement("div");
  el.className = "perf";
  document.body.appendChild(el);
  return el;
}
