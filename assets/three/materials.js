import {
  MeshStandardMaterial,
  MeshPhysicalMaterial,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace,
  NoColorSpace,
  RepeatWrapping,
  Vector2
} from "../vendor/three.min.js";

function canvas(width, height, draw) {
  const el = document.createElement("canvas");
  el.width = width;
  el.height = height;
  draw(el.getContext("2d"), width, height);
  return el;
}

function textureFrom(el, colorSpace) {
  const map = new CanvasTexture(el);
  map.colorSpace = colorSpace;
  map.anisotropy = 8;
  return map;
}

function tileMap() {
  const el = canvas(512, 512, (ctx) => {
    const grout = 10;
    const cell = 128;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const shade = 196 + ((i + j) % 2) * 8;
        ctx.fillStyle = "rgb(" + shade + "," + (shade - 3) + "," + (shade - 8) + ")";
        ctx.fillRect(i * cell, j * cell, cell, cell);
        ctx.fillStyle = "#b7b2aa";
        ctx.fillRect(i * cell, j * cell, cell, grout);
        ctx.fillRect(i * cell, j * cell, grout, cell);
      }
    }
  });
  const map = textureFrom(el, SRGBColorSpace);
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.repeat.set(7, 6);
  return map;
}

function woodMap() {
  const el = canvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#b68a58";
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 1) {
      ctx.fillStyle = "rgba(90, 52, 24, " + (0.05 + (x % 7) * 0.02) + ")";
      ctx.fillRect(x, 0, 1, h);
    }
  });
  const map = textureFrom(el, SRGBColorSpace);
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.repeat.set(1.4, 1);
  return map;
}

function brushMap() {
  const el = canvas(256, 256, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const g = 128 + Math.round(Math.sin(y * 0.9) * 14 + Math.sin(y * 2.7) * 5);
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        img.data[i] = 128;
        img.data[i + 1] = g;
        img.data[i + 2] = 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  const map = textureFrom(el, NoColorSpace);
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  return map;
}

function shadowMap() {
  const el = canvas(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0, "rgba(0,0,0,0.5)");
    g.addColorStop(0.55, "rgba(0,0,0,0.16)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  return textureFrom(el, SRGBColorSpace);
}

function lcdMap() {
  const el = canvas(128, 64, (ctx) => {
    ctx.fillStyle = "#101614";
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = "#1e6844";
    ctx.font = "700 28px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("350", 64, 34);
  });
  return textureFrom(el, SRGBColorSpace);
}

function drumMap() {
  const el = canvas(256, 256, (ctx) => {
    ctx.fillStyle = "#6d757d";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#23282d";
    for (let ring = 0; ring < 5; ring++) {
      const rad = 26 + ring * 22;
      const count = 8 + ring * 6;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.2;
        ctx.beginPath();
        ctx.arc(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = "#9aa3ab";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 128, 16, 0, Math.PI * 2);
    ctx.stroke();
  });
  return textureFrom(el, SRGBColorSpace);
}

export function numberTexture(text) {
  const el = canvas(128, 128, (ctx) => {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = "#1d4e9c";
    ctx.font = "700 92px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 70);
  });
  return textureFrom(el, SRGBColorSpace);
}

export function createMaterials() {
  const brush = brushMap();
  return {
    white() {
      return new MeshPhysicalMaterial({
        color: 0xf4f6f7,
        metalness: 0.04,
        roughness: 0.24,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
        envMapIntensity: 0.9
      });
    },
    steel() {
      return new MeshStandardMaterial({
        color: 0x8d959c,
        metalness: 0.78,
        roughness: 0.46,
        normalMap: brush,
        normalScale: new Vector2(0.45, 0.45),
        envMapIntensity: 0.55
      });
    },
    chrome: new MeshStandardMaterial({
      color: 0xf2f6f8,
      metalness: 1,
      roughness: 0.1,
      envMapIntensity: 1.65
    }),
    rubber: new MeshStandardMaterial({
      color: 0x1a1d21,
      metalness: 0.08,
      roughness: 0.72
    }),
    glass: new MeshPhysicalMaterial({
      color: 0x141b22,
      metalness: 0.05,
      roughness: 0.08,
      transparent: true,
      opacity: 0.58,
      envMapIntensity: 1.4,
      depthWrite: false
    }),
    drum: new MeshStandardMaterial({
      color: 0x8e969e,
      map: drumMap(),
      metalness: 0.62,
      roughness: 0.42,
      envMapIntensity: 0.55
    }),
    panel: new MeshStandardMaterial({
      color: 0x1c2126,
      metalness: 0.35,
      roughness: 0.42,
      envMapIntensity: 0.55
    }),
    dark: new MeshStandardMaterial({
      color: 0x2a3036,
      metalness: 0.2,
      roughness: 0.55
    }),
    button: new MeshStandardMaterial({
      color: 0xd5dbe0,
      metalness: 0.55,
      roughness: 0.32
    }),
    lcd: new MeshStandardMaterial({
      map: lcdMap(),
      emissive: 0x123328,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.05
    }),
    floor: new MeshStandardMaterial({
      map: tileMap(),
      roughness: 0.86,
      metalness: 0.02
    }),
    wall: new MeshStandardMaterial({
      color: 0x2d629e,
      roughness: 0.88,
      metalness: 0.02
    }),
    wood: new MeshStandardMaterial({
      map: woodMap(),
      roughness: 0.72,
      metalness: 0.04
    }),
    trim: new MeshStandardMaterial({
      color: 0xefeae3,
      roughness: 0.5,
      metalness: 0.08
    }),
    shadow: new MeshBasicMaterial({
      map: shadowMap(),
      transparent: true,
      depthWrite: false,
      toneMapped: false
    }),
    status() {
      return new MeshStandardMaterial({
        color: 0x8d939a,
        emissive: 0x8d939a,
        emissiveIntensity: 0.4,
        roughness: 0.4,
        metalness: 0.1
      });
    }
  };
}
