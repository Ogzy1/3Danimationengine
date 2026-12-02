import * as THREE from "three";

export function createFilmLook(smooth: boolean) {
  const converted = new WeakMap<THREE.Material, THREE.Material>();
  return (root: THREE.Object3D) => root.traverseVisible(node => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const source = mesh.material;
    if (source instanceof THREE.MeshBasicMaterial && source.side === THREE.BackSide && source.color.getHex() === 0x141414) {
      mesh.visible = false;
      return;
    }
    if (!(source instanceof THREE.MeshToonMaterial) && !(source instanceof THREE.MeshStandardMaterial && !smooth && !source.flatShading)) return;
    let material = converted.get(source);
    if (!material) {
      if (source instanceof THREE.MeshStandardMaterial) {
        const flat = source.clone();
        flat.flatShading = true;
        material = flat;
      } else {
        material = new THREE.MeshStandardMaterial({
          color: source.color, map: source.map, alphaMap: source.alphaMap, emissive: source.emissive,
          emissiveMap: source.emissiveMap, emissiveIntensity: source.emissiveIntensity,
          transparent: source.transparent, opacity: source.opacity, alphaTest: source.alphaTest,
          depthWrite: source.depthWrite, depthTest: source.depthTest, side: source.side, fog: source.fog,
          vertexColors: source.vertexColors, toneMapped: source.toneMapped, flatShading: !smooth,
          roughness: smooth ? 0.75 : 0.78, metalness: smooth ? 0.025 : 0.06,
          polygonOffset: source.polygonOffset, polygonOffsetFactor: source.polygonOffsetFactor, polygonOffsetUnits: source.polygonOffsetUnits,
        });
      }
      converted.set(source, material);
    }
    mesh.material = material;
  });
}

export function makeContactShadow() {
  const size = 32, rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1);
    rgba[(y * size + x) * 4 + 3] = Math.round(255 * (Math.max(0, 1 - r * r)) ** 3);
  }
  const map = new THREE.DataTexture(rgba, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ color: "#304656", map, transparent: true, depthWrite: false, opacity: 0.35, toneMapped: false });
  // The texture RGB is white so the material's shadow tint comes through.
  for (let i = 0; i < rgba.length; i += 4) rgba[i] = rgba[i + 1] = rgba[i + 2] = 255;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.58), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
