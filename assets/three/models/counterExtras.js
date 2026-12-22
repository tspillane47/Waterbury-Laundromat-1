import {
  Group,
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  CanvasTexture,
  SRGBColorSpace,
  MeshStandardMaterial,
  MeshBasicMaterial,
  DoubleSide
} from "../../vendor/three.min.js";
import { SCALE } from "../storeMath.js";

const COUNTER_TOP = 0.9575;

function canvasTex(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function std(color, rough, metal) {
  return new MeshStandardMaterial({ color, roughness: rough, metalness: metal || 0, side: DoubleSide });
}

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function fabric(base, line) {
  return new MeshStandardMaterial({
    roughness: 0.92,
    map: canvasTex(64, 64, (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = line;
      for (let i = 0; i < w; i += 4) ctx.fillRect(i, 0, 1, h);
      for (let j = 0; j < h; j += 4) ctx.fillRect(0, j, w, 1);
    })
  });
}

// A canvas laundry sack slumped against the counter, neck gathered with a drawstring.
function addSack(scene, spot, cloth, cord, withPrint) {
  const group = new Group();
  group.position.set(spot.x, 0, spot.z);
  group.rotation.y = spot.yaw || 0;
  group.rotation.z = 0.16;
  const body = new Mesh(new SphereGeometry(0.26, 20, 14), cloth);
  body.scale.set(0.95, 1.1, 0.86);
  body.position.y = 0.29;
  group.add(body);
  // Slumped lumps of laundry.
  [[0.08, 0.22, 0.12, 0.15], [-0.1, 0.4, -0.06, 0.13], [0.05, 0.12, -0.15, 0.13]].forEach((l) => {
    const lump = new Mesh(new SphereGeometry(l[3], 12, 10), cloth);
    lump.position.set(l[0], l[1], l[2]);
    group.add(lump);
  });
  const shoulder = new Mesh(new CylinderGeometry(0.05, 0.17, 0.2, 14, 1, true), cloth);
  shoulder.position.y = 0.6;
  group.add(shoulder);
  const ruffle = new Mesh(new CylinderGeometry(0.115, 0.05, 0.14, 14, 1, true), cloth);
  ruffle.position.y = 0.77;
  group.add(ruffle);
  const ring = new Mesh(new TorusGeometry(0.058, 0.009, 6, 16), cord);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.69;
  group.add(ring);
  const knot = new Mesh(new SphereGeometry(0.016, 8, 6), cord);
  knot.position.set(0.058, 0.69, 0);
  group.add(knot);
  [[0.1, 0.62, 0.2], [0.13, 0.56, -0.25]].forEach((e) => {
    const tail = new Mesh(new BoxGeometry(0.008, 0.13, 0.008), cord);
    tail.position.set(0.062 + e[0] * 0.2, e[1], 0.0);
    tail.rotation.z = e[2];
    group.add(tail);
    const tip = new Mesh(new SphereGeometry(0.01, 6, 5), cord);
    tip.position.set(tail.position.x + Math.sin(-e[2]) * 0.062, e[1] - 0.062, 0);
    group.add(tip);
  });
  if (withPrint) {
    const print = new Mesh(new PlaneGeometry(0.2, 0.1), new MeshStandardMaterial({
      transparent: true,
      roughness: 0.9,
      map: canvasTex(256, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "#1c3f73";
        ctx.textAlign = "center";
        ctx.font = "800 44px Arial, Helvetica, sans-serif";
        ctx.fillText("LAUNDRY", w / 2, 58);
        ctx.font = "600 22px Arial, Helvetica, sans-serif";
        ctx.fillText("Waterbury, VT", w / 2, 94);
      })
    }));
    print.rotation.y = Math.PI / 2;
    print.position.set(0.255, 0.33, 0);
    group.add(print);
  }
  scene.add(group);
}

function billTexture() {
  return canvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = "#a9c79a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#4f7a45";
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = "#c9ddb9";
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, 20, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#3d6b36";
    ctx.font = "800 20px Georgia, serif";
    ctx.fillText("1", 12, 28);
    ctx.fillText("1", w - 24, h - 14);
  });
}

