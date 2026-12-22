import {
  Group,
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  CylinderGeometry,
  CircleGeometry,
  SphereGeometry,
  TorusGeometry,
  CanvasTexture,
  SRGBColorSpace,
  RepeatWrapping,
  MeshStandardMaterial,
  MeshBasicMaterial,
  DoubleSide
} from "../../vendor/three.min.js";
import { SCALE, COUNTER_NOTCH } from "../storeMath.js";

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
  return new MeshStandardMaterial({ color, roughness: rough, metalness: metal || 0 });
}

function box(parent, material, x, y, z, w, h, d) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// A wall mounted fire extinguisher, strapped flat against a black post.
// `face` is the direction it looks (+z toward the front of the store).
export function addExtinguisher(scene, spot) {
  const group = new Group();
  group.position.set(spot.x, spot.y, spot.z);
  group.rotation.y = spot.yaw || 0;
  const red = std(0xc4211b, 0.3, 0.15);
  const dark = std(0x17191c, 0.5, 0.2);
  const steel = std(0xc9d0d4, 0.25, 0.9);
  const white = new MeshStandardMaterial({
    roughness: 0.6,
    map: canvasTex(128, 192, (ctx, w, h) => {
      ctx.fillStyle = "#f5f3ec";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#c4211b";
      ctx.fillRect(0, 0, w, 26);
      ctx.fillStyle = "#fff";
      ctx.font = "700 17px Arial, Helvetica, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("INSTRUCTIONS", w / 2, 19);
      ctx.fillStyle = "#222";
      for (let i = 0; i < 8; i++) ctx.fillRect(14, 40 + i * 12, 100 - ((i * 13) % 34), 4);
      ["#2c6fc6", "#2c6fc6", "#2c6fc6"].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(14 + i * 36, 146, 28, 28);
      });
    })
  });
  const body = new Mesh(new CylinderGeometry(0.047, 0.047, 0.3, 20), red);
  body.position.y = 0.19;
  group.add(body);
  const shoulder = new Mesh(new SphereGeometry(0.047, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), red);
  shoulder.position.y = 0.34;
  group.add(shoulder);
  const base = new Mesh(new CylinderGeometry(0.049, 0.045, 0.02, 20), dark);
  base.position.y = 0.035;
  group.add(base);
  const neck = new Mesh(new CylinderGeometry(0.02, 0.026, 0.04, 12), steel);
  neck.position.y = 0.395;
  group.add(neck);
  box(group, steel, 0, 0.425, 0, 0.1, 0.026, 0.034);
  const lever = box(group, dark, 0.03, 0.45, 0, 0.1, 0.014, 0.03);
  lever.rotation.z = 0.12;
  box(group, dark, -0.03, 0.455, 0, 0.1, 0.014, 0.03).rotation.z = -0.1;
  const gauge = new Mesh(new CylinderGeometry(0.022, 0.022, 0.016, 14), steel);
  gauge.rotation.x = Math.PI / 2;
  gauge.position.set(0.02, 0.425, 0.032);
  group.add(gauge);
  const dial = new Mesh(new CylinderGeometry(0.017, 0.017, 0.004, 14), new MeshBasicMaterial({ color: 0xf0f0e8 }));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0.02, 0.425, 0.041);
  group.add(dial);
  box(group, new MeshBasicMaterial({ color: 0x2f9b4a }), 0.014, 0.425, 0.0425, 0.014, 0.012, 0.002);
  // Hose curling from the valve down the side.
  [[-0.075, 0.42], [-0.095, 0.38], [-0.098, 0.33], [-0.093, 0.28]].forEach((p, i) => {
    box(group, dark, p[0], p[1], 0.012, i === 0 ? 0.05 : 0.012, i === 0 ? 0.012 : 0.07, 0.014);
  });
  const nozzle = new Mesh(new CylinderGeometry(0.009, 0.014, 0.04, 8), dark);
  nozzle.position.set(-0.093, 0.255, 0.012);
  group.add(nozzle);
  const label = new Mesh(new PlaneGeometry(0.07, 0.105), white);
  label.position.set(0, 0.2, 0.048);
  group.add(label);
  // Wall hook and strap.
  box(group, steel, 0, 0.24, 0.0, 0.1, 0.024, 0.098);
  box(group, steel, 0, 0.27, -0.045, 0.07, 0.14, 0.012);
  const strap = new Mesh(new TorusGeometry(0.049, 0.006, 6, 20), steel);
  strap.rotation.x = Math.PI / 2;
  strap.position.y = 0.24;
  group.add(strap);
  scene.add(group);
}

