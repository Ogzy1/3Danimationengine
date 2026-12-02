const assert = require('node:assert/strict');
const test = require('node:test');
const THREE = require('three');
const {GeometricRig3D} = require('../src/engine/characters/GeometricRig3D.ts');
const {WALK_CYCLE_DISTANCE, RUN_CYCLE_DISTANCE, contactPhase} = require('../src/engine/math/rig-motion.ts');

const rig = (scale = 1) => new GeometricRig3D({id: 'performer', headwear: 'none', outfit: 'plain', scale});
const world = object => object.getWorldPosition(new THREE.Vector3());
const floor = shoe => new THREE.Box3().setFromObject(shoe).min.y;
const near = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
const joints = ['pelvis', 'chest', 'headGroup', 'rightShoulder', 'rightElbow', 'rightHandSocket', 'leftShoulder',
  'leftElbow', 'leftHandSocket', 'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftFoot', 'rightFoot'];
const transforms = (r, names = joints) => names.map(name => [
  ...r[name].position.toArray(), ...r[name].quaternion.toArray(), ...r[name].scale.toArray(),
]);

function play(r, armAction, progress, options = {}, time = 3 * progress) {
  r.applyKinematicDirective({recognized: true, stance: 'stand', crouchDepth: 0, torsoPitch: 0,
    torsoYaw: 0, torsoRoll: 0, armAction, ...options}, time, progress, 0.4);
  r.root.updateWorldMatrix(true, true);
}

test('one-shot gestures anticipate, hold the actual joints still, then recover', () => {
  const r = rig();
  const poses = [
    ['inspect_standing', .14, .48, .71], ['reach_inspect', .18, .52, .68],
    ['point_target', .12, .38, .68], ['interact_surface', .16, .50, .65],
    ['drink_sip', .13, .55, .73], ['carry_overhead', .24, .59, .78],
    ['surprise_react', .07, .26, .49], ['mechanical_work', .29, .45, .61],
    ['drag_strain', .20, .53, .71], ['celebrate_pump', .17, .38, .60], ['cover_ears', .08, .30, .64],
  ];
  for (const [action, ready, hit, held] of poses) {
    const [start, prep, contact, hold, recovery] = [0, ready, hit, held, 1].map(p => {
      play(r, action, p);
      return world(r.rightHandSocket);
    });
    assert.ok(start.distanceTo(prep) > .025, `${action}: missing anticipation`);
    assert.ok(prep.distanceTo(contact) > .18, `${action}: missing stroke`);
    near(contact.distanceTo(hold), 0);
    assert.ok(hold.distanceTo(recovery) > .15, `${action}: did not release`);
    if (action === 'mechanical_work') assert.ok(prep.y > contact.y + .2, 'windup must precede the downstroke');
    if (action === 'carry_overhead') assert.ok(contact.y > world(r.headMesh).y, 'load was not raised');
  }
  const calm = ['stand_calm', 'arms_behind', 'carry_low'].map(action => {
    play(r, action, .17);
    const start = transforms(r);
    play(r, action, .82);
    assert.deepEqual(transforms(r), start, `${action} is an intentional hold`);
    return world(r.rightHandSocket);
  });
  assert.ok(calm[0].distanceTo(calm[1]) > .06 && calm[0].distanceTo(calm[2]) > .06);
});

test('the published contact phase lands a surface press or a braced pull grip', () => {
  const r = rig();
  for (const [action, target] of [['interact_surface', new THREE.Vector3(.32, 1.03, .43)], ['drag_strain', new THREE.Vector3(.26, 1.02, .34)]]) {
    const hit = contactPhase(action);
    assert.ok(hit > 0 && hit < 1);
    play(r, action, hit - .08, {targetPoint: target});
    assert.ok(world(r.rightHandSocket).distanceTo(target) > .02);
    for (const p of [hit, hit + .18]) {
      play(r, action, p, {targetPoint: target});
      near(world(r.rightHandSocket).distanceTo(target), 0);
    }
  }
  assert.equal(contactPhase('stand_calm'), undefined);
  assert.equal(contactPhase('unrecognized_action'), undefined);
});

