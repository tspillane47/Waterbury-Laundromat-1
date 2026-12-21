import {
  Group,
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace
} from "../../vendor/three.min.js";

// Wall TV bolted up in the front right corner, above the dryers. The screen plays a
// looping surfer clip drawn live on a small canvas. It only advances while the page
// is being used (the caller ticks it), like the fans.

const W = 320;
const H = 180;

function pseudo(n) {
  const s = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return s - Math.floor(s);
}

function swell(x, t) {
  // Long rolling swell, the surfer rides the face of it.
  return Math.sin(x * 0.022 - t * 0.9) * 13 + Math.sin(x * 0.047 - t * 1.7) * 4;
}

function drawSurf(ctx, t) {
  const horizon = H * 0.46;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#2a3d86");
  sky.addColorStop(0.55, "#ee6f9a");
  sky.addColorStop(1, "#ffc78a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Sun and a soft glow.
  const sun = ctx.createRadialGradient(W * 0.7, horizon - 4, 0, W * 0.7, horizon - 4, 46);
  sun.addColorStop(0, "rgba(255,246,214,1)");
  sun.addColorStop(0.3, "rgba(255,226,170,0.7)");
  sun.addColorStop(1, "rgba(255,200,150,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, horizon + 20);

  // Gulls drifting.
  ctx.strokeStyle = "rgba(40,30,70,0.7)";
  ctx.lineWidth = 1.4;
  [0, 1].forEach((i) => {
    const gx = ((t * 9 + i * 120) % (W + 40)) - 20;
    const gy = 28 + i * 14 + Math.sin(t * 2 + i) * 3;
    const flap = Math.sin(t * 7 + i) * 2.5;
    ctx.beginPath();
    ctx.moveTo(gx - 6, gy + flap);
    ctx.quadraticCurveTo(gx - 3, gy - 3, gx, gy);
    ctx.quadraticCurveTo(gx + 3, gy - 3, gx + 6, gy + flap);
    ctx.stroke();
  });

  // Far water.
  const far = ctx.createLinearGradient(0, horizon, 0, H);
  far.addColorStop(0, "#f09a9a");
  far.addColorStop(0.18, "#2d78b8");
  far.addColorStop(1, "#103b6e");
  ctx.fillStyle = far;
  ctx.fillRect(0, horizon, W, H - horizon);

  // Back swells.
  ctx.fillStyle = "rgba(60,140,205,0.9)";
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) ctx.lineTo(x, horizon + 22 + Math.sin(x * 0.04 + t * 1.1) * 3);
  ctx.lineTo(W, H);
  ctx.fill();

  // Main wave and where the surfer is on it.
  const base = horizon + 62;
  const profile = (x) => base + swell(x, t);
  ctx.fillStyle = "#1c88c8";
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) ctx.lineTo(x, profile(x));
  ctx.lineTo(W, H);
  ctx.fill();
  // Glassy highlight on the face.
  ctx.strokeStyle = "rgba(190,240,255,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 4) {
    const y = profile(x) + 10;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Foam along the lip.
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (let x = 0; x <= W; x += 6) {
    const y = profile(x);
    const slope = (profile(x + 4) - profile(x - 4)) / 8;
    if (slope < -0.05) {
      ctx.beginPath();
      ctx.arc(x, y - 1 + pseudo(x + Math.floor(t * 6)) * 2, 2.2 + pseudo(x * 3) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Surfer: a ride from left to right, then a short pause before the next one.
  const cycle = 9;
  const phase = (t % cycle) / cycle;
  const run = Math.min(1, phase / 0.82);
  const sx = W * (0.12 + 0.76 * run);
  const sy = profile(sx) - 2;
  const slope = (profile(sx + 5) - profile(sx - 5)) / 10;
  const angle = Math.atan(slope) * 0.9;
  const visible = phase < 0.9;
  if (visible) {
    // Spray behind the board.
    for (let i = 0; i < 10; i++) {
      const a = (i + (t * 7) % 1) / 10;
      const px = sx - 7 - a * 34 + pseudo(i + 3) * 4;
      const py = sy + 1 - Math.sin(a * 3.1) * 9 - pseudo(i) * 3;
      ctx.fillStyle = "rgba(255,255,255," + (0.8 * (1 - a)).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(px, py, 1.4 + (1 - a) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    const bob = Math.sin(t * 5) * 1.2;
    // Board.
    ctx.fillStyle = "#ff7a2f";
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff4e0";
    ctx.fillRect(-14, -0.6, 28, 1.2);
    // Legs and body, a low carving stance.
    ctx.strokeStyle = "#101c3d";
    ctx.lineCap = "round";
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-8, -1);
    ctx.lineTo(-3, -9 + bob * 0.3);
    ctx.lineTo(1, -16 + bob);
    ctx.moveTo(8, -1);
    ctx.lineTo(7, -9 + bob * 0.3);
    ctx.lineTo(2, -16 + bob);
    ctx.stroke();
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(1, -16 + bob);
    ctx.lineTo(4, -27 + bob);
    ctx.stroke();
    // Arms out for balance.
    ctx.lineWidth = 2.6;
    const sway = Math.sin(t * 3.2) * 3;
    ctx.beginPath();
    ctx.moveTo(4, -25 + bob);
    ctx.lineTo(-9, -29 + sway + bob);
    ctx.moveTo(4, -25 + bob);
    ctx.lineTo(16, -23 - sway + bob);
    ctx.stroke();
    // Head.
    ctx.fillStyle = "#101c3d";
    ctx.beginPath();
    ctx.arc(6, -32 + bob, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Front water in the foreground, darker, drifting.
  ctx.fillStyle = "rgba(10,52,104,0.92)";
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 6) ctx.lineTo(x, H - 18 + Math.sin(x * 0.05 + t * 1.5) * 4);
  ctx.lineTo(W, H);
  ctx.fill();
}

export function createSurfTv(scene, materialBlack, options) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  drawSurf(ctx, 1.2);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const screenMat = new MeshBasicMaterial({ map, toneMapped: false });

  const group = new Group();
  group.position.set(options.x, options.y, options.z);
  group.rotation.y = options.yaw;
  const body = new Mesh(new BoxGeometry(0.92, 0.54, 0.05), materialBlack);
  group.add(body);
  const screen = new Mesh(new PlaneGeometry(0.87, 0.489), screenMat);
  screen.position.z = 0.027;
  group.add(screen);
  // A little glow so it reads as lit.
  const glow = new Mesh(
    new PlaneGeometry(1.4, 0.95),
    new MeshBasicMaterial({
      map: glowTexture(),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: 2,
      opacity: 0.5
    })
  );
  glow.position.z = 0.04;
  group.add(glow);
  scene.add(group);

  // Wall plate and arm, in world space at the wall.
  const plate = new Mesh(new BoxGeometry(0.03, 0.26, 0.2), materialBlack);
  plate.position.set(options.wallX, options.y, options.z);
  scene.add(plate);
  const arm = new Mesh(new BoxGeometry(Math.abs(options.wallX - options.x), 0.05, 0.05), materialBlack);
  arm.position.set((options.wallX + options.x) / 2, options.y, options.z);
  scene.add(arm);

  let last = -1;
  return {
    tick(t) {
      if (t - last < 0.065) return;
      last = t;
      drawSurf(ctx, t);
      map.needsUpdate = true;
    }
  };
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const c = canvas.getContext("2d");
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,170,150,0.55)");
  g.addColorStop(0.5, "rgba(255,150,170,0.18)");
  g.addColorStop(1, "rgba(255,150,170,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}