// Pop-up yellow A-frame "wet floor" sign: three faces, each with the same print.
export function addWetFloorSign(scene, spot) {
  const map = canvasTex(256, 384, (ctx, w, h) => {
    ctx.fillStyle = "#f4c921";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.moveTo(w / 2, 22);
    ctx.lineTo(w / 2 + 46, 100);
    ctx.lineTo(w / 2 - 46, 100);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f4c921";
    ctx.font = "900 54px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("!", w / 2, 92);
    ctx.fillStyle = "#111";
    ctx.fillRect(20, 116, w - 40, 34);
    ctx.fillRect(20, 154, w - 40, 28);
    ctx.fillStyle = "#f4c921";
    ctx.font = "800 26px Arial, Helvetica, sans-serif";
    ctx.fillText("CAUTION", w / 2, 142);
    ctx.font = "800 20px Arial, Helvetica, sans-serif";
    ctx.fillText("CUIDADO", w / 2, 176);
    // Slipping figure.
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(110, 220); ctx.lineTo(132, 252); ctx.lineTo(112, 290);
    ctx.moveTo(132, 252); ctx.lineTo(158, 276); ctx.lineTo(180, 262);
    ctx.moveTo(118, 232); ctx.lineTo(92, 214);
    ctx.moveTo(122, 236); ctx.lineTo(150, 226);
    ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(104, 206, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "800 30px Arial, Helvetica, sans-serif";
    ctx.fillText("WET FLOOR", w / 2, 336);
    ctx.font = "700 20px Arial, Helvetica, sans-serif";
    ctx.fillText("PISO MOJADO", w / 2, 366);
  });
  map.wrapS = RepeatWrapping;
  map.repeat.set(3, 1);
  const mat = new MeshStandardMaterial({ roughness: 0.55, map, side: DoubleSide });
  // A fat, rounded pyramid: a triangle section blended toward a circle, bulging at the belly.
  const geo = new CylinderGeometry(1, 1, 1, 12, 8, true);
  const pos = geo.attributes.position;
  const H = 0.6;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5;
    const th = Math.atan2(pos.getX(i), pos.getZ(i));
    const phi = (((th % (Math.PI * 2 / 3)) + Math.PI * 2 / 3) % (Math.PI * 2 / 3)) - Math.PI / 3;
    const apothem = 0.14 * (1 - t) + 0.05 * t + 0.035 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.9);
    const tri = apothem / Math.cos(phi);
    const r = tri * 0.55 + apothem * 1.2 * 0.45;
    pos.setXYZ(i, Math.sin(th) * r, t * H, Math.cos(th) * r);
  }
  geo.computeVertexNormals();
  const tent = new Mesh(geo, mat);
  tent.position.set(spot.x, spot.y, spot.z);
  tent.rotation.y = spot.yaw || 0;
  scene.add(tent);
  const cap = new Mesh(new CircleGeometry(0.075, 12), std(0xe0b310, 0.6, 0));
  cap.rotation.x = -Math.PI / 2;
  cap.position.set(spot.x, spot.y + H + 0.002, spot.z);
  scene.add(cap);
}

