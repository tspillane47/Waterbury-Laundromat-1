import {
  BoxGeometry,
  CircleGeometry,
  TorusGeometry,
  CylinderGeometry,
  PlaneGeometry
} from "../../vendor/three.min.js";

export const unitBox = new BoxGeometry(1, 1, 1);
export const unitCircle = new CircleGeometry(1, 24);
export const unitTorus = new TorusGeometry(1, 0.075, 6, 20);
export const gasketTorus = new TorusGeometry(1, 0.038, 5, 16);
export const unitPlane = new PlaneGeometry(1, 1);
export const buttonGeo = new CylinderGeometry(1, 1, 1, 10);

export function disposeGeos() {
  unitBox.dispose();
  unitCircle.dispose();
  unitTorus.dispose();
  gasketTorus.dispose();
  unitPlane.dispose();
  buttonGeo.dispose();
}
