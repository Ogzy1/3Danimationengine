const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const {GeometricRig3D} = require('../src/engine/characters/GeometricRig3D.ts');
const {createFilmLook} = require('../src/engine/rendering/film-look.ts');
const {ParametricStructureBuilder} = require('../src/engine/world/ParametricStructureBuilder.ts');
const {EnvironmentClassifier} = require('../src/engine/world/EnvironmentClassifier.ts');
const {DynamicWorldFactory} = require('../src/engine/world/DynamicWorldFactory.ts');
const {GenerativeEnvironmentEngine} = require('../src/engine/world/GenerativeEnvironmentEngine.ts');

const tris = g => (g.index?.count ?? g.attributes.position.count) / 3;

test('smooth film faces add silhouette geometry while faceted projects keep their original meshes', () => {
  const smooth = new GeometricRig3D({id:'snow',name:'Snow',smooth:true,headwear:'beanie'});
  const faceted = new GeometricRig3D({id:'snow',name:'Snow',headwear:'beanie'});
  createFilmLook(true)(smooth.root);
  createFilmLook(false)(faceted.root);
  assert.ok(tris(smooth.headMesh.geometry) >= 8 * tris(faceted.headMesh.geometry));
  assert.equal(tris(smooth.headMesh.geometry), 2000);
  assert.equal(tris(faceted.headMesh.geometry), 180);
  assert.equal(smooth.headMesh.material.flatShading, false);
  assert.equal(faceted.headMesh.material.flatShading, true);
});

test('the look reuses converted materials and keeps alpha, depth and authored flat silhouettes', () => {
  const root = new THREE.Group(), geo = new THREE.BoxGeometry();
  const source = new THREE.MeshToonMaterial({transparent:true,opacity:0.6,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3});
  const first = new THREE.Mesh(geo,source), second = new THREE.Mesh(geo,source);
  const flat = new THREE.MeshStandardMaterial({flatShading:true});
  const backdrop = new THREE.Mesh(geo, flat);
  root.add(first, second, backdrop);
  const look = createFilmLook(true);
  look(root);
  const converted = first.material;
  look(root);
  assert.equal(first.material, converted);
  assert.equal(second.material, converted);
  assert.equal(backdrop.material, flat);
  assert.equal(converted.side, THREE.DoubleSide);
  assert.equal(converted.depthWrite, false);
  assert.equal(converted.polygonOffsetFactor, -3);
  assert.equal(converted.opacity, 0.6);
});

test('a turned prop has smooth geometry and rings only after the authored strike, independent of seek order', () => {
  const spec = {kind:'custom_compound', position:[0,0,0], materialStyle:'metal', primitives:[{
    shape:'lathe', position:[0,1,0], scale:[1,1,1], profile:[[0,-0.4],[0.30,-0.4],[0.16,-0.15],[0,0]], color:'#D69D43',
    rotation:[0.08,0,-0.12], oscillation:{startFraction:0.2,endFraction:0.6,rotation:[0,0,0.37],cycles:2},
  }]};
  const {group,update} = ParametricStructureBuilder.buildStructure(spec,true);
  const bell = group.children[0].children[0];
  assert.equal(bell.geometry.type,'LatheGeometry');
  assert.equal(bell.geometry.parameters.segments,56);
  assert.equal(bell.material.metalness,0.22);
  update(0,0.18);
  assert.equal(bell.rotation.z,-0.12);
  update(0,0.25);
  const first = bell.rotation.z;
  assert.ok(first > 0.1);
  update(0,0.75);
  assert.equal(bell.rotation.z,-0.12);
  update(3,0.25);
  assert.equal(bell.rotation.z,first);
});

test('a snow shot uses its authored outdoor stage and its flakes do not depend on render order', () => {
  const env = {setting:'exterior',weather:'snow',features:{authoredScenery:true,groundFinish:'powder'},skyColor:'#548CA0'};
  const spec = EnvironmentClassifier.inferSpec('Inside the crystal pockets','','',undefined,env);
  assert.equal(spec.setting,'exterior');
  const world = new GenerativeEnvironmentEngine(spec,true);
  const ground = world.scene.children.find(m => m.geometry?.type === 'PlaneGeometry');
  const snow = world.scene.children.find(m => m.isPoints);
  assert.ok(ground.material.map.isDataTexture);
  assert.ok(snow.material.map.isDataTexture);
  const sample = t => { world.update(t,0); return [...snow.geometry.attributes.position.array]; };
  const first = sample(1.25);
  assert.equal(first.length,450*3);
  assert.notDeepEqual(sample(43),first);
  assert.deepEqual(sample(1.25),first);
  assert.notEqual(DynamicWorldFactory.resolveSceneBiome('A','','',undefined,env),
    DynamicWorldFactory.resolveSceneBiome('A','','',undefined,{...env,skyColor:'#181818'}));
});
