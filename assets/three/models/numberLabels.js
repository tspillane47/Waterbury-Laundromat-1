import {
  BufferGeometry,
  BufferAttribute,
  CanvasTexture,
  Mesh,
  DoubleSide,
  SRGBColorSpace
} from "../../vendor/three.min.js";

export function addNumbers(scene, material, items) {
  if (!items.length) return null;
  const cols = 8;
  const cell = 128;
  const rows = Math.ceil(items.length / cols);
  const canvas = document.createElement("canvas");
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 78px Arial, Helvetica, sans-serif";
  items.forEach((item, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = col * cell;
    const y = row * cell;
    ctx.fillStyle = "#f7f4ee";
    ctx.fillRect(x + 6, y + 18, cell - 12, cell - 36);
    ctx.fillStyle = "#16324f";
    ctx.fillText(item.text, x + cell / 2, y + cell * 0.56);
  });
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  material.map = map;
  material.side = DoubleSide;
  material.needsUpdate = true;

  const positions = new Float32Array(items.length * 12);
  const uvs = new Float32Array(items.length * 8);
  const index = new Uint16Array(items.length * 6);
  items.forEach((item, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const u0 = col / cols;
    const u1 = (col + 1) / cols;
    const vTop = 1 - row / rows;
    const vBottom = 1 - (row + 1) / rows;
    const span = item.span || 0.2;
    const s = span / 2;
    const o = i * 12;
    const x = item.x - 0.035 - s;
    const y = item.y;
    const z = item.z - 0.035 - s;
    positions.set([
      x - s, y, z - s,
      x + s, y, z - s,
      x + s, y, z + s,
      x - s, y, z + s
    ], o);
    uvs.set([
      u0, vTop,
      u1, vTop,
      u1, vBottom,
      u0, vBottom
    ], i * 8);
    const v = i * 4;
    index.set([v, v + 2, v + 1, v, v + 3, v + 2], i * 6);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
