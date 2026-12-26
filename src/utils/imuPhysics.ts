export interface GravityVector {
  /** Horizontal gravity component in [-1, 1] (-1 = tilted left, +1 = tilted right) */
  x: number;
  /** Vertical gravity component in [-1, 1] (-1 = tilted up, +1 = tilted down) */
  y: number;
}

export interface SpringBodyState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  eyeX: number;
  eyeY: number;
  eyeVx: number;
  eyeVy: number;
}

export interface FacePhysicsConfig {
  maxOffsetX: number;
  maxOffsetY: number;
  maxTiltDeg: number;
  faceStiffness: number;
  faceDamping: number;
  eyeStiffness: number;
  eyeDamping: number;
}

export const DEFAULT_FACE_PHYSICS: FacePhysicsConfig = {
  maxOffsetX: 30,
  maxOffsetY: 18,
  maxTiltDeg: 16,
  faceStiffness: 58,
  faceDamping: 8.6,
  eyeStiffness: 92,
  eyeDamping: 11.2,
};

export const INITIAL_SPRING_BODY: SpringBodyState = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  angle: 0,
  vAngle: 0,
  eyeX: 0,
  eyeY: 0,
  eyeVx: 0,
  eyeVy: 0,
};

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function normalizeGravity(x: number, y: number): GravityVector {
  return {
    x: clamp(Number.isFinite(x) ? x : 0, -1, 1) || 0,
    y: clamp(Number.isFinite(y) ? y : 0, -1, 1) || 0,
  };
}

/**
 * Applies a saved neutral calibration offset so whatever resting angle the user
 * chose via "Calibrar" becomes the new (0, 0) center.
 */
export function applyGravityCalibration(
  raw: GravityVector,
  offset: GravityVector
): GravityVector {
  return normalizeGravity(raw.x - offset.x, raw.y - offset.y);
}

/**
 * Second-order damped spring-mass integrator for organic gravity "falling" motion.
 * Face glides toward the lower edge of the tilted screen with soft inertia and overshoot,
 * while eyes lead slightly faster for Pixar-like follow-through.
 */
export function stepFacePhysics(
  body: SpringBodyState,
  gravity: GravityVector,
  pointerOffset: { x: number; y: number },
  dtRaw: number,
  isDizzy: boolean,
  config: FacePhysicsConfig = DEFAULT_FACE_PHYSICS
): SpringBodyState {
  const dt = clamp(dtRaw, 0.001, 0.045);
  const g = normalizeGravity(gravity.x, gravity.y);

  // Target head translation falls toward the gravity direction
  const targetX = g.x * config.maxOffsetX + pointerOffset.x * 5;
  const targetY = g.y * config.maxOffsetY + pointerOffset.y * 4;
  // Subtle natural roll following horizontal tilt + vertical fall feel
  const targetAngle = g.x * config.maxTiltDeg + (isDizzy ? Math.sin(performance.now() * 0.011) * 7 : 0);

  // Semi-implicit Euler spring for face body
  const ax = (targetX - body.x) * config.faceStiffness - body.vx * config.faceDamping;
  const ay = (targetY - body.y) * config.faceStiffness - body.vy * config.faceDamping;
  const vx = body.vx + ax * dt;
  const vy = body.vy + ay * dt;
  const x = clamp(body.x + vx * dt, -config.maxOffsetX * 1.25, config.maxOffsetX * 1.25);
  const y = clamp(body.y + vy * dt, -config.maxOffsetY * 1.25, config.maxOffsetY * 1.25);

  const aAngle = (targetAngle - body.angle) * 48 - body.vAngle * 7.8;
  const vAngle = body.vAngle + aAngle * dt;
  const angle = clamp(body.angle + vAngle * dt, -config.maxTiltDeg * 1.45, config.maxTiltDeg * 1.45);

  // Lighter spring for eyes leading the face + pointer gaze
  const eyeTargetX = g.x * 5.5 + pointerOffset.x * 9;
  const eyeTargetY = g.y * 3 + pointerOffset.y * 5.5;
  const eax = (eyeTargetX - body.eyeX) * config.eyeStiffness - body.eyeVx * config.eyeDamping;
  const eay = (eyeTargetY - body.eyeY) * config.eyeStiffness - body.eyeVy * config.eyeDamping;
  const eyeVx = body.eyeVx + eax * dt;
  const eyeVy = body.eyeVy + eay * dt;
  const eyeX = clamp(body.eyeX + eyeVx * dt, -18, 18);
  const eyeY = clamp(body.eyeY + eyeVy * dt, -13, 13);

  return { x, y, vx, vy, angle, vAngle, eyeX, eyeY, eyeVx, eyeVy };
}

/**
 * Accumulates shake energy from gyroscope/accelerometer deltas or manual tilt whips.
 * Decays smoothly when still so brief small tilts never trigger dizziness.
 */
export function accumulateShakeEnergy(
  prevEnergy: number,
  motionDelta: number,
  dtRaw: number
): number {
  const dt = clamp(dtRaw, 0.001, 0.1);
  const decayed = Math.max(0, prevEnergy - dt * 0.42);
  const impulse = Math.max(0, motionDelta - 0.14) * 0.62;
  return clamp(decayed + impulse, 0, 1.8);
}

export function shouldTriggerDizzy(shakeEnergy: number): boolean {
  return shakeEnergy >= 1.0;
}

/**
 * Converts browser DeviceOrientationEvent (gamma/beta in degrees) into normalized gravity vector.
 */
export function deviceOrientationToGravity(
  gammaDeg: number | null | undefined,
  betaDeg: number | null | undefined
): GravityVector {
  const gamma = typeof gammaDeg === 'number' && Number.isFinite(gammaDeg) ? gammaDeg : 0;
  // Natural handheld upright angle is around beta ~ 45 deg; subtract 45 so resting feels centered
  const beta = typeof betaDeg === 'number' && Number.isFinite(betaDeg) ? betaDeg - 45 : 0;
  return normalizeGravity(gamma / 38, beta / 38);
}

/**
 * Computes visual 3D bezel tilt angles so the simulated Waveshare frame turns smoothly with gravity.
 */
export function gravityToBezelTransform(gravity: GravityVector): {
  rotateY: number;
  rotateX: number;
  rotateZ: number;
} {
  const g = normalizeGravity(gravity.x, gravity.y);
  return {
    rotateY: g.x * 16 || 0,
    rotateX: -g.y * 12 || 0,
    rotateZ: g.x * 9 || 0,
  };
}
