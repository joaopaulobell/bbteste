import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accumulateShakeEnergy,
  applyGravityCalibration,
  deviceOrientationToGravity,
  gravityToBezelTransform,
  INITIAL_SPRING_BODY,
  normalizeGravity,
  shouldTriggerDizzy,
  stepFacePhysics,
} from './imuPhysics';

test('normalizeGravity clamps out-of-range and non-finite inputs', () => {
  assert.deepEqual(normalizeGravity(2.5, -3), { x: 1, y: -1 });
  assert.deepEqual(normalizeGravity(Number.NaN, Number.POSITIVE_INFINITY), { x: 0, y: 0 });
});

test('applyGravityCalibration zeroes resting angle and tracks relative tilt', () => {
  const restingOffset = { x: 0.25, y: 0.4 };
  assert.deepEqual(applyGravityCalibration({ x: 0.25, y: 0.4 }, restingOffset), { x: 0, y: 0 });
  const tiltedRight = applyGravityCalibration({ x: 0.75, y: 0.4 }, restingOffset);
  assert.ok(Math.abs(tiltedRight.x - 0.5) < 0.0001);
  assert.equal(tiltedRight.y, 0);
  assert.deepEqual(applyGravityCalibration({ x: 1, y: -1 }, { x: -0.5, y: 0.5 }), { x: 1, y: -1 });
});

test('stepFacePhysics moves face smoothly toward gravity direction with velocity inertia', () => {
  let body = { ...INITIAL_SPRING_BODY };
  for (let i = 0; i < 30; i += 1) {
    body = stepFacePhysics(body, { x: 1, y: 0 }, { x: 0, y: 0 }, 0.016, false);
  }
  assert.ok(body.x > 18, `expected face to fall right, got x=${body.x}`);
  assert.ok(body.angle > 6, `expected positive roll tilt, got angle=${body.angle}`);
  assert.ok(body.eyeX > 4, `expected eyes to lead right, got eyeX=${body.eyeX}`);
});

test('stepFacePhysics settles back near center when gravity returns to neutral', () => {
  let body = { ...INITIAL_SPRING_BODY, x: 32, y: 12, angle: 14 };
  for (let i = 0; i < 120; i += 1) {
    body = stepFacePhysics(body, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.016, false);
  }
  assert.ok(Math.abs(body.x) < 1.5, `expected settled x near 0, got ${body.x}`);
  assert.ok(Math.abs(body.angle) < 1.5, `expected settled angle near 0, got ${body.angle}`);
});

test('accumulateShakeEnergy triggers dizzy on strong repeated shakes and decays when still', () => {
  let energy = 0;
  for (let i = 0; i < 6; i += 1) {
    energy = accumulateShakeEnergy(energy, 0.55, 0.05);
  }
  assert.equal(shouldTriggerDizzy(energy), true);

  for (let i = 0; i < 50; i += 1) {
    energy = accumulateShakeEnergy(energy, 0, 0.1);
  }
  assert.equal(shouldTriggerDizzy(energy), false);
  assert.equal(energy, 0);
});

test('deviceOrientationToGravity and gravityToBezelTransform map angles accurately', () => {
  const gRight = deviceOrientationToGravity(38, 45);
  assert.equal(gRight.x, 1);
  assert.equal(gRight.y, 0);

  const bezel = gravityToBezelTransform(gRight);
  assert.equal(bezel.rotateY, 16);
  assert.equal(bezel.rotateZ, 9);
  assert.equal(bezel.rotateX, 0);
});
