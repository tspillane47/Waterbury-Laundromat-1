import {
  HemisphereLight,
  DirectionalLight,
  AmbientLight,
  PMREMGenerator,
  RoomEnvironment
} from "../vendor/three.min.js";

export function addLights(scene) {
  const hemi = new HemisphereLight(0xf4f7fb, 0xb5aea4, 0.62);
  const key = new DirectionalLight(0xfff3e4, 2.55);
  key.position.set(2.6, 4.8, 3.1);
  const fill = new DirectionalLight(0xd7e4f4, 0.45);
  fill.position.set(-3.4, 2.2, 1.6);
  const ambient = new AmbientLight(0xffffff, 0.12);
  scene.add(hemi, key, fill, ambient);
}

export function addEnvironment(renderer, scene) {
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = target.texture;
  return {
    dispose() {
      target.texture.dispose();
      pmrem.dispose();
    }
  };
}
