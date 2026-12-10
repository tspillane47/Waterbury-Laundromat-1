import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  Group,
  Mesh,
  PlaneGeometry,
  BoxGeometry,
  Vector3,
  Raycaster,
  SRGBColorSpace,
  ACESFilmicToneMapping,
  OrbitControls
} from "../vendor/three.min.js";
import { createMaterials } from "./materials.js";
import { addLights, addEnvironment } from "./environment.js";
import { createWasher, washerConfig } from "./models/washer.js";
import { createDryerStack, dryerConfig } from "./models/dryerStack.js";
import { bindControls, createLabels, setLabel, perfBox } from "./ui.js";

const STATES = {
  open: { color: 0x2c8a4e, label: "Open", tone: "open", spin: false },
  run24: { color: 0x2c64b8, label: "24 min", tone: "run", spin: true },
  run6: { color: 0xb47a2e, label: "6 min", tone: "soon", spin: true },
  unknown: { color: 0x8a9096, label: "No live status", tone: "unknown", spin: false },
  offline: { color: 0xa33b3b, label: "Offline", tone: "offline", spin: false }
};

const POSES = {
  perspective: { pos: [0.42, 1.14, 2.55], target: [0.06, 0.9, -0.4] },
  overhead: { pos: [0.06, 4.05, 0.72], target: [0.06, 0.15, -0.48] },
  close: { pos: [0.95, 1.22, 1.35], target: [0.58, 1.08, -0.42] }
};

