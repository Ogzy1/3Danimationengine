const test = require('node:test');
const assert = require('node:assert/strict');
const {PerspectiveCamera, Vector3} = require('three');
const {compilePerformances, samplePerformance} = require('../src/engine/director/ActorPerformance.ts');
const {contactPhase, WALK_CYCLE_DISTANCE} = require('../src/engine/math/rig-motion.ts');
const {DirectorCamera} = require('../src/engine/director/Cinematography.ts');
const {UniversalRig} = require('../src/engine/characters/UniversalRig.ts');
const demo = require('../examples/gate-cue.json').project;

const person = (id, extra = {}) => ({id, name: id, initialPosition: [0, 0, 0], ...extra});
const act = (action, startTime, endTime, extra = {}) => ({actorId: 'Jo', action, startTime, endTime, ...extra});
const shot = (startTime, endTime, actorEvents, extra = {}) => ({id: 'shot', startTime, endTime, actorEvents, ...extra});
const plan = (scenes, extra = {}) => compilePerformances({characters: [person('Jo')], scenes, ...extra});
const at = (s, t) => samplePerformance(s, t).get('Jo');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

test('all event windows are half-open; nested beats run on the event clock', () => {
  const [s] = plan([shot(6, 14, [act('wait', 7, 9), act('press', 10, 14, {actionBeats: [
    {start: 0.25, end: 0.75, action: 'point'},
  ]})])]);
  assert.equal(at(s, 6), undefined);
  assert.equal(at(s, 8.99).beat.action, 'wait');
  assert.equal(at(s, 9), undefined);
  assert.equal(at(s, 10).beat.action, 'stand_calm');
  assert.equal(at(s, 11).beat.action, 'point');
  close(at(s, 12).progress, 0.5);
  close(at(s, 12).elapsed, 1);
  assert.equal(at(s, 13).beat.action, 'stand_calm');
  assert.equal(at(s, 14), undefined);
});

test('walk waypoints are shared; stationary beats and cuts inherit the landed mark', () => {
  const [s, next] = plan([shot(0, 4, [act('walk', 0, 4, {targetPos: [0, 0, 4], actionBeats: [
    {start: 0, end: 0.25, action: 'walk'}, {start: 0.25, end: 0.5, action: 'walk', targetPos: [0, 0, 2]},
    {start: 0.5, end: 0.75, action: 'press', targetPos: [9, 0, 9]}, {start: 0.75, end: 1, action: 'walk'},
  ]})]), shot(4, 5, [act('wait', 4, 5)])]);
  assert.deepEqual(at(s, 1).position, [0, 0, 1]);
  assert.deepEqual(at(s, 2.75).position, [0, 0, 2]);
  assert.equal(at(s, 2.75).directive.targetPoint, undefined);
  assert.deepEqual(at(next, 4).position, [0, 0, 4]);
});

test('gait counts distance in scaled rig units, including a pivot, with a fixed dressing anchor', () => {
  const [s] = plan([shot(0, 4, [act('walk', 0, 4, {targetPos: [2, 0, 0]})])], {characters: [person('Jo', {scale: 0.5})]});
  assert.deepEqual(at(s, 0.1).position, [0, 0, 0]);
  close(at(s, 0.1).phase, 0);
  for (const t of [0.4, 0.9, 1.5, 3.1, 3.99]) {
    const a = at(s, t);
    close(a.phase * 0.5 * WALK_CYCLE_DISTANCE, a.position[0]);
    close(a.yaw, Math.PI / 2);
    assert.deepEqual(s.dressingCenter, [0, 0, 0]);
  }
});

test('warnings surface treadmill paths, mid-shot teleports, unsupported verbs and bad reaches', () => {
  const [s] = plan([shot(0, 4, [act('walk', 0, 1, {targetPos: [0, 0, 0]}), act('press', 1, 2, {
    startPos: [8, 0, 0], lookAtPos: [8, 4, 0],
  }), act('xyzzy', 2, 4)])]);
  assert.equal(at(s, 0.5).beat.cycles, 0);
  assert.deepEqual(at(s, 1).position, [0, 0, 0]);
  for (const issue of ['no ground travel', 'start mark jumps', 'beyond reach', 'unsupported action']) {
    assert.ok(s.issues.some(i => i.includes(issue)), issue);
  }
});

test('weak tags may use their own stage direction, not the other actor or the narrator', () => {
  const [s] = plan([shot(0, 3, [act('idle', 0, 3), {...act('wait', 0, 3), actorId: 'Lou'}], {
    visualAction: 'Lou waits while Jo presses the button.', narrationLine: 'Everyone is running.',
  })], {characters: [person('Jo'), person('Lou')]});
  const cast = samplePerformance(s, 1);
  assert.equal(cast.get('Jo').directive.armAction, 'interact_surface');
  assert.equal(cast.get('Lou').directive.armAction, 'stand_calm');
  assert.equal(cast.get('Jo').beat.cycles, 0);
});

