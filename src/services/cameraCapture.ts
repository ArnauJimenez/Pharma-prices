export type CameraStreamRequest<T> = (constraints: MediaStreamConstraints) => Promise<T>;

export type CameraFallbackHandler = (cause: unknown, nextAttempt: number) => void;

function isRecoverableCameraConstraintError(cause: unknown): boolean {
  if (!(cause instanceof Error)) return false;
  return ['OverconstrainedError', 'ConstraintNotSatisfiedError', 'NotFoundError', 'TypeError']
    .includes(cause.name);
}

export function createMedicationCameraConstraints(selectedCameraId = ''): MediaStreamConstraints[] {
  const preferredCamera: MediaTrackConstraints = selectedCameraId
    ? { deviceId: { exact: selectedCameraId } }
    : { facingMode: { ideal: 'environment' } };
  const attempts: MediaStreamConstraints[] = [
    {
      audio: false,
      video: {
        ...preferredCamera,
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    },
    { audio: false, video: preferredCamera },
  ];

  if (selectedCameraId) {
    attempts.push({ audio: false, video: { facingMode: { ideal: 'environment' } } });
  }
  attempts.push({ audio: false, video: true });

  return attempts;
}

export async function requestMedicationCamera<T>(
  request: CameraStreamRequest<T>,
  selectedCameraId = '',
  onFallback?: CameraFallbackHandler,
): Promise<T> {
  const attempts = createMedicationCameraConstraints(selectedCameraId);

  for (let index = 0; index < attempts.length; index += 1) {
    try {
      return await request(attempts[index]!);
    } catch (cause) {
      const hasAnotherAttempt = index < attempts.length - 1;
      if (!hasAnotherAttempt || !isRecoverableCameraConstraintError(cause)) throw cause;
      onFallback?.(cause, index + 2);
    }
  }

  throw new Error('No camera constraints were available.');
}