export function start(cap, loadMs) {
  const stage = document.getElementById("stage");
  const labelRoot = document.getElementById("labels");
  const materials = createMaterials();
  const renderer = new WebGLRenderer({
    antialias: !cap.weak,
    alpha: false,
    powerPreference: "high-performance"
  });
  const ratioCap = cap.saveData ? 1 : (cap.weak ? 1.5 : 2);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratioCap));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0xe4e0d8, 1);
  stage.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.08, 40);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !cap.reduced;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.85;
  controls.maxDistance = 7;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI / 2 - 0.06;
  controls.target.set(0.06, 0.9, -0.4);
  camera.position.set(0.42, 1.14, 2.55);
  controls.update();

  addLights(scene);
  const env = addEnvironment(renderer, scene);
  buildRoom(scene, materials);

  const washer = createWasher(materials, { config: washerConfig, pickId: "washer", number: "4" });
  washer.group.position.set(-0.58, 0, -0.48);
  scene.add(washer.group);
  const dryer = createDryerStack(materials, { config: dryerConfig });
  dryer.group.position.set(0.58, 0, -0.46);
  scene.add(dryer.group);
  addBlob(scene, materials, washer.group.position, 0.95, 0.85);
  addBlob(scene, materials, dryer.group.position, 1.05, 0.95);

  let raf = 0;
  let last = performance.now();
  let tween = null;
  let primed = false;
  let dirty = false;
  const labels = createLabels(labelRoot);
  const units = {
    washer: { status: "run24", mat: washer.statusMat, drum: washer.drum, anchor: washer.anchor, object: washer.group },
    "dryer-top": { status: "open", mat: dryer.statusMats[0], drum: dryer.drums[0], anchor: dryer.anchors["dryer-top"], object: dryer.group },
    "dryer-bottom": { status: "run6", mat: dryer.statusMats[1], drum: dryer.drums[1], anchor: dryer.anchors["dryer-bottom"], object: dryer.group }
  };
  const selected = { id: null };
  applyAll();

  const raycaster = new Raycaster();
  const pointerNdc = { x: 0, y: 0 };
  const world = new Vector3();
  let pointerDown = null;
  renderer.domElement.addEventListener("pointerdown", (event) => {
    pointerDown = { x: event.clientX, y: event.clientY };
  });
  renderer.domElement.addEventListener("pointerup", (event) => {
    if (!pointerDown) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    pointerDown = null;
    if (dx * dx + dy * dy > 16) return;
    select(pick(event));
  });

  let frames = 0;
  let fpsStamp = performance.now();
  let fps = 0;
  const perf = cap.perf ? perfBox() : null;
  const home = { pos: camera.position.clone(), target: controls.target.clone() };

  function applyStatus(id) {
    const unit = units[id];
    const state = STATES[unit.status];
    unit.mat.color.setHex(state.color);
    unit.mat.emissive.setHex(state.color);
    unit.mat.emissiveIntensity = 0.42;
    unit.drum.userData.spin = state.spin && !cap.reduced;
    setLabel(labels[id], state.label, state.tone);
  }

  function applyAll() {
    Object.keys(units).forEach(applyStatus);
    queue();
  }

  function select(id) {
    if (selected.id === id) id = null;
    selected.id = id;
    washer.setSelected(id === "washer");
    dryer.setSelected("dryer-top", id === "dryer-top");
    dryer.setSelected("dryer-bottom", id === "dryer-bottom");
    queue();
  }

  function pick(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects([washer.group, dryer.group], true);
    for (let i = 0; i < hits.length; i++) {
      const id = resolveHit(hits[i]);
      if (id) return id;
    }
    return null;
  }

  function resolveHit(hit) {
    let obj = hit.object;
    while (obj) {
      if (obj.userData.pickId) return obj.userData.pickId;
      if (typeof obj.userData.splitY === "number") {
        obj.worldToLocal(world.copy(hit.point));
        return world.y >= obj.userData.splitY ? obj.userData.highId : obj.userData.lowId;
      }
      obj = obj.parent;
    }
    return null;
  }

  function resize() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    queue();
  }

  function placeLabels() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    Object.keys(units).forEach((id) => {
      const unit = units[id];
      const el = labels[id];
      unit.object.localToWorld(world.set(unit.anchor.x, unit.anchor.y, unit.anchor.z));
      world.project(camera);
      if (world.z > 1) {
        el.style.opacity = "0";
        return;
      }
      el.style.opacity = "1";
      const x = (world.x * 0.5 + 0.5) * w;
      const y = (-world.y * 0.5 + 0.5) * h;
      el.style.transform = "translate(-50%, -130%) translate(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px)";
    });
  }

  function goTo(name) {
    const pose = POSES[name];
    if (!pose) return;
    const pos = new Vector3(pose.pos[0], pose.pos[1], pose.pos[2]);
    const target = new Vector3(pose.target[0], pose.target[1], pose.target[2]);
    if (cap.reduced) {
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      queue();
      return;
    }
    tween = {
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      pos,
      target,
      start: performance.now(),
      ms: 700
    };
    queue();
  }

  function stepTween(now) {
    if (!tween) return false;
    const t = Math.min(1, (now - tween.start) / tween.ms);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    camera.position.lerpVectors(tween.fromPos, tween.pos, e);
    controls.target.lerpVectors(tween.fromTarget, tween.target, e);
    camera.lookAt(controls.target);
    if (t >= 1) tween = null;
    return true;
  }

  function requestFrame() {
    if (document.hidden) return;
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function queue() {
    dirty = true;
    requestFrame();
  }

  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const moved = controls.update();
    if (controls.target.y < 0.12) controls.target.y = 0.12;
    if (camera.position.y < 0.2) camera.position.y = 0.2;
    let spinning = false;
    Object.keys(units).forEach((id) => {
      const drum = units[id].drum;
      if (drum.userData.spin) {
        drum.rotation.z += dt * 0.45;
        spinning = true;
      }
    });
    const easing = stepTween(now);
    if (moved || spinning || easing || dirty || !primed) {
      primed = true;
      dirty = false;
      placeLabels();
      renderer.render(scene, camera);
      sample(now);
    }
    if (moved || spinning || easing || tween) requestFrame();
  }

  function sample(now) {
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
      "washer " + washer.group.userData.metrics.triangles + " tris / " + washer.group.userData.metrics.draws + " draws",
      "dryer " + dryer.group.userData.metrics.triangles + " tris / " + dryer.group.userData.metrics.draws + " draws"
    ].join("\n");
  }

  function textureKB() {
    const seen = new Set();
    let bytes = 0;
    scene.traverse((obj) => {
      const list = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      list.forEach((mat) => {
        ["map", "normalMap"].forEach((key) => {
          const tex = mat[key];
          if (!tex || !tex.image || seen.has(tex.uuid)) return;
          seen.add(tex.uuid);
          bytes += (tex.image.width || 0) * (tex.image.height || 0) * 4;
        });
      });
    });
    return Math.round(bytes / 1024);
  }

  function stats() {
    placeLabels();
    renderer.render(scene, camera);
    return {
      loadMs: Math.round(loadMs),
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      washer: washer.group.userData.metrics,
      dryer: dryer.group.userData.metrics,
      pixelRatio: renderer.getPixelRatio(),
      fps
    };
  }

  bindControls({
    view(name) {
      if (name === "reset") {
        if (cap.reduced) {
          camera.position.copy(home.pos);
          controls.target.copy(home.target);
          camera.lookAt(controls.target);
          controls.update();
          queue();
          return;
        }
        tween = {
          fromPos: camera.position.clone(),
          fromTarget: controls.target.clone(),
          pos: home.pos.clone(),
          target: home.target.clone(),
          start: performance.now(),
          ms: 700
        };
        queue();
        return;
      }
      goTo(name);
    },
    state(id, name) {
      if (!units[id] || !STATES[name]) return;
      units[id].status = name;
      applyStatus(id);
      queue();
    },
    finish(name) {
      washer.setFinish(name);
      if (selected.id === "washer") washer.setSelected(true);
      queue();
    }
  });

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else {
      last = performance.now();
      queue();
    }
  });
  controls.addEventListener("start", queue);
  controls.addEventListener("change", queue);
  window.addEventListener("pagehide", dispose);

  function dispose() {
    if (raf) cancelAnimationFrame(raf);
    env.dispose();
    renderer.dispose();
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const list = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      list.forEach((mat) => {
        if (mat.map) mat.map.dispose();
        if (mat.normalMap) mat.normalMap.dispose();
        mat.dispose();
      });
    });
  }

  resize();
  queue();
  window.__poc = {
    setState(id, name) {
      units[id].status = name;
      applyStatus(id);
      queue();
    },
    setView: goTo,
    select,
    stats,
    pose() {
      return {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
        tx: controls.target.x,
        ty: controls.target.y,
        tz: controls.target.z
      };
    },
    spin() {
      return {
        washer: washer.drum.rotation.z,
        top: dryer.drums[0].rotation.z,
        bottom: dryer.drums[1].rotation.z,
        selected: selected.id
      };
    },
    loaded: true
  };
}

