import { InstancedMesh, Matrix4, Vector3, Color } from "../../vendor/three.min.js";

const matrix = new Matrix4();
const one = new Vector3(1, 1, 1);
const color = new Color();

export function createInstances(geometry, material, count) {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.count = count;
  return mesh;
}

export function setInstance(mesh, index, position, quaternion, scale) {
  matrix.compose(position, quaternion, scale || one);
  mesh.setMatrixAt(index, matrix);
}

export function paintInstance(mesh, index, hex) {
  color.setHex(hex);
  mesh.setColorAt(index, color);
}

export function flush(mesh) {
  if (!mesh) return;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
