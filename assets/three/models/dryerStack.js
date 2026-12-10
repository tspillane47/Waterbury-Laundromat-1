import { Group, Mesh, BoxGeometry } from "../../vendor/three.min.js";
import { RoundedBoxGeometry } from "../../vendor/three.min.js";
import { numberTexture } from "../materials.js";
import { MeshBasicMaterial } from "../../vendor/three.min.js";
import { placed, doorParts, addMerged, tally } from "./washer.js";

export const dryerConfig = {
  width: 0.71,
  height: 1.86,
  depth: 0.78,
  foot: 0.04,
  doorFrac: 0.62,
  corner: 0.012,
  control: 0.11,
  numberTop: "7",
  numberBottom: "8"
};

function box(w, h, d) {
  return new BoxGeometry(w, h, d);
}

export function createDryerStack(materials, options) {
  const cfg = options.config || dryerConfig;
  const group = new Group();
  group.name = "dryer";
  const pocketH = (cfg.height - cfg.foot) / 2;
  const seam = cfg.foot + pocketH;
  const front = cfg.depth / 2;
  const doorR = (cfg.width * cfg.doorFrac) / 2;
  const topPaint = materials.white();
  const bottomPaint = materials.white();
  const buckets = { chrome: [], rubber: [], glass: [], dark: [], panel: [], button: [] };
  const drums = [];
  const status = [];

  function pocket(baseY, paint, number, controlOnBottom) {
    const body = new RoundedBoxGeometry(cfg.width, pocketH - 0.01, cfg.depth, 2, cfg.corner);
    const mesh = new Mesh(body, paint);
    mesh.position.set(0, baseY + pocketH / 2, 0);
    group.add(mesh);
    const controlY = controlOnBottom
      ? baseY + cfg.control * 0.55
      : baseY + pocketH - cfg.control * 0.55;
    const doorZone = pocketH - cfg.control;
    const doorY = controlOnBottom
      ? baseY + cfg.control + doorZone * 0.5
      : baseY + doorZone * 0.46;
    buckets.panel.push(placed(
      new RoundedBoxGeometry(cfg.width * 0.9, cfg.control * 0.62, 0.026, 2, 0.005),
      0,
      controlY,
      front - 0.006
    ));
    const button = new BoxGeometry(0.016, 0.016, 0.008);
    for (let i = 0; i < 3; i++) {
      buckets.button.push(placed(button, -0.04 + i * 0.028, controlY, front + 0.012));
    }
    const door = doorParts(doorR, 0, doorY, front + 0.004, null);
    buckets.chrome.push.apply(buckets.chrome, door.chrome);
    buckets.rubber.push.apply(buckets.rubber, door.rubber);
    buckets.glass.push.apply(buckets.glass, door.glass);
    buckets.dark.push.apply(buckets.dark, door.dark);
    group.add(door.pivot);
    door.drum.material = materials.drum;
    drums.push(door.drum);

    const statusMat = materials.status();
    const bar = new Mesh(box(0.13, 0.012, 0.006), statusMat);
    bar.position.set(0.16, controlY, front + 0.016);
    group.add(bar);
    status.push(statusMat);

    const plate = new Mesh(box(0.07, 0.06, 0.004), new MeshBasicMaterial({
      map: numberTexture(number),
      transparent: true,
      depthWrite: false,
      toneMapped: false
    }));
    plate.position.set(-cfg.width / 2 + 0.07, doorY, front + 0.012);
    group.add(plate);
    return doorY;
  }

  const topDoorY = pocket(seam, topPaint, cfg.numberTop, true);
  const bottomDoorY = pocket(cfg.foot, bottomPaint, cfg.numberBottom, false);

  const foot = box(0.055, cfg.foot, 0.06);
  const insetX = cfg.width / 2 - 0.07;
  const insetZ = cfg.depth / 2 - 0.09;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((sign) => {
    buckets.dark.push(placed(foot, sign[0] * insetX, cfg.foot / 2, sign[1] * insetZ));
  });

  addMerged(group, buckets.panel, materials.panel);
  addMerged(group, buckets.chrome, materials.chrome);
  addMerged(group, buckets.rubber, materials.rubber);
  const glassMesh = addMerged(group, buckets.glass, materials.glass);
  glassMesh.renderOrder = 2;
  addMerged(group, buckets.dark, materials.dark);
  addMerged(group, buckets.button, materials.button);

  const paints = { "dryer-top": topPaint, "dryer-bottom": bottomPaint };
  function setSelected(id, on) {
    const mat = paints[id];
    if (!mat) return;
    mat.emissive.set(on ? 0xd5dde8 : 0x000000);
    mat.emissiveIntensity = on ? 0.34 : 0;
  }

  group.userData.splitY = seam;
  group.userData.highId = "dryer-top";
  group.userData.lowId = "dryer-bottom";
  group.userData.metrics = tally(group);

  return {
    group,
    drums,
    statusMats: status,
    anchors: {
      "dryer-top": { x: 0, y: topDoorY + doorR + 0.1, z: front },
      "dryer-bottom": { x: 0, y: bottomDoorY + doorR + 0.08, z: front }
    },
    setSelected
  };
}