function buildRoom(scene, materials) {
  const floor = new Mesh(new PlaneGeometry(4.6, 3.8), materials.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0.1, 0, -0.2);
  scene.add(floor);

  const blue = new Mesh(new BoxGeometry(3.4, 1.55, 0.08), materials.wall);
  blue.position.set(0.15, 1.62, -1.42);
  const wood = new Mesh(new BoxGeometry(3.4, 0.82, 0.08), materials.wood);
  wood.position.set(0.15, 0.41, -1.42);
  const trim = new Mesh(new BoxGeometry(3.4, 0.025, 0.09), materials.trim);
  trim.position.set(0.15, 0.83, -1.41);
  const sideBlue = new Mesh(new BoxGeometry(0.08, 1.55, 2.2), materials.wall);
  sideBlue.position.set(-1.5, 1.62, -0.35);
  const sideWood = new Mesh(new BoxGeometry(0.08, 0.82, 2.2), materials.wood);
  sideWood.position.set(-1.5, 0.41, -0.35);
  const sideTrim = new Mesh(new BoxGeometry(0.09, 0.025, 2.2), materials.trim);
  sideTrim.position.set(-1.49, 0.83, -0.35);
  scene.add(blue, wood, trim, sideBlue, sideWood, sideTrim);
}

function addBlob(scene, materials, position, w, d) {
  const mesh = new Mesh(new PlaneGeometry(w, d), materials.shadow);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(position.x, 0.004, position.z);
  scene.add(mesh);
}
