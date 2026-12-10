import { describe, expect, it, vi } from 'vitest';

import {
  createMedicationCameraConstraints,
  requestMedicationCamera,
} from '../cameraCapture';

describe('createMedicationCameraConstraints', () => {
  it('prefers the selected lens at high resolution, then falls back to default settings', () => {
    const attempts = createMedicationCameraConstraints('rear-camera');

    expect(attempts).toEqual([
      {
        audio: false,
        video: {
          deviceId: { exact: 'rear-camera' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      },
      { audio: false, video: { deviceId: { exact: 'rear-camera' } } },
      { audio: false, video: { facingMode: { ideal: 'environment' } } },
      { audio: false, video: true },
    ]);
  });
});

describe('requestMedicationCamera', () => {
  it('retries recoverable constraint failures and reports the fallback attempt', async () => {
    const stream = { id: 'camera-stream' };
    const request = vi.fn<(constraints: MediaStreamConstraints) => Promise<typeof stream>>()
      .mockRejectedValueOnce(Object.assign(new Error('Unsupported resolution'), { name: 'OverconstrainedError' }))
      .mockResolvedValueOnce(stream);
    const onFallback = vi.fn();

    await expect(requestMedicationCamera(request, 'rear-camera', onFallback)).resolves.toBe(stream);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0].video).toEqual({ deviceId: { exact: 'rear-camera' } });
    expect(onFallback).toHaveBeenCalledWith(expect.objectContaining({ name: 'OverconstrainedError' }), 2);
  });

  it('does not retry permission failures', async () => {
    const request = vi.fn<(constraints: MediaStreamConstraints) => Promise<never>>()
      .mockRejectedValue(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));

    await expect(requestMedicationCamera(request)).rejects.toThrow('Permission denied');
    expect(request).toHaveBeenCalledTimes(1);
  });
});
