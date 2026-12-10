import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MEDICATIONS } from '@/src/data/medications';
import {
  calculateBarcodeCanvasSize,
  createBarcodeDecoder,
  decodeBarcodeCanvases,
  formatBarcodeLabel,
  hasUsableVideoFrame,
  runWithBarcodeDetectionTimeout,
} from '@/src/services/barcodeDecoding';
import type { DecodedBarcode } from '@/src/services/barcodeDecoding';
import { requestMedicationCamera } from '@/src/services/cameraCapture';
import { matchMedicationFromOcr } from '@/src/services/captureMatching';
import {
  resolveBarcodeCaptureResult,
  shouldReportUnmatchedBarcode,
} from '@/src/services/scanMatchFeedback';
import type { ScanMatchMethod } from '@/src/services/scanMatchFeedback';

interface MedicationCaptureProps {
  onMedicationFound: (medicationId: string, method: ScanMatchMethod) => void;
  onSearchText?: (text: string) => void;
}

interface OcrWorker {
  recognize(image: File): Promise<{ data: { text: string } }>;
  terminate(): Promise<unknown>;
}

interface NativeBarcodeResult {
  rawValue: string;
  format: string;
}

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<NativeBarcodeResult[]>;
}

interface NativeBarcodeDetectorConstructor {
  new(options: { formats: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  focusMode?: string[];
  torch?: boolean;
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  focusMode?: string;
  torch?: boolean;
}

interface CapturedText {
  label: string;
  value: string;
}

const NATIVE_BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const LIVE_SCAN_INTERVAL_MS = 400;
const FULL_FRAME_FALLBACK_INTERVAL_MS = 3000;
const BARCODE_FRAME_MAX_WIDTH = 1280;
const MAX_STILL_IMAGE_DIMENSION = 1920;
const NATIVE_DETECT_TIMEOUT_MS = 1000;

function resizeCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

function createGrayscaleCanvas(source: HTMLCanvasElement, target: HTMLCanvasElement) {
  resizeCanvas(target, source.width, source.height);
  const context = target.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('The browser could not prepare a barcode image.');

  context.drawImage(source, 0, 0);
  const image = context.getImageData(0, 0, target.width, target.height);
  for (let index = 0; index < image.data.length; index += 4) {
    const luminance = Math.round(
      image.data[index]! * 0.299
      + image.data[index + 1]! * 0.587
      + image.data[index + 2]! * 0.114,
    );
    image.data[index] = luminance;
    image.data[index + 1] = luminance;
    image.data[index + 2] = luminance;
  }
  context.putImageData(image, 0, 0);
}

function createRotatedCanvas(source: HTMLCanvasElement, target: HTMLCanvasElement) {
  resizeCanvas(target, source.height, source.width);
  const context = target.getContext('2d');
  if (!context) throw new Error('The browser could not rotate a barcode image.');

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, target.width, target.height);
  context.translate(target.width, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(source, 0, 0);
  context.setTransform(1, 0, 0, 1, 0, 0);
}

function drawBarcodeVideoFrame(
  video: HTMLVideoElement,
  target: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
) {
  const size = calculateBarcodeCanvasSize(
    video.videoWidth,
    video.videoHeight,
    BARCODE_FRAME_MAX_WIDTH,
  );
  if (!size) throw new Error('The camera frame has no readable dimensions.');

  resizeCanvas(target, size.width, size.height);
  context.drawImage(video, 0, 0, size.width, size.height);
}

function* fullFrameVariants(
  frameCanvas: HTMLCanvasElement,
  grayscaleCanvas: HTMLCanvasElement,
  rotatedCanvas: HTMLCanvasElement,
  rotatedGrayscaleCanvas: HTMLCanvasElement,
): Generator<HTMLCanvasElement> {
  yield frameCanvas;
  createGrayscaleCanvas(frameCanvas, grayscaleCanvas);
  yield grayscaleCanvas;
  createRotatedCanvas(frameCanvas, rotatedCanvas);
  yield rotatedCanvas;
  createGrayscaleCanvas(rotatedCanvas, rotatedGrayscaleCanvas);
  yield rotatedGrayscaleCanvas;
}

async function decodeBarcodeFromImage(file: File): Promise<DecodedBarcode | null> {
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The browser could not load the uploaded barcode image.'));
      image.src = objectUrl;
    });

