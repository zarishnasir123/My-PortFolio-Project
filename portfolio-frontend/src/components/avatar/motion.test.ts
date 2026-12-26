import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AvatarMotion,
  BLINK_LENGTH,
  DEFAULT_RANGE,
  STRAIGHT_AHEAD,
  blinkAmount,
  gazeTowards,
  nextBlinkDelay,
  readRange,
  softLimit,
  type Gaze,
} from "./motion.ts";

/** Runs the avatar for a number of seconds and hands every pose to a check. */
function run(motion: AvatarMotion, gaze: Gaze, seconds: number, rate = 60, check = () => {}) {
  for (let frame = 0; frame < seconds * rate; frame += 1) {
    motion.step(1 / rate, gaze);
    check();
  }
}

test("a point to the right and below gives a positive yaw and pitch", () => {
  const gaze = gazeTowards(300, 200, 500);
  assert.ok(gaze.yaw > 0 && gaze.pitch > 0);
  assert.deepEqual(gazeTowards(0, 0, 500), { yaw: 0, pitch: 0 });
  assert.equal(gazeTowards(-300, 0, 500).yaw, -gazeTowards(300, 0, 500).yaw);
});

test("the soft limit keeps small values and never passes the limit", () => {
  assert.ok(Math.abs(softLimit(1, 15) - 1) < 0.01);
  assert.ok(softLimit(1000, 15) <= 15);
  assert.ok(softLimit(-1000, 15) >= -15);
});

test("head and eyes stay inside their range, whatever the target", () => {
  const motion = new AvatarMotion();
  const { pose } = motion;
  const targets: Gaze[] = [
    { yaw: 90, pitch: 90 },
    { yaw: -90, pitch: -90 },
    { yaw: 90, pitch: -90 },
    { yaw: -90, pitch: 90 },
  ];
  for (const target of targets) {
    run(motion, target, 0.4, 60, () => {
      assert.ok(Math.abs(pose.headYaw) <= DEFAULT_RANGE.headYaw);
      assert.ok(Math.abs(pose.headPitch) <= DEFAULT_RANGE.headPitch);
      assert.ok(Math.abs(pose.eyeYaw) <= DEFAULT_RANGE.eyeYaw);
      assert.ok(pose.eyePitch >= -DEFAULT_RANGE.eyePitchUp);
      assert.ok(pose.eyePitch <= DEFAULT_RANGE.eyePitchDown);
    });
  }
});

test("the head stops before her face gets flat", () => {
  const motion = new AvatarMotion();
  run(motion, { yaw: 89, pitch: 0 }, 4);
  assert.ok(motion.pose.headYaw > 11 && motion.pose.headYaw < 12.5);
});

test("the eyelids come down a little when she looks down, and only then", () => {
  const motion = new AvatarMotion();
  run(motion, { yaw: 0, pitch: 60 }, 3);
  assert.ok(motion.pose.blink > 0.2 && motion.pose.blink < 0.4);
  run(motion, { yaw: 0, pitch: -60 }, 3);
  assert.equal(motion.pose.blink, 0);
});

test("the neck goes to the same side as the head, and never further than its shape allows", () => {
  const motion = new AvatarMotion();
  run(motion, { yaw: 80, pitch: 0 }, 2);
  assert.ok(motion.pose.neck > 0.5 && motion.pose.neck <= 1);
  run(motion, { yaw: -80, pitch: 0 }, 2);
  assert.ok(motion.pose.neck < -0.5 && motion.pose.neck >= -1);
});

test("the eyes lead and the head follows", () => {
  const motion = new AvatarMotion();
  const target = { yaw: 20, pitch: 0 };
  run(motion, target, 0.1);
  const early = { ...motion.pose };
  assert.ok(early.eyeYaw > early.headYaw * 2, "after 0.1 s mostly the eyes have moved");
  run(motion, target, 2);
  assert.ok(motion.pose.headYaw > early.headYaw * 2, "later the head has caught up");
  assert.ok(motion.pose.eyeYaw < early.eyeYaw + DEFAULT_RANGE.eyeYaw / 2);
});