test('reachable world targets drive the wrist and the eye line under parent rotation and scale', () => {
  const r = rig(1.35), parent = new THREE.Group();
  parent.position.set(3, .7, -2);
  parent.scale.setScalar(.8);
  parent.rotation.y = -.6;
  parent.add(r.root);
  r.root.position.set(-1, .25, 2);
  r.root.rotation.y = 1.1;
  for (const action of ['reach_inspect', 'inspect_standing', 'interact_surface', 'point_target', 'mechanical_work']) {
    for (const x of [-.02, .31]) {
      const target = r.root.localToWorld(new THREE.Vector3(x, 1.09, .39));
      const original = target.clone();
      play(r, action, .56, {targetPoint: target});
      near(world(r.rightHandSocket).distanceTo(target), 0);
      near(world(r.rightShoulder).distanceTo(world(r.rightElbow)), r.upperArmLength * 1.35 * .8);
      near(world(r.rightElbow).distanceTo(world(r.rightHandSocket)), r.forearmLength * 1.35 * .8);
      near(r.rightShoulder.matrixWorld.determinant(), (1.35 * .8) ** 3);
      const eyeRay = r.eyesGroup.getWorldDirection(new THREE.Vector3());
      assert.ok(eyeRay.angleTo(target.clone().sub(world(r.eyesGroup))) < .025, `${action}: eyes not on contact`);
      assert.deepEqual(target.toArray(), original.toArray(), 'caller-owned target mutated');
    }
  }
  const far = r.root.localToWorld(new THREE.Vector3(2, 2, 3));
  r.reachRightHandTo(far);
  const shoulder = world(r.rightShoulder), reach = world(r.rightHandSocket).sub(shoulder);
  near(reach.length(), (r.upperArmLength + r.forearmLength) * 1.35 * .8, .002);
  near(reach.angleTo(far.sub(shoulder)), 0);
});

test('a lifted cup rim actually meets the mouth and stays there through the sip', () => {
  const r = rig(1.2), mount = {socketMounts: {rightHand: 'coffee_cup'}};
  r.root.rotation.y = .9;
  r.root.position.set(-1, .2, 2);
  play(r, 'drink_sip', 0, mount);
  const start = world(r.rightHandSocket), cup = r.equippedPropGroup;
  for (const p of [.54, .72]) {
    play(r, 'drink_sip', p, mount);
    assert.equal(r.equippedPropGroup, cup);
    const body = cup.children[0], positions = body.geometry.attributes.position, lips = world(r.mouthDeadpan);
    let rimDistance = Infinity;
    for (let i = 0; i < positions.count; i++) {
      const vertex = new THREE.Vector3().fromBufferAttribute(positions, i);
      if (vertex.y > .049) rimDistance = Math.min(rimDistance, body.localToWorld(vertex).distanceTo(lips));
    }
    assert.ok(rimDistance < .018, `physical rim misses lips by ${rimDistance}`);
    assert.ok(world(r.rightHandSocket).y > start.y + .35);
  }
  play(r, 'drink_sip', 1, mount);
  assert.ok(world(r.rightHandSocket).y < start.y + .1);
});

test('both shoe soles remain planted on the actor plane through grounded stances', () => {
  const r = rig(1.6);
  r.root.rotation.y = -.91;
  r.root.position.set(1.2, .85, -2);
  for (const [action, stance, depth] of [['stand_calm', 'stand', 0], ['reach_inspect', 'crouch', .65],
    ['interact_surface', 'stand', .12], ['kneel_despair', 'kneel', .68], ['idle', 'sit', .55],
    ['surprise_react', 'crouch', .19], ['drag_strain', 'crouch', .2], ['celebrate_pump', 'stand', 0]]) {
    let feet;
    for (const p of [0, .16, .45, .65, .95]) {
      play(r, action, p, {stance, crouchDepth: depth});
      const now = [r.leftFoot, r.rightFoot].map(shoe => {
        near(floor(shoe), .85);
        return world(shoe);
      });
      if (feet) now.forEach((foot, i) => near(foot.distanceTo(feet[i]), 0));
      feet = now;
    }
  }
});

