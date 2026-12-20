import { createSwirlMaterial } from "./models/swirl.js";
import {
  MeshStandardMaterial,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace,
  NoColorSpace,
  RepeatWrapping,
  Vector2,
  PMREMGenerator,
  RoomEnvironment
} from "../vendor/three.min.js";

function brushMap() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    const g = 128 + Math.round(Math.sin(y * 0.85) * 16);
    for (let x = 0; x < 128; x++) {
      const i = (y * 128 + x) * 4;
      img.data[i] = 128;
      img.data[i + 1] = g;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new CanvasTexture(canvas);
  map.colorSpace = NoColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  return map;
}

export function createStoreMaterials(renderer, scene, options) {
  const brush = brushMap();
  const enamel = new MeshStandardMaterial({
    color: 0xf3f5f6,
    metalness: 0.05,
    roughness: 0.32,
    envMapIntensity: 0.55
  });
  const steel = new MeshStandardMaterial({
    color: 0x8d959c,
    metalness: 0.8,
    roughness: 0.42,
    normalMap: brush,
    normalScale: new Vector2(0.35, 0.35),
    envMapIntensity: 0.6
  });
  const chrome = new MeshStandardMaterial({
    color: 0xe7eef3,
    metalness: 1,
    roughness: 0.18,
    envMapIntensity: 1.1
  });
  const rubber = new MeshStandardMaterial({
    color: 0x1a1e22,
    metalness: 0.05,
    roughness: 0.74
  });
  const glass = new MeshStandardMaterial({
    color: 0xc5d0da,
    metalness: 0.04,
    roughness: 0.08,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    envMapIntensity: 0.45
  });
  const panel = new MeshStandardMaterial({
    color: 0x1b2026,
    metalness: 0.28,
    roughness: 0.46
  });
  // Translucent enough that the suds or the clothes show through the fill.
  const liquid = new MeshBasicMaterial({
    color: 0x1a5fbf,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    toneMapped: false
  });
  const fxTime = { value: 2.3 };
  const swirlWasher = createSwirlMaterial("washer", fxTime);
  const swirlDryer = createSwirlMaterial("dryer", fxTime);
  // Start buttons. Colors are set per instance so they can blink.
  const button = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const status = new MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false
  });
  const floor = new MeshStandardMaterial({
    color: 0x32363c,
    roughness: 0.94,
    metalness: 0.02
  });
  const fixture = new MeshStandardMaterial({
    color: 0x3d4650,
    roughness: 0.78,
    metalness: 0.08
  });
  const wood = new MeshStandardMaterial({
    color: 0x8a6240,
    roughness: 0.72,
    metalness: 0.04
  });
  const chair = new MeshStandardMaterial({
    color: 0x2f6f9a,
    roughness: 0.6,
    metalness: 0.05
  });
  const chairDark = new MeshStandardMaterial({
    color: 0x23262b,
    roughness: 0.62,
    metalness: 0.12
  });
  const shadow = new MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    toneMapped: false
  });
  const number = new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false
  });
  const label = new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    color: 0xc5d0dc
  });

  let env = { dispose() {} };
  const useEnv = !options || options.env !== false;
  if (useEnv) {
    try {
      const pmrem = new PMREMGenerator(renderer);
      const target = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = target.texture;
      env = {
        dispose() {
          target.texture.dispose();
          pmrem.dispose();
        }
      };
    } catch (err) {
      env = { dispose() {} };
    }
  }

  const list = [enamel, steel, chrome, rubber, glass, panel, liquid, swirlWasher, swirlDryer, button, status, floor, fixture, wood, chair, chairDark, shadow, number, label];
  return {
    enamel, steel, chrome, rubber, glass, panel, liquid, swirlWasher, swirlDryer, button, fxTime, status, floor, fixture, wood, chair, chairDark, shadow, number, label, brush,
    dispose() {
      env.dispose();
      brush.dispose();
      list.forEach((mat) => {
        if (mat.map) mat.map.dispose();
        if (mat.normalMap) mat.normalMap.dispose();
        mat.dispose();
      });
    }
  };
}
