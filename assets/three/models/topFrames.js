import { Quaternion, Vector3, MeshBasicMaterial } from "../../vendor/three.min.js";
import { unitBox } from "./geos.js";
import { createInstances, setInstance, paintInstance, flush } from "./instanceUtil.js";

const identity = new Quaternion();
const pos = new Vector3();
const scale = new Vector3();
const none = new Vector3(0, 0, 0);

// Soft neon tints for the hourglass shading on the top of a running machine.
const NEON = { running: 0x39a6ff, soon: 0xffb23d };
const SELECT = 0xf4f1e6;

function writeFrame(mesh, base, unit, visible) {
  const y = unit.y;
  const thick = 0.045;
  const midX = (unit.x0 + unit.x1) / 2;
  const midZ = (unit.z0 + unit.z1) / 2;
  const spanX = Math.max(0.08, unit.x1 - unit.x0);
  const spanZ = Math.max(0.08, unit.z1 - unit.z0);
  const s = (x, yy, z) => (visible ? scale.set(x, yy, z) : none);
  pos.set(midX, y, unit.z1);
  setInstance(mesh, base, pos, identity, s(spanX, 0.012, thick));
  pos.set(midX, y, unit.z0);
  setInstance(mesh, base + 1, pos, identity, s(spanX, 0.012, thick));
  pos.set(unit.x1, y, midZ);
  setInstance(mesh, base + 2, pos, identity, s(thick, 0.012, spanZ));
  pos.set(unit.x0, y, midZ);
  setInstance(mesh, base + 3, pos, identity, s(thick, 0.012, spanZ));
}

// Border frames now show only for an offline machine (red) or the selected one.
// A running machine instead gets a translucent neon tint over its top that drains
// toward the back like an hourglass as the cycle runs out.
export function addTopFrames(scene, material, units) {
  if (!units.length) return { mesh: null, paint() {}, flush() {} };
  const mesh = createInstances(unitBox, material, units.length * 4);
  mesh.renderOrder = 2;
  const shown = units.map(() => false);
  units.forEach((unit, index) => writeFrame(mesh, index * 4, unit, false));

  const tintMat = new MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  const lineMat = new MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  // Soft neon shell around the whole machine, so a running machine reads from any
  // angle. Its level drops like an hourglass.
  const shellMat = new MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false });
  const shell = createInstances(unitBox, shellMat, units.length);
  shell.renderOrder = 1;
  const tint = createInstances(unitBox, tintMat, units.length);
  const line = createInstances(unitBox, lineMat, units.length);
  tint.renderOrder = 1;
  line.renderOrder = 2;
  units.forEach((unit, index) => {
    setInstance(tint, index, pos.set(0, 0, 0), identity, none);
    setInstance(line, index, pos.set(0, 0, 0), identity, none);
    setInstance(shell, index, pos.set(0, 0, 0), identity, none);
    paintInstance(shell, index, 0xffffff);
    paintInstance(tint, index, 0xffffff);
    paintInstance(line, index, 0xffffff);
  });
  for (let i = 0; i < units.length * 4; i++) paintInstance(mesh, i, 0x8a9096);
  flush(mesh);
  flush(tint);
  flush(line);
  flush(shell);
  scene.add(mesh, tint, line, shell);

  function writeTint(index, view) {
    const unit = units[index];
    const fill = view && (view.kind === "running" || view.kind === "soon") ? Math.max(0, Math.min(1, view.fill)) : 0;
    const spanX = Math.max(0.08, unit.x1 - unit.x0);
    const spanZ = Math.max(0.08, unit.z1 - unit.z0);
    if (fill <= 0) {
      setInstance(tint, index, pos.set(0, 0, 0), identity, none);
      setInstance(line, index, pos.set(0, 0, 0), identity, none);
      setInstance(shell, index, pos.set(0, 0, 0), identity, none);
      return;
    }
    const neon = NEON[view.kind] || view.color;
    const hex = view.dim ? view.color : neon;
    const length = spanZ * fill;
    const midX = (unit.x0 + unit.x1) / 2;
    // The liquid sits against the front edge and its level drops toward it.
    setInstance(tint, index, pos.set(midX, unit.y + 0.004, unit.z1 - length / 2), identity, scale.set(spanX, 0.004, length));
    setInstance(line, index, pos.set(midX, unit.y + 0.006, unit.z1 - length), identity, scale.set(spanX, 0.004, 0.022));
    paintInstance(tint, index, hex);
    paintInstance(line, index, hex);
    const body = unit.body || { x0: unit.x0 - 0.03, x1: unit.x1 + 0.03, z0: unit.z0 - 0.03, z1: unit.z1 + 0.03, y0: 0, y1: unit.y - 0.008 };
    const level = body.y0 + fill * (body.y1 - body.y0) + 0.003;
    const grow = 0.012;
    setInstance(
      shell,
      index,
      pos.set((body.x0 + body.x1) / 2, (body.y0 + level) / 2, (body.z0 + body.z1) / 2),
      identity,
      scale.set(body.x1 - body.x0 + grow, level - body.y0, body.z1 - body.z0 + grow)
    );
    paintInstance(shell, index, hex);
  }

  return {
    mesh,
    tint,
    line,
    shell,
    paint(index, hex, view, selected) {
      const offline = view && view.kind === "offline";
      const visible = offline || !!selected;
      if (visible !== shown[index]) {
        shown[index] = visible;
        writeFrame(mesh, index * 4, units[index], visible);
      }
      const color = offline ? hex : SELECT;
      for (let k = 0; k < 4; k++) paintInstance(mesh, index * 4 + k, color);
      writeTint(index, view);
    },
    flush() {
      flush(mesh);
      flush(tint);
      flush(line);
      flush(shell);
    }
  };
}