for (const [method, distance, running] of [['setWalkGait', WALK_CYCLE_DISTANCE, false], ['setRunningGait', RUN_CYCLE_DISTANCE, true]]) {
  test(`${method}: feet lock in world space, swing clears the floor, finite paths start and finish standing`, () => {
    const scale = 1.4, r = rig(scale), start = new THREE.Vector3(1, .48, -1);
    r.root.rotation.y = .77;
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(r.root.quaternion);
    r.setStandingPose();
    const standing = transforms(r);
    for (const total of [undefined, 2.37, .17]) {
      let previous, maxHeight = 0, plantedPairs = 0, flight = 0;
      for (let i = 0; i <= 160; i++) {
        const travel = (total ?? 1) * i / 160;
        r.root.position.copy(start).addScaledVector(forward, travel * distance * scale);
        r[method](travel, total);
        r.root.updateWorldMatrix(true, true);
        if (total !== undefined && (i === 0 || i === 160)) {
          transforms(r).forEach((values, j) => values.forEach((value, k) => near(value, standing[j][k])));
        }
        const samples = [r.leftFoot, r.rightFoot].map((shoe, j) => {
          const point = world(shoe), height = (floor(shoe) - start.y) / scale;
          assert.ok(height >= -1e-6, `shoe under floor by ${-height}`);
          maxHeight = Math.max(height, maxHeight);
          if (previous && height < 1e-7 && previous[j].height < 1e-7) {
            near(point.distanceTo(previous[j].point), 0, 1e-5);
            plantedPairs++;
          }
          return {height, point};
        });
        if (samples.every(foot => foot.height > .0001)) flight++;
        previous = samples;
      }
      assert.ok(plantedPairs > 60, 'not enough stance samples');
      if (total === undefined) {
        assert.ok(maxHeight > (running ? .16 : .07) && maxHeight < (running ? .24 : .13));
        assert.ok(running ? flight > 10 : flight === 0, 'wrong flight/double support for this gait');
      }
    }
  });
}

test('seeks and facial expressions do not leak into body transforms; custom joints win over target IK', () => {
  const r = rig(), root = [r.root.position.toArray(), r.root.quaternion.toArray(), r.root.scale.toArray()];
  const customPose = {torsoPitch: .22, headPitch: .14, headYaw: -.24, headRoll: .09, rightArm: [-.65, .36, -.78], crouch: .41};
  const opts = {targetPoint: new THREE.Vector3(.3, 1.03, .37), customPose, emotion: 'sleeping', socketMounts: {rightHand: 'wrench', leftHand: 'book'}};
  play(r, 'point_target', .55, opts);
  const body = transforms(r), face = () => transforms(r, ['leftEye', 'mouthFrown', 'mouthOpen', 'mouthTalkCavity']);
  const settledFace = face(), wrench = r.equippedPropGroup, book = r.leftHandSocket.getObjectByName('prop_left_mount');
  for (const emotion of ['crying', 'shocked', 'talk']) r.setExpression(emotion, .8, .3, -.5, 1.7);
  assert.deepEqual(transforms(r), body);
  r.setSittingOnStoolPose();
  r.setRunningGait(.93);
  play(r, 'drink_sip', .6, {socketMounts: {rightHand: 'cup'}});
  play(r, 'point_target', .55, opts);
  assert.deepEqual(transforms(r), body);
  assert.deepEqual(face(), settledFace);
  near(r.headGroup.rotation.y, customPose.headYaw);
  near(r.headGroup.rotation.z, customPose.headRoll);
  near(r.rightShoulder.rotation.x, customPose.rightArm[0]);
  near(r.rightElbow.rotation.x, customPose.rightArm[2]);
  assert.equal(r.equippedPropGroup, wrench);
  assert.equal(r.leftHandSocket.getObjectByName('prop_left_mount'), book);
  assert.deepEqual([r.root.position.toArray(), r.root.quaternion.toArray(), r.root.scale.toArray()], root);
});
