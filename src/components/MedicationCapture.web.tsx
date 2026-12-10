import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MEDICATIONS } from '@/src/data/medications';
import { matchBarcodeScan, matchMedicationFromOcr } from '@/src/services/captureMatching';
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

interface CapturedText {
  label: string;
  value: string;
}

const SCANNER_ELEMENT_ID = 'medication-barcode-reader';

export default function MedicationCapture({ onMedicationFound, onSearchText }: MedicationCaptureProps) {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [capturedText, setCapturedText] = useState<CapturedText | null>(null);
  const [ocrProgress, setOcrProgress] = useState<{ status: string; progress: number } | null>(null);
  const scannerRef = useRef<import('html5-qrcode').Html5Qrcode | null>(null);
  const workerPromiseRef = useRef<Promise<OcrWorker> | null>(null);
  const mountedRef = useRef(false);
  const onMedicationFoundRef = useRef(onMedicationFound);
  const onSearchTextRef = useRef(onSearchText);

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
    let cancelled = false;
    let handled = false;
    let cameraTimeout: ReturnType<typeof setTimeout> | null = null;
    let noDetectionTimeout: ReturnType<typeof setTimeout> | null = null;
    let nativeDetectionTimeout: ReturnType<typeof setTimeout> | null = null;

    const handleDecodedBarcode = (decodedText: string) => {
      if (handled) return;
      handled = true;
      if (noDetectionTimeout !== null) clearTimeout(noDetectionTimeout);
      if (nativeDetectionTimeout !== null) clearTimeout(nativeDetectionTimeout);
      const scan = matchBarcodeScan(MEDICATIONS, decodedText);
      const medication = scan.medication;
      if (medication) {
        setCapturedText(null);
        onMedicationFoundRef.current(medication.id, 'barcode');
        setFeedback(`Barcode matched ${medication.brandName}.`);
      } else {
        setCapturedText({ label: 'Scanned barcode — not in the local catalogue', value: scan.decodedBarcode });
        onSearchTextRef.current?.(scan.decodedBarcode);
        setFeedback('The code is shown below and in medication search. Clear the search to browse listed medicines.');
      }
      setScannerOpen(false);
    };

    const startNativeBarcodeFallback = async () => {
      const BarcodeDetectorApi = (window as Window & {
        BarcodeDetector?: NativeBarcodeDetectorConstructor;
      }).BarcodeDetector;
      if (!BarcodeDetectorApi?.getSupportedFormats) return;

      try {
        const supportedFormats = await BarcodeDetectorApi.getSupportedFormats();
        const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf']
          .filter((format) => supportedFormats.includes(format));
        if (cancelled || handled || formats.length === 0) return;

        const detector = new BarcodeDetectorApi({ formats });
        const video = document.getElementById(SCANNER_ELEMENT_ID)?.querySelector('video');
        if (!(video instanceof HTMLVideoElement)) return;

        const scanFrame = async () => {
          if (cancelled || handled || video.readyState < 2) return;
          try {
            const results = await detector.detect(video);
            const result = results.find((barcode) => formats.includes(barcode.format) && barcode.rawValue);
            if (result) {
              handleDecodedBarcode(result.rawValue);
              return;
            }
          } catch (cause) {
            console.error('Native barcode detection failed; the software scanner remains active.', cause);
            return;
          }
          nativeDetectionTimeout = setTimeout(() => {
            void scanFrame();
          }, 200);
        };

        void scanFrame();
      } catch (cause) {
        console.error('Could not initialize native barcode detection; the software scanner remains active.', cause);
      }
    };

    const startScanner = async () => {
      setBusy(true);
      setFeedback('Requesting camera access…');
      try {
        if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera access is not available in this browser.');
        }

        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
        if (cancelled) return;

        const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID, {
          verbose: false,
          useBarCodeDetectorIfSupported: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.ITF,
          ],
        });
        scannerRef.current = scanner;
        const startPromise = scanner.start(
          { facingMode: 'environment' },
          {
            fps: 15,
            qrbox: (viewfinderWidth, viewfinderHeight) => ({
              width: Math.max(1, Math.min(420, Math.floor(viewfinderWidth * 0.95))),
              height: Math.max(1, Math.min(180, Math.floor(viewfinderHeight * 0.8))),
            }),
            videoConstraints: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          handleDecodedBarcode,
          () => {},
        );
        void startPromise
          .then(async () => {
            if (cancelled && scanner.isScanning) await scanner.stop();
          })
          .catch((cause: unknown) => {
            console.error('Could not stop the camera after a pending permission request.', cause);
          });
        await Promise.race([
          startPromise,
          new Promise<never>((_resolve, reject) => {
            cameraTimeout = setTimeout(
              () => reject(new Error('Camera startup timed out after 20 seconds. Try image OCR or manual search.')),
              20000,
            );
          }),
        ]);
        if (!cancelled) {
          setFeedback('Camera is active. Keep the full barcode in view and hold still while it focuses.');
          void startNativeBarcodeFallback();
          noDetectionTimeout = setTimeout(() => {
            if (!cancelled && !handled) {
              setFeedback('No barcode detected yet. Adjust the distance until the bars are sharp and fully visible.');
            }
          }, 10000);
        }
      } catch (cause) {
        if (!cancelled) {
          const reason = cause instanceof Error ? cause.message : 'Camera permission was denied or unavailable.';
          setFeedback(`Barcode scanning unavailable: ${reason} You can still search manually or use OCR.`);
          setScannerOpen(false);
        }
      } finally {
        if (cameraTimeout !== null) clearTimeout(cameraTimeout);
        if (cancelled && noDetectionTimeout !== null) clearTimeout(noDetectionTimeout);
        if (!cancelled) setBusy(false);
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      if (cameraTimeout !== null) clearTimeout(cameraTimeout);
      if (noDetectionTimeout !== null) clearTimeout(noDetectionTimeout);
      if (nativeDetectionTimeout !== null) clearTimeout(nativeDetectionTimeout);
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) {
        const stop = scanner.isScanning ? scanner.stop() : Promise.resolve();
        void stop
          .then(() => scanner.clear())
          .catch((cause: unknown) => {
            console.error('Could not stop the medication barcode camera cleanly.', cause);
          });
      }
    };
  }, [scannerOpen]);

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
    setFeedback('Reading the package text…');
    try {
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
          disabled={busy}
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
        <div id={SCANNER_ELEMENT_ID} style={{ minHeight: 200, width: '100%' }} />
      </View>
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
        <Text style={styles.status}>Camera is scanning. Keep the full barcode visible and hold still.</Text>
      ) : null}
      {feedback ? <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text> : null}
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
  scannerFrame: { overflow: 'hidden', borderRadius: 9, marginTop: 10, backgroundColor: '#FFFFFF' },
  hidden: { display: 'none' },
  status: { color: '#536981', fontSize: 11, marginTop: 9 },
  feedback: { color: '#344054', fontSize: 11, lineHeight: 16, marginTop: 9 },
  capturedTextContainer: { padding: 9, marginTop: 9, borderRadius: 8, backgroundColor: '#FFFFFF' },
  capturedTextLabel: { color: '#536981', fontSize: 10, fontWeight: '700', marginBottom: 4 },
  capturedTextValue: { color: '#344054', fontSize: 12, lineHeight: 17 },
  searchCapturedButton: { alignSelf: 'flex-start', paddingVertical: 6, marginTop: 4 },
  searchCapturedText: { color: '#315C96', fontSize: 11, fontWeight: '700' },
  hint: { color: '#667085', fontSize: 10, lineHeight: 14, marginTop: 9 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
