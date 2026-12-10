import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { deleteMedicationComparison, listMedicationComparisons } from '@/src/db/repositories/medicationComparisonRepo';
import { filterComparisonHistory } from '@/src/services/historyFilter';
import type { MedicationComparison } from '@/src/types/medicationComparison';
import { summarizeComparisonSavings } from '@/src/utils/savingsSummary';

function formatEuro(amount: number): string {
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(amount);
}

function formatTimestamp(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function HistoryScreen() {
  const [comparisons, setComparisons] = useState<MedicationComparison[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const filteredComparisons = useMemo(
    () => filterComparisonHistory(comparisons, query),
    [comparisons, query],
  );
  const savingsSummary = useMemo(
    () => summarizeComparisonSavings(comparisons),
    [comparisons],
  );

  const loadComparisons = useCallback(async () => {
    try {
      setComparisons(await listMedicationComparisons());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load comparison history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadComparisons();
    }, [loadComparisons]),
  );

  const removeComparison = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      await deleteMedicationComparison(id);
      setComparisons((items) => items.filter((item) => item.id !== id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the comparison.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>ON THIS DEVICE</Text>
      <Text style={styles.title}>Saved comparisons</Text>
      <Text style={styles.subtitle}>Your price checks stay in local SQLite storage.</Text>
      {comparisons.length > 0 ? (
        <View
          accessibilityLabel="Cumulative savings against reference prices across all saved comparisons"
          style={[
            styles.savingsSummary,
            savingsSummary.comparisonsWithSavings > 0 ? styles.savingsSummaryPositive : styles.savingsSummaryNeutral,
          ]}
        >
          <Text style={styles.savingsSummaryLabel}>Cumulative savings vs. reference</Text>
          {savingsSummary.comparisonsWithSavings > 0 ? (
            <>
              <Text style={styles.savingsSummaryValue}>{formatEuro(savingsSummary.totalSavedEur)}</Text>
              <Text style={styles.savingsSummaryDetail}>
                Saved across {savingsSummary.comparisonsWithSavings} comparison
                {savingsSummary.comparisonsWithSavings === 1 ? '' : 's'} below reference
              </Text>
            </>
          ) : (
            <Text style={styles.savingsSummaryDetail}>
              {savingsSummary.comparableEntries > 0
                ? `No savings below reference yet across ${savingsSummary.comparableEntries} comparable comparison${savingsSummary.comparableEntries === 1 ? '' : 's'}.`
                : 'No comparable reference prices available yet.'}
            </Text>
          )}
          <Text style={styles.savingsSummaryCaption}>
            Based on all saved comparisons; above-reference prices do not reduce savings.
          </Text>
        </View>
      ) : null}
      {comparisons.length > 0 ? (
        <View style={styles.searchRow}>
          <TextInput
            accessibilityLabel="Search history by medication or pharmacy"
            onChangeText={setQuery}
            placeholder="Medication, pharmacy, or notes"
            placeholderTextColor="#8A93A2"
            returnKeyType="search"
            style={styles.searchInput}
            value={query}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear history search"
              onPress={() => setQuery('')}
              style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}
            >
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {loading ? (
        <ActivityIndicator style={styles.loader} color="#315C96" />
      ) : error && comparisons.length === 0 ? (
        <Text style={styles.error}>{error}</Text>
      ) : comparisons.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No comparisons saved</Text>
          <Text style={styles.emptyText}>Compare a medication price and save it to see it here.</Text>
        </View>
      ) : filteredComparisons.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No matching comparisons</Text>
          <Text style={styles.emptyText}>Try another medication or pharmacy, or clear your search.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setQuery('')}
            style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
          >
            <Text style={styles.resetText}>Clear search</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {filteredComparisons.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardHeading}>
                <View style={styles.cardCopy}>
                  <Text style={styles.medicationName}>{item.medicationName}</Text>
                  <Text style={styles.detail}>{item.activeIngredient} · {item.strength} · {item.packSize}</Text>
                </View>
                <Text style={styles.verdict}>{item.verdict.replace('_', ' ')}</Text>
              </View>
              {item.pharmacy?.trim() ? <Text style={styles.detail}>Pharmacy: {item.pharmacy.trim()}</Text> : null}
              {item.notes?.trim() ? <Text style={styles.detail}>Notes: {item.notes.trim()}</Text> : null}
              <Text style={styles.priceLine}>
                Paid {formatEuro(item.paidPriceEur)} · reference {formatEuro(item.referencePriceEur)}
              </Text>
              <Text style={styles.detail}>
                {formatEuro(Math.abs(item.deltaEur))} {item.deltaEur < 0 ? 'below' : 'above'} reference · {formatEuro(item.monthlyOutOfPocketEur)}/month ({item.scheme.replace('_', ' ')})
              </Text>
              <Text style={styles.date}>Saved {formatTimestamp(item.createdAt)}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={deletingId === item.id}
                onPress={() => void removeComparison(item.id)}
                style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed, deletingId === item.id && styles.disabled]}
              >
                <Text style={styles.deleteText}>{deletingId === item.id ? 'Removing…' : 'Remove'}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {error && comparisons.length > 0 ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 22, paddingTop: 34, paddingBottom: 36, backgroundColor: '#F5F7FA' },
  eyebrow: { color: '#667085', fontSize: 10, fontWeight: '800', letterSpacing: 1.3, marginBottom: 8 },
  title: { color: '#182230', fontSize: 29, fontWeight: '800', letterSpacing: -0.7 },
  subtitle: { color: '#667085', fontSize: 13, lineHeight: 19, marginTop: 8, marginBottom: 20 },
  savingsSummary: { padding: 14, marginBottom: 16, borderRadius: 13, borderWidth: 1 },
  savingsSummaryPositive: { borderColor: '#9CC7AB', backgroundColor: '#EDF8F0' },
  savingsSummaryNeutral: { borderColor: '#D7DEE8', backgroundColor: '#FFFFFF' },
  savingsSummaryLabel: { color: '#344054', fontSize: 11, fontWeight: '800' },
  savingsSummaryValue: { color: '#226447', fontSize: 24, fontWeight: '800', marginTop: 5 },
  savingsSummaryDetail: { color: '#536981', fontSize: 11, lineHeight: 16, marginTop: 4 },
  savingsSummaryCaption: { color: '#667085', fontSize: 10, lineHeight: 14, marginTop: 5 },
  loader: { marginTop: 28 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#D7DEE8', backgroundColor: '#FFFFFF', color: '#182230', fontSize: 13 },
  clearButton: { paddingVertical: 10, paddingHorizontal: 8 },
  clearText: { color: '#315C96', fontSize: 12, fontWeight: '700' },
  empty: { alignItems: 'center', padding: 24, marginTop: 12, borderRadius: 16, backgroundColor: '#FFFFFF' },
  emptyTitle: { color: '#182230', fontSize: 16, fontWeight: '700' },
  emptyText: { color: '#667085', fontSize: 13, lineHeight: 19, marginTop: 7, textAlign: 'center' },
  resetButton: { paddingVertical: 10, paddingHorizontal: 12, marginTop: 7 },
  resetText: { color: '#315C96', fontSize: 12, fontWeight: '700' },
  list: { gap: 11 },
  card: { padding: 15, borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4E8EF' },
  cardHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  cardCopy: { flex: 1 },
  medicationName: { color: '#182230', fontSize: 15, fontWeight: '800' },
  verdict: { color: '#315C96', fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  priceLine: { color: '#344054', fontSize: 12, fontWeight: '700', marginTop: 11 },
  detail: { color: '#667085', fontSize: 11, lineHeight: 17, marginTop: 5 },
  date: { color: '#8A93A2', fontSize: 10, marginTop: 9 },
  deleteButton: { alignSelf: 'flex-start', paddingVertical: 7, paddingHorizontal: 2, marginTop: 7 },
  deleteText: { color: '#9B2C2C', fontSize: 11, fontWeight: '700' },
  error: { color: '#9B2C2C', paddingTop: 12 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
