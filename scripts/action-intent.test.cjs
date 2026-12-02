const test = require('node:test');
const assert = require('node:assert/strict');
require('./register-motion-ts.cjs');
const {KinematicActionResolver} = require('../src/engine/characters/KinematicActionResolver.ts');

function resolve(action, {detail, emotion, point, right, left, pose} = {}) {
  return KinematicActionResolver.resolve(action, emotion, point, right, left, pose, detail);
}

test('the declared action wins over mood, props, and other actors in its description', () => {
  const repair = resolve('repairs_a_valve', {
    detail: 'Another mechanic sobs over a notebook as people rush past.',
    emotion: 'sad', right: 'clipboard', left: 'book',
  });
  assert.equal(repair.recognized, true);
  assert.equal(repair.armAction, 'mechanical_work');
  assert.equal(repair.emotion, 'sad');
  assert.deepEqual(repair.socketMounts, {rightHand: 'clipboard', leftHand: 'book'});
  for (const [action, detail, expected] of [
    ['point at running people', 'Rushes across the square', 'point_target'],
    ['look_at', 'watch King study the ground', 'stand_calm'],
    ['point', 'Speaking verbatim line (point)', 'point_target'],
    ['talk', 'Points toward the workers fleeing a flood', 'gesturing'],
    ['inspect', 'Writes a report about a mechanic', 'inspect_standing'],
    ['hold_notebook', 'She writes in the notebook', 'carry_shoulder'],
    ['a sad mechanic repairs a valve', '', 'mechanical_work'],
    ['the mechanic repairs valves', '', 'mechanical_work'],
  ]) {
    const result = resolve(action, {detail, right: 'clipboard', emotion: 'sleepy'});
    assert.equal(result.armAction, expected, action);
    assert.equal(result.locomotion, undefined, action);
    assert.equal(result.recognized, true, action);
  }
});

test('one normalized predicate selects the gait, independent of later verbs', () => {
  for (const [action, gait] of [
    ['  WALK_to-Crate  ', 'walk'], ['approaches', 'walk'], ['strolling', 'walk'], ['entered', 'walk'],
    ['rushes_to_gate', 'run'], ['sprinted', 'run'], ['running', 'run'], ['fled', 'run'], ['hurries', 'run'],
    ['walk to inspect the gauge', 'walk'], ['run past a walking crowd', 'run'],
  ]) {
    const result = resolve(action, {detail: 'Stop and cry by the desk', right: 'document', emotion: 'sad'});
    assert.equal(result.locomotion, gait, action);
    assert.equal(result.recognized, true, action);
  }
  for (const action of ['runway', 'inspectional', 'moonwalk_backflip']) {
    assert.equal(resolve(action).locomotion, undefined, action);
    assert.equal(resolve(action).recognized, false, action);
  }
});

test('generic tags use the actor predicate, not environmental prose or a second subject', () => {
  for (const [action, detail, arms, gait] of [
    ['gesture', 'grab the sack and sprint down the trail', 'reach_inspect'],
    ['gesture', 'She points at workers running away', 'point_target'],
    ['idle', 'The actor is carefully inspecting a gauge while people run.', 'inspect_standing'],
    ['', 'Takes the letter from the tray', 'reach_inspect'],
    ['idle', 'Rushes toward the gate', 'stand_calm', 'run'],
    ['idle', 'She is running to the gate', 'stand_calm', 'run'],
    ['idle', 'Her left hand reaches for the button.', 'reach_inspect'],
    ['idle', 'Left hand rests on the rail.', 'stand_calm'],
    ['idle', 'His hand runs along the rail.', 'stand_calm'],
    ['idle', 'The crowd rushes through the station.', 'stand_calm'],
    ['idle', 'Running water covers the floor.', 'stand_calm'],
    ['idle', 'Crying children run outside.', 'stand_calm'],
    ['idle', 'Light flickers behind the counter.', 'stand_calm'],
    ['idle', 'Fire spreads across the floor.', 'stand_calm'],
    ['idle', 'At the desk, people run past a clipboard.', 'stand_calm'],
    ['gesture', 'A light flickers behind the running crowd', 'gesturing'],
    ['gesture', '1:1 video motion beat', 'gesturing'],
  ]) {
    const result = resolve(action, {detail, right: 'clipboard'});
    assert.equal(result.armAction, arms, detail);
    assert.equal(result.locomotion, gait, detail);
    assert.equal(result.recognized, true, detail);
  }
});

test('literal emotional performances can color idle but do not replace a concrete action', () => {
  assert.equal(resolve('idle', {emotion: 'laughing'}).armAction, 'laugh');
  assert.equal(resolve('idle', {emotion: 'sleeping'}).armAction, 'sleep');
  assert.equal(resolve('idle', {emotion: 'sad'}).armAction, 'stand_calm');
  assert.equal(resolve('idle', {emotion: 'crying', detail: 'checks a gauge'}).armAction, 'inspect_standing');
  assert.equal(resolve('hold still', {emotion: 'crying'}).armAction, 'stand_calm');
  assert.equal(resolve('unsupported_tag', {emotion: 'crying'}).recognized, false);
});

