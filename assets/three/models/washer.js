import {
  Group,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  TorusGeometry,
  Matrix4,
  Euler,
  MeshBasicMaterial
} from "../../vendor/three.min.js";
import { RoundedBoxGeometry } from "../../vendor/three.min.js";
import { numberTexture } from "../materials.js";

export const washerConfig = {
  width: 0.7,
  height: 1.08,
  depth: 0.74,
  foot: 0.04,
  panel: 0.15,
  doorFrac: 0.65,
  corner: 0.014,
  number: "4"
};

const geoCache = new Map();
const euler = new Euler();
const mat4 = new Matrix4();

function cached(key, build) {
  let geo = geoCache.get(key);
  if (!geo) {
    geo = build();
    geoCache.set(key, geo);
  }
  return geo;
}

export function placed(geometry, x, y, z, rx, ry, rz) {
  const g = geometry.clone();
  euler.set(rx || 0, ry || 0, rz || 0);
  mat4.makeRotationFromEuler(euler);
  mat4.setPosition(x || 0, y || 0, z || 0);
  g.applyMatrix4(mat4);
  return g;
}

export function mergeGeos(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let count = 0;
  for (let i = 0; i < geos.length; i++) count += geos[i].getAttribute("position").count;
  const pos = new Float32Array(count * 3);
  const norm = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  let offset = 0;
  for (let g = 0; g < geos.length; g++) {
    const p = geos[g].getAttribute("position");
    const n = geos[g].getAttribute("normal");
    const u = geos[g].getAttribute("uv");
    for (let i = 0; i < p.count; i++) {
      const o = offset + i;
      pos[o * 3] = p.getX(i);
      pos[o * 3 + 1] = p.getY(i);
      pos[o * 3 + 2] = p.getZ(i);
      if (n) {
        norm[o * 3] = n.getX(i);
        norm[o * 3 + 1] = n.getY(i);
        norm[o * 3 + 2] = n.getZ(i);
      }
      if (u) {
        uv[o * 2] = u.getX(i);
        uv[o * 2 + 1] = u.getY(i);
      }
    }
    offset += p.count;
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("normal", new BufferAttribute(norm, 3));
  geo.setAttribute("uv", new BufferAttribute(uv, 2));
  return geo;
}

export function addMerged(parent, geometries, material, pickId) {
  const mesh = new Mesh(mergeGeos(geometries), material);
  mesh.userData.pickId = pickId;
  parent.add(mesh);
  return mesh;
}

function drumGeometry(radius) {
  return cached("drum-" + radius.toFixed(3), () => {
    const r = radius * 0.92;
    const face = new CircleGeometry(r, 28);
    const hub = new CircleGeometry(r * 0.16, 16);
    const parts = [face, placed(hub, 0, 0, 0.004)];
    const rib = new BoxGeometry(r * 0.62, 0.014, 0.01);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      parts.push(placed(rib, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, 0.008, 0, 0, a + Math.PI / 2));
    }
    return mergeGeos(parts);
  });
}

export function doorParts(radius, x, y, z, pickId) {
  const tube = Math.max(0.013, radius * 0.075);
  const ringR = radius + tube * 0.25;
  const chromeGeo = cached("ring-" + ringR.toFixed(3) + "-" + tube.toFixed(3), () => new TorusGeometry(ringR, tube, 8, 40));
  const gasketGeo = cached("gasket-" + radius.toFixed(3), () => new TorusGeometry(radius - tube * 0.2, tube * 0.42, 6, 32));
  const chrome = [placed(chromeGeo, x, y, z)];
  const rubber = [placed(gasketGeo, x, y, z + 0.002)];
  const glassGeo = cached("glass-" + radius.toFixed(3), () => new CircleGeometry(radius, 36));
  const glass = [placed(glassGeo, x, y, z + 0.008)];
  const handle = cached("handle-" + tube.toFixed(3), () => new BoxGeometry(tube * 1.15, radius * 0.38, tube * 1.05));
  const slot = cached("slot-" + tube.toFixed(3), () => new BoxGeometry(tube * 0.55, radius * 0.16, 0.007));
  const hinge = cached("hinge-" + tube.toFixed(3), () => new BoxGeometry(tube * 1.5, tube * 0.55, 0.007));
  chrome.push(placed(handle, x + ringR + tube * 0.15, y, z + tube * 0.35));
  const dark = [
    placed(slot, x + radius * 0.72, y, z + 0.012),
    placed(hinge, x - ringR - tube * 0.1, y + radius * 0.42, z + 0.01),
    placed(hinge, x - ringR - tube * 0.1, y - radius * 0.42, z + 0.01)
  ];
  const pivot = new Group();
  pivot.position.set(x, y, z + 0.001);
  const drum = new Mesh(drumGeometry(radius));
  drum.renderOrder = 1;
  drum.userData.spin = false;
  if (pickId) {
    drum.userData.pickId = pickId;
    pivot.userData.pickId = pickId;
  }
  pivot.add(drum);
  return { chrome, rubber, glass, dark, pivot, drum };
}

