import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  HemisphereLight,
  DirectionalLight,
  AmbientLight,
  Mesh,
  PlaneGeometry,
  Raycaster,
  Vector3,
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
import { disposeGeos } from "./models/geos.js";
import {
  groupMachines,
  floorBounds,
  resolveStatus,
  machineTitle,
  SCALE
} from "./storeMath.js";

export function start(cap, loadMs) {
  const stage = document.getElementById("stage");
  const machines = window.MACHINES || [];
  const fixtures = window.FIXTURES || [];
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
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x14171c, 1);
  stage.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.08, 80);
  const materials = createStoreMaterials(renderer, scene);
  const hemi = new HemisphereLight(0xd7dee6, 0x2a2e32, 0.72);
  const key = new DirectionalLight(0xfff4e8, 1.65);
  key.position.set(7, 14, 12);
  scene.add(hemi, key, new AmbientLight(0xffffff, 0.16));

  const bounds = floorBounds();
  const floor = new Mesh(
    new PlaneGeometry(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ),
    materials.floor
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
  scene.add(floor);

  const washers = addFrontLoaders(scene, grouped.washers, materials);
  const stacks = addStackedDryers(scene, grouped.pairs, materials);
  const singles = addSingleDryers(scene, grouped.singles, materials);
  const fixtureMeshes = addFixtures(scene, fixtures, materials);
  const handles = washers.handles.concat(stacks.handles, singles.handles);
  const byId = new Map(handles.map((handle) => [handle.id, handle]));
  addNumbers(scene, materials.number, handles.map((handle) => handle.number));

  const pickMeshes = [];
  handles.forEach((handle) => {
    handle.meshRoles.forEach((role) => {
      if (role.mesh && pickMeshes.indexOf(role.mesh) < 0) pickMeshes.push(role.mesh);
    });
  });

  let selected = null;
  const raycaster = new Raycaster();
  const pointer = { x: 0, y: 0 };
  const popover = document.getElementById("popover");
  const popTitle = popover.querySelector("[data-title]");
  const popStatus = popover.querySelector("[data-status]");

  function flushAll() {
    washers.flush();
    stacks.flush();
    singles.flush();
  }

  function paint(handle) {
    handle.apply(handle.view, selected === handle.id);
  }

  function setStatus(id, state, minutesLeft) {
    const handle = byId.get(id);
    if (!handle) return;
    handle.view = resolveStatus(handle.machine, state, minutesLeft);
    paint(handle);
    flushAll();
    if (selected === id) placePopover(handle);
    queue();
  }

  function writeAll(specFor) {
    handles.forEach((handle) => {
      const spec = specFor(handle.machine);
      handle.view = resolveStatus(handle.machine, spec.state, spec.minutes);
      paint(handle);
    });
    flushAll();
    if (selected) placePopover(byId.get(selected));
    queue();
  }

  handles.forEach((handle) => {
    handle.view = resolveStatus(handle.machine, "idle", 0);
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
    handles.forEach(paint);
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
    popTitle.textContent = machineTitle(handle.machine);
    const view = handle.view;
    popStatus.textContent = view.minutes === null ? view.label : "Running, " + view.minutes + " min left";
    const rect = stage.getBoundingClientRect();
    const point = handle.anchor.clone();
    point.project(camera);
    const x = (point.x * 0.5 + 0.5) * rect.width;
    const y = (-point.y * 0.5 + 0.5) * rect.height;
    popover.hidden = point.z > 1;
    const left = x > rect.width - 150 ? x - 148 : x + 12;
    popover.style.left = Math.max(8, left) + "px";
    popover.style.top = Math.max(8, y - 18) + "px";
  }

  let raf = 0;
  let dirty = true;
  let frames = 0;
  let fpsStamp = performance.now();
  let lastFrame = 0;
  let fps = 0;
  const perf = cap.perf ? perfBox() : null;

  function queue() {
    dirty = true;
    if (!document.hidden && !raf) raf = requestAnimationFrame(loop);
  }

  function requestFrame() {
    if (!document.hidden && !raf) raf = requestAnimationFrame(loop);
  }

  function loop(now) {
    raf = 0;
    const moving = rig.update();
    if (moving || dirty) {
      if (selected) placePopover(byId.get(selected));
      renderer.render(scene, camera);
      dirty = false;
      sample(now);
    }
    if (moving) requestFrame();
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
      "textures " + textureKB() + " KB",
      "load " + Math.round(loadMs) + " ms",
      "units " + handles.length,
      "pixel ratio " + renderer.getPixelRatio()
    ].join("\n");
  }

  function textureKB() {
    const seen = new Set();
    let bytes = 0;
    scene.traverse((obj) => {
      const list = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      list.forEach((mat) => {
        ["map", "normalMap"].forEach((keyName) => {
          const tex = mat[keyName];
          if (!tex || !tex.image || seen.has(tex.uuid)) return;
          seen.add(tex.uuid);
          bytes += (tex.image.width || 0) * (tex.image.height || 0) * 4;
        });
      });
    });
    return Math.round(bytes / 1024);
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
    bounds,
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
    if (name === "idle") {
      writeAll(() => ({ state: "idle", minutes: 0 }));
      return;
    }
    if (name === "running") {
      writeAll((machine) => ({
        state: "running",
        minutes: 4 + (machine.paintedNumber * 3) % 32
      }));
      return;
    }
    if (name === "offline") {
      let marked = false;
      writeAll((machine) => {
        if (!marked && machine.hasCard) {
          marked = true;
          return { state: "offline", minutes: 0 };
        }
        return { state: "idle", minutes: 0 };
      });
      return;
    }
    writeAll((machine) => {
      const roll = machine.paintedNumber % 5;
      if (roll === 1) return { state: "running", minutes: 24 };
      if (roll === 2) return { state: "running", minutes: 6 };
      if (roll === 3) return { state: "offline", minutes: 0 };
      if (roll === 4) return { state: "unknown", minutes: 0 };
      return { state: "idle", minutes: 0 };
    });
  }

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else queue();
  });
  window.addEventListener("pagehide", () => {
    if (raf) cancelAnimationFrame(raf);
    rig.dispose();
    materials.dispose();
    disposeGeos();
    renderer.dispose();
    scene.traverse((obj) => {
      if (obj.geometry && obj.geometry !== floor.geometry) obj.geometry.dispose();
    });
    floor.geometry.dispose();
  });

  resize();
  queue();

  window.__phase2 = {
    loaded: true,
    setStatus,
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
        washers: grouped.washers.length,
        stacks: grouped.pairs.length,
        singles: grouped.singles.length,
        fixtures: fixtureMeshes.length,
        pixelRatio: renderer.getPixelRatio(),
        fps
      };
    }
  };
}

function perfBox() {
  const el = document.createElement("div");
  el.className = "perf";
  document.body.appendChild(el);
  return el;
}
