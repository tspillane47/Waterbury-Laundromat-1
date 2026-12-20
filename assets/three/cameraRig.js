import { Vector3, OrbitControls, MathUtils } from "../vendor/three.min.js";

const PHI_TOP = 0.02;
const PHI_TILT = 55 * Math.PI / 180;

export function createCameraRig(camera, dom, options) {
  const reduced = !!options.reduced;
  const bounds = options.bounds;
  const target = new Vector3();
  const center = new Vector3(
    (bounds.minX + bounds.maxX) / 2,
    0.05,
    (bounds.minZ + bounds.maxZ) / 2
  );
  target.copy(center);
  const controls = new OrbitControls(camera, dom);
  controls.enabled = false;
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = 70 * Math.PI / 180;
  controls.target.copy(target);
  controls.mouseButtons.RIGHT = 2;
  controls.touches.ONE = 0;
  controls.touches.TWO = 2;

  let mode = "top";
  let radius = 10;
  let fitRadius = 10;
  let tiltRadius = 12;
  let phi = PHI_TOP;
  let tween = null;
  let pointer = null;
  let tilted = false;
  let lastTap = 0;
  let lastTapX = 0;
  let lastTapY = 0;

  function fitFor(aspect) {
    const fov = camera.fov * Math.PI / 180;
    const half = Math.tan(fov / 2);
    const depth = bounds.maxZ - bounds.minZ;
    const width = bounds.maxX - bounds.minX;
    const distDepth = (depth / 2) / half;
    const distWidth = (width / 2) / (half * Math.max(0.35, aspect));
    return Math.max(distDepth, distWidth) * 1.08;
  }

  function applySpherical(nextPhi, nextRadius) {
    phi = nextPhi;
    radius = nextRadius;
    camera.up.set(0, 1, 0);
    camera.position.set(
      target.x + Math.sin(phi) * 0,
      target.y + Math.cos(phi) * radius,
      target.z + Math.sin(phi) * radius
    );
    camera.lookAt(target);
  }

  function resize(aspect) {
    fitRadius = fitFor(aspect);
    tiltRadius = fitRadius * 1.22;
    controls.minDistance = Math.min(3.2, fitRadius * 0.22);
    controls.maxDistance = Math.max(fitRadius, tiltRadius);
    if (mode === "top" && !tween) applySpherical(PHI_TOP, fitRadius);
    options.onChange();
  }

  function startTween(nextPhi, nextRadius, nextTarget, nextMode) {
    if (reduced) {
      target.copy(nextTarget);
      applySpherical(nextPhi, nextRadius);
      finishMode(nextMode);
      options.onChange();
      return;
    }
    tween = {
      fromPhi: phi,
      toPhi: nextPhi,
      fromRadius: radius,
      toRadius: nextRadius,
      fromTarget: target.clone(),
      toTarget: nextTarget.clone(),
      start: performance.now(),
      mode: nextMode
    };
    controls.enabled = false;
    options.onChange();
  }

  function finishMode(next) {
    mode = next;
    controls.enabled = next === "orbit";
    if (next === "orbit") {
      controls.target.copy(target);
      controls.update();
    }
    if (options.pageScroll) {
      dom.style.touchAction = next === "orbit" ? "none" : "pan-y";
      if (options.onGrab) options.onGrab(next === "orbit");
    }
  }

  function goTop() {
    tilted = false;
    startTween(PHI_TOP, fitRadius, center, "top");
  }

  function focus(x, z) {
    const next = new Vector3(
      MathUtils.clamp(x, bounds.minX, bounds.maxX),
      0.45,
      MathUtils.clamp(z, bounds.minZ, bounds.maxZ)
    );
    tilted = true;
    if (options.onHint) options.onHint();
    const close = Math.max(controls.minDistance + 0.4, Math.min(5.2, tiltRadius * 0.42));
    startTween(PHI_TILT, close, next, "orbit");
  }

  function beginTilt() {
    if (mode !== "top" || tween) return;
    tilted = true;
    if (options.onHint) options.onHint();
    startTween(PHI_TILT, tiltRadius, target.clone(), "orbit");
  }

  function clampTarget() {
    const x = MathUtils.clamp(controls.target.x, bounds.minX, bounds.maxX);
    const z = MathUtils.clamp(controls.target.z, bounds.minZ, bounds.maxZ);
    const dx = x - controls.target.x;
    const dz = z - controls.target.z;
    if (dx || dz) {
      controls.target.x = x;
      controls.target.z = z;
      camera.position.x += dx;
      camera.position.z += dz;
    }
    if (camera.position.y < 0.35) camera.position.y = 0.35;
    target.copy(controls.target);
  }

  function update() {
    if (tween) {
      const t = Math.min(1, (performance.now() - tween.start) / 600);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      target.lerpVectors(tween.fromTarget, tween.toTarget, e);
      applySpherical(
        tween.fromPhi + (tween.toPhi - tween.fromPhi) * e,
        tween.fromRadius + (tween.toRadius - tween.fromRadius) * e
      );
      if (t >= 1) {
        const next = tween.mode;
        tween = null;
        finishMode(next);
      }
      return true;
    }
    if (mode === "orbit" && controls.enabled) {
      const moved = controls.update();
      clampTarget();
      return moved;
    }
    return false;
  }

  function onPointerDown(event) {
    pointer = { x: event.clientX, y: event.clientY, moved: 0 };
  }

  function onPointerMove(event) {
    if (!pointer) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer.moved = Math.max(pointer.moved, dx * dx + dy * dy);
    if (!options.pageScroll && mode === "top" && !tween && dy * dy > 24 * 24 && Math.abs(dy) > Math.abs(dx)) beginTilt();
  }

  function onPointerUp(event) {
    if (!pointer) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    const moved = dx * dx + dy * dy;
    pointer = null;
    if (moved > 36) return;
    const now = performance.now();
    const near = (event.clientX - lastTapX) * (event.clientX - lastTapX) + (event.clientY - lastTapY) * (event.clientY - lastTapY) < 24 * 24;
    if (now - lastTap < 320 && near) {
      lastTap = 0;
      goTop();
      return;
    }
    lastTap = now;
    lastTapX = event.clientX;
    lastTapY = event.clientY;
    if (options.onTap) options.onTap(event.clientX, event.clientY);
  }

  function onWheel(event) {
    if (mode !== "top" || tween) return;
    event.preventDefault();
    const next = MathUtils.clamp(radius * (event.deltaY > 0 ? 1.08 : 0.92), controls.minDistance, fitRadius);
    applySpherical(PHI_TOP, next);
    options.onChange();
  }

  let pinch = null;
  function onTouchStart(event) {
    if (event.touches.length === 2 && mode === "top") {
      pinch = pinchInfo(event);
    }
  }
  function onTouchMove(event) {
    if (mode !== "top" || event.touches.length !== 2 || !pinch) return;
    event.preventDefault();
    const next = pinchInfo(event);
    const scale = pinch.dist / Math.max(12, next.dist);
    radius = MathUtils.clamp(pinch.radius * scale, controls.minDistance, fitRadius);
    target.x = MathUtils.clamp(pinch.targetX - (next.mx - pinch.mx) * 0.01, bounds.minX, bounds.maxX);
    target.z = MathUtils.clamp(pinch.targetZ - (next.my - pinch.my) * 0.01, bounds.minZ, bounds.maxZ);
    applySpherical(PHI_TOP, radius);
    options.onChange();
  }
  function onTouchEnd() {
    pinch = null;
  }
  function pinchInfo(event) {
    const a = event.touches[0];
    const b = event.touches[1];
    return {
      dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      mx: (a.clientX + b.clientX) / 2,
      my: (a.clientY + b.clientY) / 2,
      radius,
      targetX: target.x,
      targetZ: target.z
    };
  }

  dom.addEventListener("pointerdown", onPointerDown);
  dom.addEventListener("pointermove", onPointerMove);
  dom.addEventListener("pointerup", onPointerUp);
  dom.addEventListener("pointercancel", () => { pointer = null; });
  dom.addEventListener("wheel", onWheel, { passive: false });
  dom.addEventListener("touchstart", onTouchStart, { passive: true });
  dom.addEventListener("touchmove", onTouchMove, { passive: false });
  dom.addEventListener("touchend", onTouchEnd);
  controls.addEventListener("change", () => options.onChange());

  resize(camera.aspect || 1);
  if (options.pageScroll) dom.style.touchAction = "pan-y";

  return {
    update,
    resize,
    topView: goTop,
    tilt: beginTilt,
    reset: goTop,
    focus,
    dispose() {
      controls.dispose();
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("touchstart", onTouchStart);
      dom.removeEventListener("touchmove", onTouchMove);
      dom.removeEventListener("touchend", onTouchEnd);
    },
    pose() {
      return {
        mode,
        phi,
        radius,
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
        tilted
      };
    }
  };
}