test("a posture turns only her head, and her eyes stay with the visitor", () => {
  const motion = new AvatarMotion();
  const posture = { yaw: 4, pitch: -2 };
  for (let frame = 0; frame < 180; frame += 1) motion.step(1 / 60, STRAIGHT_AHEAD, posture);
  const { headYaw, eyeYaw, headPitch, eyePitch } = motion.pose;
  assert.ok(headYaw > 3 && headPitch < -1.5);
  assert.ok(Math.abs(headYaw + eyeYaw) < 0.3 && Math.abs(headPitch + eyePitch) < 0.3);
});

test("it reports when it is still, so that the drawing can stop", () => {
  const motion = new AvatarMotion();
  assert.equal(motion.step(1 / 60, STRAIGHT_AHEAD), false);
  assert.equal(motion.step(1 / 60, { yaw: 30, pitch: 10 }), true);
  run(motion, { yaw: 30, pitch: 10 }, 3);
  assert.equal(motion.step(1 / 60, { yaw: 30, pitch: 10 }), false);
  run(motion, STRAIGHT_AHEAD, 3);
  assert.ok(Math.abs(motion.pose.headYaw) < 0.05, "back to the middle");
});

test("the first frame after a long pause is an ordinary step", () => {
  const motion = new AvatarMotion();
  motion.step(40, { yaw: 60, pitch: 0 });
  assert.ok(motion.pose.headYaw < 3);
});

test("a blink closes the eyes fully and opens them again", () => {
  assert.equal(blinkAmount(0), 0);
  assert.equal(blinkAmount(0.09), 1);
  assert.equal(blinkAmount(BLINK_LENGTH), 0);

  const motion = new AvatarMotion();
  motion.startBlink();
  let most = 0;
  let frames = 0;
  while (motion.step(1 / 60, STRAIGHT_AHEAD)) {
    most = Math.max(most, motion.pose.blink);
    frames += 1;
    assert.ok(frames < 60, "a blink ends");
  }
  assert.equal(most, 1);
  assert.equal(motion.pose.blink, 0);
});

test("blinks come at irregular but sensible intervals", () => {
  assert.ok(Math.abs(nextBlinkDelay(() => 0.5) - 4.3) < 1e-9);
  for (let i = 0; i < 200; i += 1) {
    const delay = nextBlinkDelay();
    assert.ok(delay > BLINK_LENGTH && delay <= 6.2);
  }
});

test("a quick second blink closes the eyes again", () => {
  const motion = new AvatarMotion();
  motion.startBlink();
  run(motion, STRAIGHT_AHEAD, nextBlinkDelay(() => 0));
  assert.equal(motion.pose.blink, 0);
  motion.startBlink();
  let most = 0;
  run(motion, STRAIGHT_AHEAD, BLINK_LENGTH, 60, () => {
    most = Math.max(most, motion.pose.blink);
  });
  assert.equal(most, 1);
});

test("a smile comes and goes without a jump", () => {
  const motion = new AvatarMotion();
  motion.setSmile(true);
  motion.step(1 / 60, STRAIGHT_AHEAD);
  assert.ok(motion.pose.smile > 0 && motion.pose.smile < 0.1);
  run(motion, STRAIGHT_AHEAD, 2);
  assert.ok(motion.pose.smile > 0.99);
  motion.setSmile(false);
  run(motion, STRAIGHT_AHEAD, 2);
  assert.ok(motion.pose.smile < 0.01);
});

test("the range comes from the model file, with defaults for what is missing", () => {
  assert.deepEqual(readRange(undefined), DEFAULT_RANGE);
  assert.deepEqual(readRange({ headYaw: 20 }), { ...DEFAULT_RANGE, headYaw: 20 });
  assert.deepEqual(readRange({ headYaw: "20", headPitch: -3, eyeYaw: 400 }), DEFAULT_RANGE);
});
