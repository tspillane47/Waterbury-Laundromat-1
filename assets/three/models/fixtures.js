import {
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  CanvasTexture,
  SRGBColorSpace,
  Quaternion
} from "../../vendor/three.min.js";
import { SCALE, COUNTER_NOTCH } from "../storeMath.js";

const identity = new Quaternion();

export function addFixtures(scene, fixtures, materials, options) {
  const detailed = !!(options && options.detailed);
  const meshes = [];
  const floor = window.FLOOR.floor;
  fixtures.forEach((item) => {
    // The detailed store pass draws these from the photos instead.
    if (detailed && (item.kind === "box" || item.kind === "chair" || item.kind === "table")) return;
    if (item.kind === "box") meshes.push(boxFixture(scene, item, materials));
    else if (item.kind === "counter") meshes.push.apply(meshes, counterFixture(scene, item, materials));
    else if (item.kind === "chair") meshes.push(chairFixture(scene, item, materials));
    else if (item.kind === "table") meshes.push(tableFixture(scene, item, materials));
    else if (item.kind === "windows") meshes.push(windowFixture(scene, item, materials));
    else if (item.kind === "door") meshes.push(doorFixture(scene, item, materials, floor));
    else if (item.kind === "label") meshes.push(labelFixture(scene, item, materials));
  });
  return meshes.filter(Boolean);
}

function addBox(scene, material, x, y, z, w, h, d) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.quaternion.copy(identity);
  scene.add(mesh);
  return mesh;
}

function boxFixture(scene, item, materials) {
  const material = item.variant === "soap" ? materials.wood : materials.fixture;
  const height = item.variant === "office" ? 1.05 : 0.86;
  return addBox(
    scene,
    material,
    (item.x + item.w / 2) * SCALE,
    height / 2,
    (item.y + item.h / 2) * SCALE,
    item.w * SCALE,
    height,
    item.h * SCALE
  );
}

function counterFixture(scene, item, materials) {
  const right = item.x + item.shortW;
  const longLeft = right - item.longW;
  const bend = item.y + item.longH - item.shortH;
  const height = 0.92;
  const long = addBox(
    scene,
    materials.wood,
    (longLeft + item.longW / 2) * SCALE,
    height / 2,
    (item.y + item.longH / 2) * SCALE,
    item.longW * SCALE,
    height,
    item.longH * SCALE
  );
  const shortW = longLeft - item.x;
  const short = addBox(
    scene,
    materials.wood,
    (item.x + COUNTER_NOTCH + (shortW - COUNTER_NOTCH) / 2) * SCALE,
    height / 2,
    (bend + item.shortH / 2) * SCALE,
    (shortW - COUNTER_NOTCH) * SCALE,
    height,
    item.shortH * SCALE
  );
  return [long, short];
}

function chairFixture(scene, item, materials) {
  const material = item.variant === "black" ? materials.chairDark : materials.chair;
  const height = item.variant === "black" ? 0.5 : 0.46;
  return addBox(
    scene,
    material,
    (item.x + item.w / 2) * SCALE,
    height / 2,
    (item.y + item.h / 2) * SCALE,
    item.w * SCALE * 0.82,
    height,
    item.h * SCALE * 0.82
  );
}

function tableFixture(scene, item, materials) {
  return addBox(
    scene,
    materials.wood,
    (item.x + item.w / 2) * SCALE,
    0.22,
    (item.y + item.h / 2) * SCALE,
    item.w * SCALE,
    0.44,
    item.h * SCALE
  );
}

function windowFixture(scene, item, materials) {
  return addBox(
    scene,
    materials.glass,
    (item.x + item.w / 2) * SCALE,
    0.04,
    (item.y + item.h / 2) * SCALE,
    item.w * SCALE,
    0.08,
    Math.max(0.04, item.h * SCALE)
  );
}

function doorFixture(scene, item, materials, floor) {
  const y = floor.y + floor.h - 8;
  return addBox(
    scene,
    materials.fixture,
    (item.x + item.w / 2) * SCALE,
    0.55,
    (y + 8) * SCALE,
    item.w * SCALE,
    1.1,
    0.06
  );
}

function labelFixture(scene, item, materials) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = "#d5dde6";
  ctx.font = "600 28px Arial, Helvetica, sans-serif";
  ctx.textAlign = item.anchor === "start" ? "left" : "center";
  ctx.textBaseline = "middle";
  ctx.fillText(item.text, item.anchor === "start" ? 8 : 128, 34);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = materials.label.clone();
  material.map = map;
  const mesh = new Mesh(new PlaneGeometry(0.9, 0.22), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(item.x * SCALE, 0.02, item.y * SCALE);
  scene.add(mesh);
  return mesh;
}
