import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MEDICATIONS } from '@/src/data/medications';
import { findMedicationByBarcode, matchMedicationFromOcr } from '@/src/services/captureMatching';

interface MedicationCaptureProps {
  onMedicationFound: (medicationId: string) => void;
}

interface OcrWorker {
  recognize(image: File): Promise<{ data: { text: string } }>;
  terminate(): Promise<unknown>;
}

const SCANNER_ELEMENT_ID = 'medication-barcode-reader';

export default function MedicationCapture({ onMedicationFound }: MedicationCaptureProps) {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const scannerRef = useRef<import('html5-qrcode').Html5Qrcode | null>(null);
  const workerRef = useRef<OcrWorker | null>(null);
  const onMedicationFoundRef = useRef(onMedicationFound);

  useEffect(() => {
    onMedicationFoundRef.current = onMedicationFound;
  }, [onMedicationFound]);

  useEffect(() => {
    if (!scannerOpen) return undefined;
    let cancelled = false;
    let handled = false;
    let cameraTimeout: ReturnType<typeof setTimeout> | null = null;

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
          { fps: 10, qrbox: { width: 260, height: 140 } },
          (decodedText) => {
            if (handled) return;
            handled = true;
            const medication = findMedicationByBarcode(MEDICATIONS, decodedText);
            if (medication) {
              onMedicationFoundRef.current(medication.id);
              setFeedback(`Barcode matched ${medication.brandName}.`);
            } else {
              setFeedback('Barcode decoded, but it is not in this local catalogue. Try manual search.');
            }
            setScannerOpen(false);
          },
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
              () => reject(new Error('Camera permission timed out. Try image OCR or manual search.')),
              12000,
            );
          }),
        ]);
        if (!cancelled) setFeedback('Point the camera at the medication barcode.');
      } catch (cause) {
        if (!cancelled) {
          const reason = cause instanceof Error ? cause.message : 'Camera permission was denied or unavailable.';
          setFeedback(`Barcode scanning unavailable: ${reason} You can still search manually or use OCR.`);
          setScannerOpen(false);
        }
      } finally {
        if (cameraTimeout !== null) clearTimeout(cameraTimeout);
        if (!cancelled) setBusy(false);
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      if (cameraTimeout !== null) clearTimeout(cameraTimeout);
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

  useEffect(() => () => {
    const worker = workerRef.current;
    workerRef.current = null;
    if (worker) {
      void worker.terminate().catch((cause: unknown) => {
        console.error('Could not terminate the medication OCR worker cleanly.', cause);
      });
    }
  }, []);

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
    setFeedback('Reading the package text…');
    let worker: OcrWorker | null = null;
    try {
      const { createWorker } = await import('tesseract.js');
      worker = await createWorker('eng');
      workerRef.current = worker;
      const result = await worker.recognize(file);
      const medication = matchMedicationFromOcr(MEDICATIONS, result.data.text);
      if (medication) {
        onMedicationFoundRef.current(medication.id);
        setFeedback(`Package text matched ${medication.brandName}.`);
      } else {
        setFeedback('No catalogue match found in that image. Try a clearer label or manual search.');
      }
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'The OCR engine or language data is unavailable.';
      setFeedback(`Could not read the package image: ${reason} You can still search manually.`);
    } finally {
      if (worker && workerRef.current === worker) {
        workerRef.current = null;
        try {
          await worker.terminate();
        } catch (cause) {
          console.error('Could not terminate the medication OCR worker cleanly.', cause);
          setFeedback('The OCR worker could not be shut down cleanly. Please reload before trying again.');
        }
      }
      setBusy(false);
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
      {busy ? <Text style={styles.status}>Starting camera or reading image…</Text> : null}
      {feedback ? <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text> : null}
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
  hint: { color: '#667085', fontSize: 10, lineHeight: 14, marginTop: 9 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