test('partner gaze resolves from the same frame regardless of cast or seek order', () => {
  const actors = [person('Jo'), person('Lou', {scale: 1.5})];
  const events = [act('watch', 0, 4, {lookAtTargetId: 'Lou'}), {...act('walk', 0, 4, {targetPos: [0, 0, 3]}), actorId: 'Lou'}];
  const get = chars => plan([shot(0, 4, events)], {characters: chars})[0];
  const s = get(actors), reverse = get([...actors].reverse());
  for (const t of [3.5, 0.5, 2.2, 0.5]) {
    const cast = samplePerformance(s, t), target = at(reverse, t).directive.targetPoint;
    assert.deepEqual(cast.get('Jo').directive.targetPoint.toArray(), target.toArray());
    close(target.z, cast.get('Lou').position[2]);
    close(target.y, 1.34 * 1.5);
  }
});

test('contactWord pins the actual contact phase without moving neighboring event boundaries', () => {
  const [s] = plan([shot(0, 4, [act('press', 0, 3, {contactWord: 'switch'}), act('press', 3, 4, {contactWord: 'missing'})])], {
    wordsTimeline: [{word: 'SWITCH!', s: 2.1, e: 2.45}],
  });
  close(at(s, 2.1).progress, contactPhase('interact_surface'));
  assert.ok(at(s, 2.0).progress < at(s, 2.1).progress);
  assert.ok(at(s, 2.2).progress > at(s, 2.1).progress);
  close(at(s, 3).progress, 0);
  assert.match(s.issues.join('\n'), /cannot pin 'missing'/);
});

test('sampled holds do not restart, but explicit repetitions and equipment changes still do', () => {
  const samples = Array.from({length: 4}, (_, i) => ({start: i/4, end: (i+1)/4, action: 'celebrate', emotion: i < 2 ? 'happy' : 'shocked'}));
  const [s] = plan([shot(0, 4, [act('gesture', 0, 4, {actionBeats: samples})])]);
  close(at(s, 1).progress, 0.25); close(at(s, 2).progress, 0.5);
  assert.equal(at(s, 2).directive.emotion, 'shocked');
  assert.match(s.issues.join('\n'), /4 repeated/);
  const [work] = plan([shot(0, 4, [act('repair', 0, 4, {actionBeats: samples.map((b, i) => ({...b, action: 'repair', ...(i === 0 ? {equippedItem: 'wrench'} : i === 3 ? {equippedItem: 'none'} : {})}))})])]);
  close(at(work, 2).progress, 0);
  assert.equal(at(work, 2).directive.socketMounts.rightHand, 'wrench');
  assert.equal(at(work, 3).directive.socketMounts.rightHand, 'none');
});

test('the proof shot holds the tripod and the button responds after the reachable hit', () => {
  const [s] = compilePerformances(demo), scene = demo.scenes[0];
  assert.deepEqual(s.issues, []);
  const press = s.tracks[0].beats.find(b => b.action === 'press');
  const hit = press.start + (press.end - press.start) * contactPhase(press.directive.armAction);
  const frame = Math.ceil(hit * demo.fps);
  const gate = scene.setPieces[0].primitives.find(p => p.motion).motion;
  assert.ok(gate.startFraction * demo.totalDurationSeconds - hit >= 0);
  assert.ok(gate.startFraction * demo.totalDurationSeconds - hit < 2 / demo.fps);
  assert.equal(frame, 74);
  const cam = new PerspectiveCamera(), director = new DirectorCamera(cam);
  for (const t of [0.2, 2.5, 4.7]) {
    director.applyCue(scene.camera, t, {kit: samplePerformance(s, t).get('kit').position});
    assert.deepEqual(cam.position.toArray(), scene.camera.startPos);
    close(cam.fov, scene.camera.fovStart);
    close(cam.getWorldDirection(new Vector3()).dot(new Vector3(...scene.camera.lookAtTarget).sub(cam.position).normalize()), 1);
  }
});

test('voxel hands use the same beat clock and contact mark, even when seeking backwards', () => {
  const actor = person('Jo', {archetype: 'blocky_voxel', scale: 0.8, initialPosition: [1, 0, 2],
    colors: {skin: '#abcdba', shirt: '#996644', pants: '#335566'}});
  const target = [0.91, 1.04, 2.31];
  const [s] = plan([shot(0, 1, [act('press', 0, 1, {lookAtPos: target})])], {characters: [actor]});
  const rig = new UniversalRig(actor);
  function palm(t) {
    const sample = at(s, t);
    rig.root.position.set(...sample.position);
    rig.root.rotation.y = sample.yaw;
    rig.perform(sample);
    return rig.itemSocket.getWorldPosition(new Vector3());
  }
  const mark = new Vector3(...target), entry = palm(0.08);
  assert.ok(entry.distanceTo(mark) > 0.25);
  assert.ok(palm(contactPhase('interact_surface')).distanceTo(mark) < 1e-6);
  assert.ok(palm(0.65).distanceTo(mark) < 1e-6);
  assert.ok(palm(0.99).distanceTo(mark) > 0.25);
  assert.ok(palm(0.08).distanceTo(entry) < 1e-8);
});
