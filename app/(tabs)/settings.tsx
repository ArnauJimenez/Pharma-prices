import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { PRICE_DATA_DISCLAIMER, MEDICATIONS } from '@/src/data/medications';
import { listMedicationComparisons } from '@/src/db/repositories/medicationComparisonRepo';

export default function SettingsScreen() {
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const exportComparisons = async () => {
    setExporting(true);
    setMessage(null);
    try {
      const comparisons = await listMedicationComparisons();
      const backup = JSON.stringify(
        {
          format: 'ie-pharma-prices-comparisons',
          version: 1,
          exportedAt: new Date().toISOString(),
          comparisons,
        },
        null,
        2,
      );
      await Share.share({ title: 'Medication price comparisons', message: backup });
      setMessage(`${comparisons.length} ${comparisons.length === 1 ? 'comparison' : 'comparisons'} included.`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not export local comparisons.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>ABOUT THIS GUIDE</Text>
      <Text style={styles.title}>Information</Text>
      <Text style={styles.subtitle}>Irish medication price examples and local comparison tools.</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Reference dataset</Text>
        <Text style={styles.cardText}>
          {MEDICATIONS.length} illustrative examples · benchmark values in EUR · data date {MEDICATIONS[0]?.lastUpdated}.
          Prices are curated estimates, not official reimbursement or live pharmacy prices.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Important disclaimer</Text>
        <Text style={styles.cardText}>{PRICE_DATA_DISCLAIMER}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Local history</Text>
        <Text style={styles.cardText}>Saved comparisons are stored on this device using SQLite. You can export a JSON copy to another app.</Text>
        <Pressable
          accessibilityRole="button"
          disabled={exporting}
          onPress={exportComparisons}
          style={({ pressed }) => [styles.button, pressed && styles.pressed, exporting && styles.disabled]}
        >
          <Text style={styles.buttonText}>{exporting ? 'Preparing export…' : 'Export comparisons as JSON'}</Text>
        </Pressable>
        {exporting ? <ActivityIndicator style={styles.loader} color="#315C96" /> : null}
        {message ? <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text> : null}
      </View>

      <Text style={styles.version}>IE PHARMA PRICES · EXPO SDK 58</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 22, paddingTop: 34, backgroundColor: '#F5F7FA' },
  eyebrow: { color: '#667085', fontSize: 10, fontWeight: '800', letterSpacing: 1.3, marginBottom: 8 },
  title: { color: '#182230', fontSize: 29, fontWeight: '800', letterSpacing: -0.7 },
  subtitle: { color: '#667085', fontSize: 13, lineHeight: 19, marginTop: 8, marginBottom: 22 },
  card: { padding: 17, marginBottom: 12, borderRadius: 15, borderWidth: 1, borderColor: '#E4E8EF', backgroundColor: '#FFFFFF' },
  cardTitle: { color: '#182230', fontSize: 15, fontWeight: '800', marginBottom: 7 },
  cardText: { color: '#667085', fontSize: 12, lineHeight: 18 },
  button: { alignSelf: 'flex-start', paddingVertical: 11, paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#315C96', marginTop: 14 },
  buttonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  loader: { alignSelf: 'flex-start', marginTop: 12 },
  message: { color: '#536981', fontSize: 12, lineHeight: 18, marginTop: 12 },
  version: { marginTop: 18, color: '#8A93A2', textAlign: 'center', fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
