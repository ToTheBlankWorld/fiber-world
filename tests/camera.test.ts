import { describe, expect, it } from 'vitest';
import { computeOrbitSensitivity } from '../src/scene/camera/CameraRig';

describe('camera orbit sensitivity scaling', () => {
  it('scales rotation and zoom sensitivity smoothly with altitude', () => {
    const close = computeOrbitSensitivity(1.16, 48);
    const medium = computeOrbitSensitivity(1.5, 44);
    const nominal = computeOrbitSensitivity(2.68, 34);
    const far = computeOrbitSensitivity(8.0, 34);

    // Very close-up rotation slows down substantially relative to default distance
    expect(close.rotateSpeed).toBeGreaterThanOrEqual(0.038);
    expect(close.rotateSpeed).toBeLessThan(0.06);
    expect(close.rotateSpeed).toBeLessThan(medium.rotateSpeed);
    expect(medium.rotateSpeed).toBeLessThan(nominal.rotateSpeed);

    // Default framing keeps ~0.50 rotateSpeed and 0.80 zoomSpeed
    expect(nominal.rotateSpeed).toBeCloseTo(0.5, 2);
    expect(nominal.zoomSpeed).toBeCloseTo(0.8, 2);

    // Close-up wheel zoom is gentler than default
    expect(close.zoomSpeed).toBeLessThan(nominal.zoomSpeed);
    expect(close.zoomSpeed).toBeGreaterThan(0.38);

    // Far zoom caps upper rotation speed
    expect(far.rotateSpeed).toBeLessThanOrEqual(0.75);
  });
});
