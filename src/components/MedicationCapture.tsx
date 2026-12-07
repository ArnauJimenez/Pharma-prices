import { StyleSheet, Text, View } from 'react-native';

interface MedicationCaptureProps {
  onMedicationFound: (medicationId: string) => void;
  onSearchText?: (text: string) => void;
}

export default function MedicationCapture({ onMedicationFound: _onMedicationFound }: MedicationCaptureProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.message}>Barcode camera and image OCR are available in a web browser. Use manual search on this device.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 13, borderRadius: 12, backgroundColor: '#EAF2FF', marginBottom: 16 },
  message: { color: '#536981', fontSize: 11, lineHeight: 16 },
});