// Small teal bowl with loose change and a few dollar bills.
function addChangeBowl(scene, spot) {
  const group = new Group();
  group.position.set(spot.x, COUNTER_TOP, spot.z);
  const teal = std(0x7fcfc4, 0.28, 0.05);
  const bowl = new Mesh(new SphereGeometry(0.1, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), teal);
  bowl.scale.set(1, 0.6, 1);
  bowl.position.y = 0.068;
  group.add(bowl);
  const rim = new Mesh(new TorusGeometry(0.1, 0.006, 8, 28), teal);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.068;
  group.add(rim);
  const foot = new Mesh(new CylinderGeometry(0.04, 0.045, 0.012, 16), teal);
  foot.position.y = 0.006;
  group.add(foot);
  const rand = seeded(91);
  const metals = [std(0xcfd4d8, 0.3, 0.8), std(0xb87333, 0.35, 0.7), std(0xdcb54d, 0.3, 0.8)];
  for (let i = 0; i < 20; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 0.068;
    const coin = new Mesh(new CylinderGeometry(0.0125 + rand() * 0.004, 0.0125, 0.0025, 12), metals[i % 3]);
    coin.position.set(Math.cos(a) * r, 0.02 + rand() * 0.012, Math.sin(a) * r);
    coin.rotation.set((rand() - 0.5) * 0.7, 0, (rand() - 0.5) * 0.7);
    group.add(coin);
  }
  const bill = new MeshStandardMaterial({ roughness: 0.85, map: billTexture(), side: DoubleSide });
  [[-0.03, 0.05, 0.02, 0.55, 0.3], [0.025, 0.058, -0.015, -0.5, -0.4], [0.0, 0.045, 0.045, 0.2, 1.2]].forEach((b) => {
    const half = new Group();
    half.position.set(b[0], b[1], b[2]);
    half.rotation.set(b[3] * 0.4, b[4], b[3]);
    [-1, 1].forEach((side) => {
      const sheet = new Mesh(new PlaneGeometry(0.066, 0.066), bill);
      sheet.rotation.set(-Math.PI / 2 + side * 0.28, 0, 0);
      sheet.position.set(0, 0, side * 0.03);
      sheet.rotation.order = "XYZ";
      half.add(sheet);
    });
    group.add(half);
  });
  scene.add(group);
}

export function addCounterExtras(scene, fixtures) {
  const c = fixtures.find((item) => item.kind === "counter");
  if (!c) return;
  const longLeft = (c.x + c.shortW - c.longW) * SCALE;
  const longCx = (c.x + c.shortW - c.longW / 2) * SCALE;
  addChangeBowl(scene, { x: longCx + 0.2, z: (c.y + 30) * SCALE });
  const cream = fabric("#d9cdb0", "#c4b793");
  const blue = fabric("#2f5f9e", "#244b80");
  const rope = std(0xf0ece0, 0.8, 0);
  const rope2 = std(0xd8d2c0, 0.8, 0);
  addSack(scene, { x: longLeft - 0.3, z: (c.y + 150) * SCALE, yaw: Math.PI }, cream, rope2, true);
  addSack(scene, { x: longLeft - 0.28, z: (c.y + 205) * SCALE, yaw: Math.PI + 0.45 }, blue, rope, false);
}

function greenHalo() {
  return canvasTex(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(90,255,40,1)");
    g.addColorStop(0.35, "rgba(60,255,30,0.4)");
    g.addColorStop(1, "rgba(40,255,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// Two black bill acceptors on the front of the change machine, each with a tiny
// neon green button that blinks.
export function addBillAcceptors(scene, cfg, fixtures) {
  const change = fixtures.find((item) => item.id === "change");
  if (!change) return { tick() {} };
  const cx = (change.x + change.w / 2) * SCALE;
  const faceZ = cfg.inner.minZ + 0.1 + 0.072;
  const body = new MeshStandardMaterial({ color: 0x131518, roughness: 0.45, metalness: 0.3 });
  const bezel = new MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.4, metalness: 0.4 });
  const slotMat = new MeshStandardMaterial({ color: 0x030304, roughness: 0.9 });
  const buttons = [];
  [-0.15, 0.15].forEach((dx, i) => {
    const g = new Group();
    g.position.set(cx + dx, 0.7, faceZ + 0.024);
    const unit = new Mesh(new BoxGeometry(0.15, 0.085, 0.048), body);
    g.add(unit);
    const plate = new Mesh(new BoxGeometry(0.12, 0.036, 0.006), bezel);
    plate.position.set(-0.008, 0.008, 0.026);
    g.add(plate);
    const slot = new Mesh(new BoxGeometry(0.09, 0.008, 0.004), slotMat);
    slot.position.set(-0.008, 0.008, 0.03);
    g.add(slot);
    const mat = new MeshBasicMaterial({ color: 0x39ff14, toneMapped: false });
    const button = new Mesh(new CylinderGeometry(0.0055, 0.0055, 0.006, 10), mat);
    button.rotation.x = Math.PI / 2;
    button.position.set(0.055, -0.026, 0.026);
    g.add(button);
    const haloMat = new MeshBasicMaterial({ map: greenHalo(), transparent: true, depthWrite: false, toneMapped: false, blending: 2, side: DoubleSide });
    const halo = new Mesh(new PlaneGeometry(0.05, 0.05), haloMat);
    halo.position.set(0.055, -0.026, 0.03);
    g.add(halo);
    buttons.push({ mat, haloMat, phase: i * 0.9 });
    scene.add(g);
  });
  return {
    tick(t) {
      buttons.forEach((b) => {
        const on = Math.sin(t * 5.2 + b.phase) > 0.15;
        b.mat.color.setHex(on ? 0x39ff14 : 0x0b3a07);
        b.haloMat.opacity = on ? 0.95 : 0.0;
      });
    }
  };
}