function rounded(w, h, d, radius) {
  return cached(["rb", w, h, d, radius].join("-"), () => new RoundedBoxGeometry(w, h, d, 2, radius));
}

function box(w, h, d) {
  return cached(["box", w, h, d].join("-"), () => new BoxGeometry(w, h, d));
}

export function tally(root) {
  let triangles = 0;
  let draws = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    draws += 1;
    const g = obj.geometry;
    triangles += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  });
  return { triangles: Math.round(triangles), draws };
}

export function createWasher(materials, options) {
  const cfg = options.config || washerConfig;
  const pickId = options.pickId || "washer";
  const group = new Group();
  group.name = pickId;
  const paints = { white: materials.white(), steel: materials.steel() };
  let finish = options.finish === "steel" ? "steel" : "white";
  const bodyH = cfg.height - cfg.foot;
  const front = cfg.depth / 2;
  const doorR = (cfg.width * cfg.doorFrac) / 2;
  const doorY = cfg.foot + (bodyH - cfg.panel) * 0.58;
  const doorZ = front + 0.004;
  const buckets = { chrome: [], rubber: [], glass: [], dark: [], paint: [], panel: [], button: [], lcd: [] };

  buckets.paint.push(placed(rounded(cfg.width, bodyH, cfg.depth, cfg.corner), 0, cfg.foot + bodyH / 2, 0));
  buckets.panel.push(placed(
    rounded(cfg.width * 0.92, cfg.panel * 0.7, 0.028, 0.006),
    0,
    cfg.height - cfg.panel * 0.46,
    front - 0.008
  ));
  buckets.lcd.push(placed(
    box(0.09, 0.038, 0.006),
    -cfg.width * 0.22,
    cfg.height - cfg.panel * 0.46,
    front + 0.01
  ));
  buckets.chrome.push(placed(
    box(0.064, 0.042, 0.008),
    cfg.width * 0.28,
    cfg.height - cfg.panel * 0.46,
    front + 0.01
  ));
  const button = cached("washer-button", () => new CylinderGeometry(0.011, 0.011, 0.008, 12));
  for (let i = 0; i < 3; i++) {
    buckets.button.push(placed(button, -0.028 + i * 0.032, cfg.height - cfg.panel * 0.46, front + 0.016, Math.PI / 2, 0, 0));
  }

  const door = doorParts(doorR, 0, doorY, doorZ, pickId);
  buckets.chrome.push.apply(buckets.chrome, door.chrome);
  buckets.rubber.push.apply(buckets.rubber, door.rubber);
  buckets.glass.push.apply(buckets.glass, door.glass);
  buckets.dark.push.apply(buckets.dark, door.dark);
  group.add(door.pivot);

  const foot = cached("washer-foot", () => new BoxGeometry(0.05, cfg.foot, 0.055));
  const insetX = cfg.width / 2 - 0.06;
  const insetZ = cfg.depth / 2 - 0.08;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((sign) => {
    buckets.dark.push(placed(foot, sign[0] * insetX, cfg.foot / 2, sign[1] * insetZ));
  });

  const paintMesh = addMerged(group, buckets.paint, paints[finish], pickId);
  addMerged(group, buckets.panel, materials.panel, pickId);
  addMerged(group, buckets.chrome, materials.chrome, pickId);
  addMerged(group, buckets.rubber, materials.rubber, pickId);
  const glassMesh = addMerged(group, buckets.glass, materials.glass, pickId);
  glassMesh.renderOrder = 2;
  addMerged(group, buckets.dark, materials.dark, pickId);
  addMerged(group, buckets.button, materials.button, pickId);
  addMerged(group, buckets.lcd, materials.lcd, pickId);

  const statusMat = materials.status();
  const status = new Mesh(box(0.22, 0.01, 0.006), statusMat);
  status.position.set(0, cfg.height - cfg.panel * 0.62, front + 0.018);
  status.userData.pickId = pickId;
  group.add(status);

  const numMat = new MeshBasicMaterial({
    map: numberTexture(options.number || cfg.number),
    transparent: true,
    depthWrite: false,
    toneMapped: false
  });
  const plate = new Mesh(box(0.075, 0.064, 0.004), numMat);
  plate.position.set(cfg.width / 2 - 0.075, cfg.foot + 0.11, front + 0.01);
  plate.userData.pickId = pickId;
  group.add(plate);

  door.drum.material = materials.drum;

  function setSelected(on) {
    const mat = paints[finish];
    mat.emissive.set(on ? 0xd5dde8 : 0x000000);
    mat.emissiveIntensity = on ? 0.34 : 0;
  }

  group.userData.pickId = pickId;
  group.userData.metrics = tally(group);
  return {
    group,
    drum: door.drum,
    statusMat,
    anchor: { x: 0, y: cfg.height + 0.05, z: front },
    setFinish(name) {
      finish = name === "steel" ? "steel" : "white";
      paintMesh.material = paints[finish];
    },
    setSelected,
    finish: () => finish
  };
}