function redHaloTexture() {
  return canvasTex(128, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,70,50,0.95)");
    g.addColorStop(0.3, "rgba(255,40,30,0.5)");
    g.addColorStop(1, "rgba(255,20,10,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// Neon red EXIT sign over the entrance. Lives in the front wall group, facing the room.
export function addExitSign(group, cfg) {
  const door = cfg.door;
  if (!door) return { tick() {} };
  const cx = (door.x0 + door.x1) / 2;
  const y = 2.22;
  const z = cfg.inner.maxZ - 0.03;
  const housing = new MeshStandardMaterial({ color: 0x23262a, roughness: 0.5, metalness: 0.3 });
  box(group, housing, cx, y, z + 0.005, 0.38, 0.14, 0.05);
  const face = new MeshBasicMaterial({
    toneMapped: false,
    map: canvasTex(512, 192, (ctx, w, h) => {
      ctx.fillStyle = "#1a0707";
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 150px Arial, Helvetica, sans-serif";
      ctx.shadowColor = "#ff2a18";
      ctx.shadowBlur = 38;
      ctx.fillStyle = "#ff5a44";
      ctx.fillText("EXIT", w / 2, h / 2 + 6);
      ctx.shadowBlur = 16;
      ctx.fillStyle = "#ffb0a0";
      ctx.fillText("EXIT", w / 2, h / 2 + 6);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#ff3a28";
      ctx.lineWidth = 5;
      ctx.strokeRect(6, 6, w - 12, h - 12);
    })
  });
  const plane = new Mesh(new PlaneGeometry(0.35, 0.131), face);
  plane.rotation.y = Math.PI;
  plane.position.set(cx, y, z - 0.021);
  group.add(plane);
  [-0.2, 0.2].forEach((dx) => {
    const lamp = new Mesh(new SphereGeometry(0.026, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), housing);
    lamp.rotation.x = -Math.PI / 2;
    lamp.position.set(cx + dx, y, z - 0.02);
    group.add(lamp);
  });
  const halo = new MeshBasicMaterial({ map: redHaloTexture(), transparent: true, depthWrite: false, toneMapped: false, blending: 2, side: DoubleSide, opacity: 0.85 });
  const glow = new Mesh(new PlaneGeometry(1.25, 0.62), halo);
  glow.rotation.y = Math.PI;
  glow.position.set(cx, y, z - 0.05);
  group.add(glow);
  return {
    tick(t) {
      halo.opacity = 0.7 + 0.15 * Math.sin(t * 1.9);
    }
  };
}

// The notch cut out of the counter at the wall end: a low step with a mat, a tall
// panel at the wall, and a chain across the front with a camera warning sign.
export function addCounterNotch(scene, fixtures, cfg) {
  const item = fixtures.find((f) => f.kind === "counter");
  if (!item) return;
  const white = std(0xf4f1ea, 0.4, 0.02);
  const wood = std(0x8a6240, 0.72, 0.04);
  const mat = std(0x2a2c2f, 0.95, 0);
  const chainMat = std(0x16181b, 0.45, 0.6);
  const bend = item.y + item.longH - item.shortH;
  const x0 = Math.max(item.x * SCALE, cfg.inner.minX);
  const nw = (COUNTER_NOTCH - (x0 / SCALE - item.x)) * SCALE;
  const z0 = bend * SCALE;
  const depth = item.shortH * SCALE;
  const z1 = z0 + depth;
  const zm = z0 + depth / 2;
  const group = new Group();
  scene.add(group);
  // Tall panel against the wall and a back panel behind the notch.
  box(group, white, x0 + 0.045, 0.57, zm, 0.09, 1.14, depth);
  box(group, white, x0 + nw / 2, 0.5, z0 + 0.025, nw, 1.0, 0.05);
  // Low step: wood front, white top, dark mat.
  box(group, wood, x0 + nw / 2 + 0.04, 0.23, zm, nw - 0.08, 0.46, depth);
  box(group, white, x0 + nw / 2 + 0.04, 0.48, zm, nw - 0.08, 0.04, depth + 0.02);
  box(group, mat, x0 + nw / 2 + 0.04, 0.505, zm, nw - 0.2, 0.012, depth - 0.14);
  // Chain across the opening, anchored on the wall panel and the counter end.
  const ax = x0 + 0.09;
  const bx = x0 + nw;
  const ay = 0.98;
  const by = 0.95;
  const cz = z1 - 0.025;
  const links = 16;
  let prev = null;
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t - Math.sin(t * Math.PI) * 0.075;
    if (prev) {
      const dx = px - prev[0];
      const dy = py - prev[1];
      const len = Math.hypot(dx, dy);
      const link = new Mesh(new BoxGeometry(len * 1.05, 0.014, i % 2 ? 0.014 : 0.022), chainMat);
      link.position.set((px + prev[0]) / 2, (py + prev[1]) / 2, cz);
      link.rotation.z = Math.atan2(dy, dx);
      group.add(link);
    }
    prev = [px, py];
  }
  // Warning sign hanging from two short chains at the low point.
  const mx = (ax + bx) / 2;
  const my = ay - Math.sin(Math.PI / 2) * 0.075 + (by - ay) / 2;
  const signW = 0.36;
  const signH = 0.24;
  const signMap = canvasTex(360, 240, (ctx, w, h) => {
    ctx.fillStyle = "#f8f8f4";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#c8261d";
    ctx.fillRect(0, 0, w, 70);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.font = "900 50px Arial, Helvetica, sans-serif";
    ctx.fillText("WARNING", w / 2, 54);
    ctx.fillStyle = "#111";
    ctx.font = "900 40px Arial, Helvetica, sans-serif";
    ctx.fillText("Security", w / 2 - 36, 130);
    ctx.fillText("Cameras", w / 2 - 36, 176);
    ctx.fillText("In Use", w / 2 - 36, 222);
    // Small camera icon.
    ctx.fillRect(252, 110, 64, 34);
    ctx.beginPath();
    ctx.moveTo(316, 120); ctx.lineTo(340, 108); ctx.lineTo(340, 148); ctx.lineTo(316, 136);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(268, 144, 12, 20);
    ctx.fillStyle = "#f8f8f4";
    ctx.beginPath();
    ctx.arc(272, 127, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  });
  const signMat = new MeshStandardMaterial({ roughness: 0.5, map: signMap });
  const sy = my - 0.04 - signH / 2 - 0.02;
  box(group, std(0xdedbd3, 0.6, 0), mx, sy, cz, signW + 0.01, signH + 0.01, 0.006);
  const front = new Mesh(new PlaneGeometry(signW, signH), signMat);
  front.position.set(mx, sy, cz + 0.0035);
  group.add(front);
  const back = new Mesh(new PlaneGeometry(signW, signH), signMat);
  back.rotation.y = Math.PI;
  back.position.set(mx, sy, cz - 0.0035);
  group.add(back);
  [-0.12, 0.12].forEach((dx) => {
    box(group, chainMat, mx + dx, my - 0.015, cz, 0.008, 0.07, 0.008);
  });
}