    const imageWidth = image.naturalWidth;
    const imageHeight = image.naturalHeight;
    if (imageWidth <= 0 || imageHeight <= 0) {
      throw new Error('The uploaded image has no readable dimensions.');
    }

    const size = calculateBarcodeCanvasSize(imageWidth, imageHeight, MAX_STILL_IMAGE_DIMENSION);
    if (!size) throw new Error('The uploaded image has no readable dimensions.');
    const frameCanvas = document.createElement('canvas');
    resizeCanvas(frameCanvas, size.width, size.height);
    const context = frameCanvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('The browser could not prepare the uploaded barcode image.');
    context.drawImage(image, 0, 0, size.width, size.height);

    return decodeBarcodeCanvases(
      fullFrameVariants(
        frameCanvas,
        document.createElement('canvas'),
        document.createElement('canvas'),
        document.createElement('canvas'),
      ),
      'full',
    );
  } finally {
    image.onload = null;
    image.onerror = null;
    URL.revokeObjectURL(objectUrl);
  }
}

export default function MedicationCapture({ onMedicationFound, onSearchText }: MedicationCaptureProps) {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [capturedText, setCapturedText] = useState<CapturedText | null>(null);
  const [ocrProgress, setOcrProgress] = useState<{ status: string; progress: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const unmatchedBarcodeCooldownRef = useRef(new Map<string, number>());
  const workerPromiseRef = useRef<Promise<OcrWorker> | null>(null);
  const mountedRef = useRef(false);
  const scannerSessionRef = useRef(0);
  const onMedicationFoundRef = useRef(onMedicationFound);
  const onSearchTextRef = useRef(onSearchText);
  const reportDecodedBarcodeRef = useRef((barcode: string, format: string) => {
    const result = resolveBarcodeCaptureResult(MEDICATIONS, barcode, format);
    if (!result.medication && !shouldReportUnmatchedBarcode(
      result.decodedBarcode,
      unmatchedBarcodeCooldownRef.current,
      Date.now(),
    )) {
      setCapturedText({ label: `Recently detected barcode (${format})`, value: result.decodedBarcode });
      setFeedback('This barcode was scanned recently. Wait a few seconds before scanning it again.');
      setScannerOpen(false);
      return;
    }

    setFeedback(result.feedback);
    try {
      if (result.medication) {
        setCapturedText(null);
        onMedicationFoundRef.current(result.medication.id, 'barcode');
      } else {
        setCapturedText({
          label: `Scanned barcode (${format}) — not in the Irish reference catalogue`,
          value: result.decodedBarcode,
        });
        onSearchTextRef.current?.(result.decodedBarcode);
      }
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'The application could not apply the scan result.';
      console.error('A decoded barcode could not be applied to the medication search.', cause);
      setCapturedText({ label: `Decoded barcode (${format})`, value: result.decodedBarcode });
      setFeedback(`Barcode detected: ${result.decodedBarcode} (${format}), but the scan result could not be applied: ${reason}`);
    }
    setScannerOpen(false);
  });

  useEffect(() => {
    onMedicationFoundRef.current = onMedicationFound;
  }, [onMedicationFound]);

  useEffect(() => {
    onSearchTextRef.current = onSearchText;
  }, [onSearchText]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const workerPromise = workerPromiseRef.current;
      workerPromiseRef.current = null;
      if (workerPromise) {
        void workerPromise
          .then((worker) => worker.terminate())
          .catch((cause: unknown) => {
            console.error('Could not terminate the medication OCR worker cleanly.', cause);
          });
      }
    };
  }, []);

  useEffect(() => {
    if (!scannerOpen) return undefined;
    const sessionId = scannerSessionRef.current + 1;
    scannerSessionRef.current = sessionId;
    const previewVideo = videoRef.current;
    let cancelled = false;
    let handled = false;
    let noDetectionTimeout: ReturnType<typeof setTimeout> | null = null;
    let scanTimeout: ReturnType<typeof setTimeout> | null = null;
    let stream: MediaStream | null = null;
    let nativeDetector: NativeBarcodeDetector | null = null;
    let liveDecoder: ReturnType<typeof createBarcodeDecoder> | null = null;
    let fallbackDecoder: ReturnType<typeof createBarcodeDecoder> | null = null;
    let decodeErrorReported = false;
    let hasReceivedVideoFrame = false;

    const handleDecodedBarcode = (decodedText: string, format: string) => {
      if (cancelled || handled) return;
      handled = true;
      if (noDetectionTimeout !== null) clearTimeout(noDetectionTimeout);
      if (scanTimeout !== null) clearTimeout(scanTimeout);
      reportDecodedBarcodeRef.current(decodedText, format);
    };

    const initializeNativeBarcodeDetector = async () => {
      try {
        const BarcodeDetectorApi = (window as Window & {
          BarcodeDetector?: NativeBarcodeDetectorConstructor;
        }).BarcodeDetector;
        if (!BarcodeDetectorApi?.getSupportedFormats) return null;
        const supportedFormats = await BarcodeDetectorApi.getSupportedFormats();
        const formats = NATIVE_BARCODE_FORMATS
          .filter((format) => supportedFormats.includes(format));
        if (cancelled || handled || formats.length === 0) return null;
        return new BarcodeDetectorApi({ formats });
      } catch (cause) {
        console.error('Could not initialize native barcode detection; the software scanner remains active.', cause);
        return null;
      }
    };

    const startScanner = async () => {
      setBusy(true);
      setFeedback('Requesting camera access…');
      try {
        if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera access is not available in this browser.');
        }

        stream = await requestMedicationCamera(
          (constraints) => navigator.mediaDevices.getUserMedia(constraints),
          selectedCameraId,
          (cause, nextAttempt) => {
            console.warn(`Camera constraints failed; retrying with fallback settings (attempt ${nextAttempt}).`, cause);
            if (!cancelled) setFeedback('Requested camera settings are unavailable. Retrying with compatible settings…');
          },
        );
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;

        const video = previewVideo;
        if (!video) throw new Error('The camera preview could not be initialized.');
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;

        const track = stream.getVideoTracks()[0];
        if (track) {
          const capabilities = typeof track.getCapabilities === 'function'
            ? track.getCapabilities() as ExtendedMediaTrackCapabilities
            : {};
          setTorchSupported(capabilities.torch === true);
          setTorchOn(false);
          if (capabilities.focusMode?.includes('continuous')) {
            try {
              await track.applyConstraints({
                advanced: [{ focusMode: 'continuous' } as ExtendedMediaTrackConstraintSet],
              });
            } catch (cause) {
              console.warn('Continuous camera focus could not be enabled; scanning will continue.', cause);
            }
          }
        }
        if (cancelled) return;

        const frameCanvas = document.createElement('canvas');
        const grayscaleCanvas = document.createElement('canvas');
        const rotatedCanvas = document.createElement('canvas');
        const rotatedGrayscaleCanvas = document.createElement('canvas');
        const centralCanvas = document.createElement('canvas');
        const frameContext = frameCanvas.getContext('2d', { willReadFrequently: true });
        const centralContext = centralCanvas.getContext('2d', { willReadFrequently: true });
        if (!frameContext || !centralContext) throw new Error('The browser could not prepare a barcode image.');
        const fastDecoder = createBarcodeDecoder('live');
        const fullDecoder = createBarcodeDecoder('full');
        liveDecoder = fastDecoder;
        fallbackDecoder = fullDecoder;
        let lastFullFallbackAt = Date.now();

        void Promise.resolve()
          .then(() => navigator.mediaDevices.enumerateDevices())
          .then((devices) => {
            if (!cancelled) setCameraDevices(devices.filter((device) => device.kind === 'videoinput'));
          })
          .catch((cause: unknown) => {
            console.error('Could not enumerate camera lenses; the default rear camera remains active.', cause);
          });
        void initializeNativeBarcodeDetector().then((detector) => {
          if (!cancelled && !handled) nativeDetector = detector;
        });

        const scanFrame = async () => {
          if (cancelled || handled) return;
          if (hasUsableVideoFrame(video, HTMLMediaElement.HAVE_CURRENT_DATA)) {
            hasReceivedVideoFrame = true;
            try {
              if (nativeDetector) {
                try {
                  const detector = nativeDetector;
                  const results = await runWithBarcodeDetectionTimeout(
                    () => detector.detect(video),
                    NATIVE_DETECT_TIMEOUT_MS,
                  );
                  if (cancelled || handled) return;
                  const result = results.find(
                    (barcode) => NATIVE_BARCODE_FORMATS.includes(barcode.format) && barcode.rawValue,
                  );
                  if (result) {
                    handleDecodedBarcode(result.rawValue, formatBarcodeLabel(result.format));
                    return;
                  }
                } catch (cause) {
                  if (cancelled || handled) return;
                  console.error('Native barcode detection failed; switching to software decoding.', cause);
                  nativeDetector = null;
                }
              }

              if (cancelled || handled) return;
              drawBarcodeVideoFrame(video, centralCanvas, centralContext);
              const fastResult = fastDecoder.decode([centralCanvas]);
              if (fastResult) {
                handleDecodedBarcode(fastResult.text, formatBarcodeLabel(fastResult.format));
                return;
              }

              const now = Date.now();
              if (now - lastFullFallbackAt >= FULL_FRAME_FALLBACK_INTERVAL_MS) {
                lastFullFallbackAt = now;
                const frameSize = calculateBarcodeCanvasSize(
                  video.videoWidth,
                  video.videoHeight,
                  BARCODE_FRAME_MAX_WIDTH,
                );
                if (!frameSize) throw new Error('The camera frame has no readable dimensions.');
                resizeCanvas(frameCanvas, frameSize.width, frameSize.height);
                frameContext.drawImage(video, 0, 0, frameCanvas.width, frameCanvas.height);
                const fallbackResult = fullDecoder.decode(
                  fullFrameVariants(frameCanvas, grayscaleCanvas, rotatedCanvas, rotatedGrayscaleCanvas),
                );
                if (fallbackResult) {
                  handleDecodedBarcode(fallbackResult.text, formatBarcodeLabel(fallbackResult.format));
                  return;
                }
              }
            } catch (cause) {
              if (!cancelled && !handled && !decodeErrorReported) {
                decodeErrorReported = true;
                console.error('Software barcode decoding failed for a camera frame.', cause);
                setFeedback('Barcode decoding had a camera-frame error. Keep the package steady or try image OCR.');
              }
            }
          }
          if (cancelled || handled) return;
          scanTimeout = setTimeout(() => {
            void scanFrame();
          }, LIVE_SCAN_INTERVAL_MS);
        };

        setFeedback('Scanning barcode... place it inside the frame and hold steady 15-20 cm away.');
        noDetectionTimeout = setTimeout(() => {
          if (!cancelled && !handled) {
            setFeedback(hasReceivedVideoFrame
              ? 'No barcode detected yet. Keep the full code and its white margins inside the frame.'
              : 'The camera is not sending video frames yet. Keep it open or choose another lens.');
          }
        }, 10000);
        void scanFrame();
      } catch (cause) {
        if (!cancelled) {
          const reason = cause instanceof Error ? cause.message : 'Camera permission was denied or unavailable.';
          setFeedback(`Barcode scanning unavailable: ${reason} You can still search manually or use OCR.`);
          setScannerOpen(false);
        }
      } finally {
        if (cancelled && noDetectionTimeout !== null) clearTimeout(noDetectionTimeout);
        if (
          mountedRef.current
          && scannerSessionRef.current === sessionId
          && !cancelled
        ) {
          setBusy(false);
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      if (scannerSessionRef.current === sessionId) scannerSessionRef.current += 1;
      if (noDetectionTimeout !== null) clearTimeout(noDetectionTimeout);
      if (scanTimeout !== null) clearTimeout(scanTimeout);
      if (mountedRef.current) setBusy(false);
      const activeStream = streamRef.current ?? stream;
      streamRef.current = null;
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
      liveDecoder?.reset();
      fallbackDecoder?.reset();
      if (previewVideo) previewVideo.srcObject = null;
    };
  }, [scannerOpen, selectedCameraId]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;

    const nextTorchState = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorchState } as ExtendedMediaTrackConstraintSet],
      });
      setTorchOn(nextTorchState);
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'The camera rejected the flashlight setting.';
      setFeedback(`Could not ${nextTorchState ? 'turn on' : 'turn off'} the flashlight: ${reason}`);
    }
  };

  const getOcrWorker = (): Promise<OcrWorker> => {
    if (!workerPromiseRef.current) {
      const workerPromise: Promise<OcrWorker> = import('tesseract.js').then(({ createWorker }) =>
        createWorker('eng', undefined, {
          logger: ({ status, progress }) => {
            if (mountedRef.current) setOcrProgress({ status, progress });
          },
        }),
      );
      workerPromiseRef.current = workerPromise;
      void workerPromise.catch(() => {
        if (workerPromiseRef.current === workerPromise) workerPromiseRef.current = null;
      });
    }
    return workerPromiseRef.current;
  };

  const readImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback('Choose an image of the package label, or use manual search.');
      return;
    }
    if (typeof window === 'undefined') {
      setFeedback('Image OCR is only available in a browser. Use manual search instead.');
      return;
    }

    setBusy(true);
    setOcrProgress(null);
    setCapturedText(null);
    setFeedback('Checking the package image for a barcode…');
    try {
      try {
        const decoded = await decodeBarcodeFromImage(file);
        if (!mountedRef.current) return;
        if (decoded) {
          reportDecodedBarcodeRef.current(decoded.text, formatBarcodeLabel(decoded.format));
          return;
        }
      } catch (cause) {
        console.error('Still-image barcode decoding failed; continuing with package-text OCR.', cause);
      }

      setFeedback('No barcode detected in the image. Reading the package text…');
      const worker = await getOcrWorker();
      if (!mountedRef.current) return;
      const result = await worker.recognize(file);
      if (!mountedRef.current) return;
      const medication = matchMedicationFromOcr(MEDICATIONS, result.data.text);
      if (medication) {
        onMedicationFoundRef.current(medication.id, 'ocr');
        setFeedback(`Package text matched ${medication.brandName}.`);
      } else {
        const snippet = result.data.text.replace(/\s+/g, ' ').trim().slice(0, 240);
        if (snippet) {
          setCapturedText({ label: 'Extracted package text', value: snippet });
          setFeedback('No catalogue match found. Review the extracted text below or send it to medication search.');
        } else {
          setFeedback('No text was recognized. Try a clearer label or manual search.');
        }
      }
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'The OCR engine or language data is unavailable.';
      if (mountedRef.current) {
        setFeedback(`Could not read the package image: ${reason} You can still search manually.`);
      }
    } finally {
      if (mountedRef.current) {
        setBusy(false);
        setOcrProgress(null);
      }
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Search by barcode or package text</Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={busy && !scannerOpen}
          onPress={() => {
            setFeedback(null);
            setCapturedText(null);
            setScannerOpen((open) => !open);
          }}
          style={({ pressed }) => [styles.button, styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]}
        >
          <Text style={styles.primaryText}>{scannerOpen ? 'Stop camera' : 'Scan barcode'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy || scannerOpen}
          onPress={() => {
            setFeedback(null);
            setCapturedText(null);
            document.getElementById('medication-package-image')?.click();
          }}
          style={({ pressed }) => [styles.button, styles.secondaryButton, pressed && styles.pressed, busy && styles.disabled]}
        >
          <Text style={styles.secondaryText}>Read package image</Text>
        </Pressable>
      </View>
      <input
        id="medication-package-image"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={readImage}
        style={{ display: 'none' }}
      />
      <View style={[styles.scannerFrame, !scannerOpen && styles.hidden]}>
        <video
          ref={videoRef}
          aria-label="Live medication barcode camera preview"
          autoPlay
          playsInline
          muted
          style={{ aspectRatio: 16 / 9, backgroundColor: '#111827', height: 'auto', maxHeight: 320, objectFit: 'contain', width: '100%' }}
        />
        <View pointerEvents="none" style={styles.scanTargetFrame} />
      </View>
      {scannerOpen && cameraDevices.length > 1 ? (
        <View style={styles.cameraSelector}>
          <Text style={styles.status}>Camera lens</Text>
          <select
            aria-label="Select camera lens"
            disabled={busy}
            value={selectedCameraId}
            onChange={(event) => setSelectedCameraId(event.currentTarget.value)}
            style={{ borderColor: '#B8C9DF', borderRadius: 7, color: '#344054', maxWidth: '100%', padding: 7 }}
          >
            <option value="">Rear camera (automatic)</option>
            {cameraDevices.map((device, index) => (
              <option key={device.deviceId} value={device.deviceId}>
                {device.label || `Camera lens ${index + 1}`}
              </option>
            ))}
          </select>
        </View>
      ) : null}
      {scannerOpen && torchSupported ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={torchOn ? 'Turn camera flashlight off' : 'Turn camera flashlight on'}
          disabled={busy}
          onPress={() => void toggleTorch()}
          style={({ pressed }) => [styles.torchButton, pressed && styles.pressed, busy && styles.disabled]}
        >
          <Text style={styles.torchText}>{torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}</Text>
        </Pressable>
      ) : null}
      {busy ? (
        <Text style={styles.status}>
          {scannerOpen
            ? 'Starting camera…'
            : ocrProgress
              ? `OCR ${ocrProgress.status}: ${Math.round(ocrProgress.progress * 100)}%`
              : 'Preparing OCR worker…'}
        </Text>
      ) : null}
      {scannerOpen && !busy ? (
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          Scanning barcode... place it inside the frame and hold steady 15-20 cm away.
        </Text>
      ) : null}
      {feedback?.startsWith('Barcode detected:') ? (
        <View accessibilityRole="alert" style={styles.barcodeFeedback}>
          <Text accessibilityLiveRegion="assertive" style={styles.barcodeFeedbackText}>{feedback}</Text>
        </View>
      ) : feedback ? (
        <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>
      ) : null}
      {capturedText ? (
        <View style={styles.capturedTextContainer}>
          <Text style={styles.capturedTextLabel}>{capturedText.label}</Text>
          <Text selectable style={styles.capturedTextValue}>{capturedText.value}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onSearchTextRef.current?.(capturedText.value)}
            style={({ pressed }) => [styles.searchCapturedButton, pressed && styles.pressed]}
          >
            <Text style={styles.searchCapturedText}>Search catalogue with this value</Text>
          </Pressable>
        </View>
      ) : null}
      <Text style={styles.hint}>Camera requires browser permission and HTTPS or localhost. OCR may download English recognition data.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 13, borderRadius: 12, backgroundColor: '#EAF2FF', marginBottom: 16 },
  label: { color: '#274A78', fontSize: 12, fontWeight: '800', marginBottom: 9 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { paddingVertical: 9, paddingHorizontal: 11, borderRadius: 9 },
  primaryButton: { backgroundColor: '#315C96' },
  primaryText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  secondaryButton: { borderWidth: 1, borderColor: '#B8C9DF', backgroundColor: '#FFFFFF' },
  secondaryText: { color: '#315C96', fontSize: 11, fontWeight: '700' },
  scannerFrame: { overflow: 'hidden', borderRadius: 9, marginTop: 10, backgroundColor: '#111827', position: 'relative' },
  scanTargetFrame: {
    borderColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 2,
    bottom: '16%',
    left: '4%',
    position: 'absolute',
    right: '4%',
    top: '16%',
  },
  cameraSelector: { gap: 5, marginTop: 8 },
  torchButton: { alignSelf: 'flex-start', borderRadius: 8, backgroundColor: '#FFFFFF', marginTop: 8, paddingVertical: 8, paddingHorizontal: 10 },
  torchText: { color: '#315C96', fontSize: 11, fontWeight: '700' },
  hidden: { display: 'none' },
  status: { color: '#536981', fontSize: 11, marginTop: 9 },
  feedback: { color: '#344054', fontSize: 11, lineHeight: 16, marginTop: 9 },
  barcodeFeedback: { backgroundColor: '#FFF4D6', borderColor: '#E4A11B', borderWidth: 1, borderRadius: 9, marginTop: 9, padding: 10 },
  barcodeFeedbackText: { color: '#6B4E00', fontSize: 12, fontWeight: '700', lineHeight: 18 },
  capturedTextContainer: { padding: 9, marginTop: 9, borderRadius: 8, backgroundColor: '#FFFFFF' },
  capturedTextLabel: { color: '#536981', fontSize: 10, fontWeight: '700', marginBottom: 4 },
  capturedTextValue: { color: '#344054', fontSize: 12, lineHeight: 17 },
  searchCapturedButton: { alignSelf: 'flex-start', paddingVertical: 6, marginTop: 4 },
  searchCapturedText: { color: '#315C96', fontSize: 11, fontWeight: '700' },
  hint: { color: '#667085', fontSize: 10, lineHeight: 14, marginTop: 9 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
