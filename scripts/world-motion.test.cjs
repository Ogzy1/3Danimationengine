const assert = require('node:assert/strict');
const test = require('node:test');
const {ParametricStructureBuilder} = require('../src/engine/world/ParametricStructureBuilder.ts');
const {SceneEffectsRenderer} = require('../src/engine/world/SceneEffectsRenderer.ts');
const {WorldTextures} = require('../src/engine/world/WorldTextures.ts');

function effects(duration, ...specs) {
  const renderer = new SceneEffectsRenderer();
  renderer.syncEffects(specs);
  return {
    groups: renderer.root.children,
    seek: seconds => renderer.update(seconds, seconds / duration, duration),
  };
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);
}

for (const [kind, endHeight] of [['rising_flood', 0.54], ['freeze_frost', 0.28]]) {
  test(`${kind} holds its terminal surface and floating pieces through the last frame`, () => {
    const {groups: [group], seek} = effects(8, {kind, startFraction: 0.25, endFraction: 0.5});
    const [surface, floater] = group.children;
    const pose = () => [surface.position.y, surface.geometry.attributes.position.getZ(0),
      floater.position.y, floater.rotation.x, floater.rotation.z];

    seek(0);
    assert.equal(group.visible, false);
    seek(2);
    assert.equal(group.visible, true);
    near(surface.position.y, 0.06);
    seek(3);
    const rising = pose();
    assert.ok(rising[0] > 0.06 && rising[0] < endHeight);
    seek(4);
    const terminal = pose();
    near(terminal[0], endHeight);
    for (let frame = 8 * 30; frame > 4 * 30; frame--) {
      seek(frame / 30);
      assert.equal(group.visible, true, `surface missing at frame ${frame}`);
      assert.deepEqual(pose(), terminal, `terminal pose changed at frame ${frame}`);
    }
    seek(1);
    assert.equal(group.visible, false);
    seek(3);
    assert.deepEqual(pose(), rising);
    seek(7);
    assert.deepEqual(pose(), terminal, 'seeking past the end must not hold the last visited pose');
  });
}

test('short windows have no grace frame; flood can opt out and a transient can opt in', () => {
  // A quarter-second window in an eight-second shot (less than 5% of the shot).
  const window = {startFraction: 0.25, endFraction: 0.28125};
  const {groups, seek} = effects(8, {kind: 'rising_flood', ...window, holdEnd: false},
    {kind: 'vortex_ribbons', ...window}, {kind: 'vortex_ribbons', ...window, holdEnd: true});
  const visible = () => groups.map(group => group.visible);
  const ribbon = groups[2].children[0];
  seek(2 - 1 / 30);
  assert.deepEqual(visible(), [false, false, false]);
  seek(2);
  assert.deepEqual(visible(), [true, true, true]);
  seek(2.25);
  assert.deepEqual(visible(), [true, true, true]);
  near(groups[0].children[0].position.y, 0.54);
  const terminalRotation = ribbon.rotation.z;
  for (const seconds of [2.25 + 1 / 30, 8]) {
    seek(seconds);
    assert.deepEqual(visible(), [false, false, true]);
    assert.equal(ribbon.rotation.z, terminalRotation);
  }
  seek(2);
  assert.deepEqual(visible(), [true, true, true]);
  near(ribbon.rotation.z, 0);
});

test('steam emits visibly at contact, staggers births, and replays by age in seconds', () => {
  const spec = {kind: 'steam_vent', origin: [1, 2, -3], startFraction: 0.25, endFraction: 0.75};
  const {groups: [vent], seek} = effects(8, spec);
  const live = () => vent.children.filter(p => p.visible);
  const pose = group => group.children.map(p => [p.visible, ...p.position.toArray(), p.scale.x, p.rotation.x]);
  seek(2 - 1 / 30);
  assert.equal(vent.visible, false);
  seek(2);
  assert.equal(vent.visible, true);
  assert.deepEqual(vent.position.toArray(), spec.origin);
  assert.equal(live().length, 1);
  assert.deepEqual(live()[0].position.toArray(), [0, 0, 0]);
  assert.ok(live()[0].scale.x > 0 && live()[0].material.opacity > 0);
  const onset = pose(vent);
  seek(2.25);
  const early = pose(vent);
  assert.ok(live().length > 1 && live().length < vent.children.length);
  assert.ok(live()[0].position.y > 0);
  seek(4);
  assert.equal(live().length, vent.children.length);
  seek(2);
  assert.deepEqual(pose(vent), onset);
  seek(2.25);
  assert.deepEqual(pose(vent), early);

  const longerShot = effects(16, spec);
  longerShot.seek(4.25);
  assert.deepEqual(pose(longerShot.groups[0]), early);
});

test('debris follows the same physical trajectory regardless of shot duration', () => {
  const spec = {kind: 'debris_burst', startFraction: 0.25, endFraction: 0.75};
  const positions = duration => {
    const {groups: [group], seek} = effects(duration, spec);
    return [0, 0.125, 0.25].map(age => {
      seek(duration * spec.startFraction + age);
      return group.children[0].position.toArray();
    });
  };
  const samples = positions(8);
  assert.deepEqual(positions(16), samples);
  const [start, mid, after] = samples;
  assert.ok(after[1] > start[1]);
  near((after[1] - 2 * mid[1] + start[1]) / 0.125 ** 2, -9.8);
});

test('custom primitive displacement eases from contact, holds locally, and seeks without drift', t => {
  t.mock.method(WorldTextures, 'getRivetedSteel', () => null);
  const part = {shape: 'box', position: [1, 2, -3], scale: [1, 2, 1], color: '#475569'};
  const motion = {startFraction: 0.375, endFraction: 0.625, offset: [2, -1, 4]};
  const {group, update} = ParametricStructureBuilder.buildStructure({
    kind: 'custom_compound', position: [-4, 3, 1], rotationY: 0.5, scale: [1.5, 1, 1],
    primitives: [{...part, motion}, {...part, motion, animate: 'bob'}, part],
  });
  const [gate, bobbingPart, frame] = group.children[0].children;
  // Contact is at 3s and the slide ends at 5s. Visit the quarter point twice in reverse playback.
  for (const [seconds, fraction] of [[0, 0], [2.99, 0], [3, 0], [3.5, 0.15625], [4, 0.5],
    [4.5, 0.84375], [5, 1], [8, 1], [3.5, 0.15625], [3.5, 0.15625], [2, 0], [8, 1]]) {
    update(seconds, seconds / 8);
    const expected = part.position.map((value, axis) => value + motion.offset[axis] * fraction);
    assert.deepEqual(gate.position.toArray(), expected, `gate at ${seconds}s`);
    near(bobbingPart.position.y, expected[1] + Math.sin(seconds * 3) * 0.16);
    assert.deepEqual(frame.position.toArray(), part.position);
    assert.deepEqual(group.position.toArray(), [-4, 3, 1]);
  }
});