test('intentional stillness and an unresolved quiet fallback are distinguishable', () => {
  for (const action of ['rest', 'stand_calm', 'stop', 'wait', 'hold still', 'hold_position', 'hold the pose']) {
    const result = resolve(action, {detail: 'Rushes toward the exit', right: 'book', emotion: 'sad'});
    assert.equal(result.recognized, true, action);
    assert.equal(result.armAction, 'stand_calm', action);
    assert.equal(result.locomotion, undefined, action);
  }
  for (const action of ['', 'phases_through_wall', 'constructor']) {
    const result = resolve(action, {detail: 'The hall bursts into tears', emotion: 'sad', right: 'clipboard'});
    assert.equal(result.recognized, false, action);
    assert.equal(result.armAction, 'stand_calm', action);
    assert.equal(result.stance, 'stand', action);
    assert.equal(result.locomotion, undefined, action);
  }
});

test('general interactions map to contact, carry, and effort poses without locomotion', () => {
  for (const [action, arms] of [
    ['reaches-for', 'reach_inspect'], ['taking', 'reach_inspect'], ['picked_up', 'reach_inspect'],
    ['take-notes', 'write_notes'], ['take_a_sip', 'drink_sip'], ['takes a seat', 'idle'],
    ['places_object', 'interact_surface'], ['put-down', 'interact_surface'], ['sets the cup down', 'interact_surface'],
    ['press button', 'interact_surface'], ['pushes', 'interact_surface'], ['pulling', 'drag_strain'],
    ['holding a sack', 'carry_low'], ['carry_overhead', 'carry_overhead'], ['assembles', 'mechanical_work'],
  ]) {
    const result = resolve(action);
    assert.equal(result.recognized, true, action);
    assert.equal(result.armAction, arms, action);
    assert.equal(result.locomotion, undefined, action);
  }
  assert.ok(resolve('push').torsoPitch > resolve('place').torsoPitch);
});

test('existing stored action tags and expressive action families remain supported', () => {
  for (const [action, arms] of [
    ['assemble', 'mechanical_work'], ['inspect_seam', 'inspect_standing'], ['inspecting', 'inspect_standing'],
    ['turn_wheel', 'mechanical_work'], ['deposit_counter', 'interact_surface'], ['stamp_certificate', 'interact_surface'],
    ['lantern_watch', 'carry_shoulder'], ['inspect_standing', 'inspect_standing'], ['crouch_anthill', 'reach_inspect'],
    ['work_hammer', 'mechanical_work'], ['react_surprise', 'surprise_react'], ['panic_flail', 'panic_flail'],
    ['celebrate', 'celebrate_pump'], ['head_in_hands', 'facepalm'], ['collapse_kneel', 'kneel_despair'],
    ['sobbing', 'cry_weep'], ['laughing', 'laugh'], ['nods off', 'sleep'], ['clasped', 'arms_behind'],
    ['covers her ears', 'cover_ears'], ['shield-eyes', 'shield_eyes'], ['shivering', 'shiver'], ['write_notes', 'write_notes'],
    ['aim_gun', 'aim_two_handed'], ['fire_recoil', 'aim_two_handed'],
  ]) {
    const result = resolve(action);
    assert.equal(result.armAction, arms, action);
    assert.equal(result.recognized, true, action);
  }
});

test('only a supplied finite world point is passed through, including a valid origin', () => {
  for (const action of ['inspect', 'point', 'look_at', 'press', 'aim_gun', 'walk']) {
    assert.equal(Object.hasOwn(resolve(action), 'targetPoint'), false, action);
    const point = [-3, 1.4, 2];
    const result = resolve(action, {point});
    assert.deepEqual(result.targetPoint.toArray(), point);
    point[0] = 10;
    assert.equal(result.targetPoint.x, -3);
  }
  assert.deepEqual(resolve('point', {point: [0, 0, 0]}).targetPoint.toArray(), [0, 0, 0]);
  for (const point of [[NaN, 1, 2], [0, Infinity, 2], [1, 2], Array(3)]) {
    assert.equal(resolve('point', {point}).targetPoint, undefined);
  }
});

test('authored stance, contact height, and explicit joint overrides survive resolution', () => {
  assert.equal(resolve('inspect_ground').stance, 'crouch');
  assert.equal(resolve('inspect', {point: [2, 0.2, -1]}).stance, 'crouch');
  assert.equal(resolve('reach', {point: [2, 1.4, -1]}).stance, 'stand');
  assert.equal(resolve('inspect_standing', {point: [2, 0.2, -1], detail: 'kneels to inspect the floor'}).stance, 'stand');
  assert.equal(resolve('inspect', {detail: 'checks the gauge while someone runs on the ground'}).stance, 'stand');
  const pose = {crouch: 0, torsoPitch: -0.12, torsoRoll: 0.1, rightArm: [-0.5, 0.2, -0.4]};
  const result = resolve('kneel', {pose, left: 'lantern'});
  assert.equal(result.crouchDepth, 0);
  assert.equal(result.torsoPitch, pose.torsoPitch);
  assert.equal(result.torsoRoll, pose.torsoRoll);
  assert.equal(result.customPose, pose);
  assert.equal(result.socketMounts.leftHand, 'lantern');
});
