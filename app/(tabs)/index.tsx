import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';

import { PRICE_DATA_DISCLAIMER, MEDICATIONS } from '@/src/data/medications';
import MedicationCapture from '@/src/components/MedicationCapture';
import { createMedicationComparison } from '@/src/db/repositories/medicationComparisonRepo';
import { createScanMatchNotice } from '@/src/services/scanMatchFeedback';
import type { ScanMatchMethod } from '@/src/services/scanMatchFeedback';
import {
  comparePrice,
  estimateGenericSavings,
  estimateMonthlySpend,
  searchMedications,
  type PaymentScheme,
} from '@/src/services/pricing';
import type { MedicationComparisonInput } from '@/src/types/medicationComparison';

const SCHEMES: { value: PaymentScheme; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'dps', label: 'DPS' },
  { value: 'medical_card', label: 'Medical Card' },
];

function parseAmount(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function formatEuro(amount: number): string {
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(amount);
}

export default function CompareScreen() {
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);
  const medicationCardYRef = useRef(0);
  const scrollToMedicationCardRef = useRef(false);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(MEDICATIONS[0]?.id ?? '');
  const [paidPriceInput, setPaidPriceInput] = useState('');
  const [pharmacyInput, setPharmacyInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [monthlyItemsInput, setMonthlyItemsInput] = useState('1');
  const [scheme, setScheme] = useState<PaymentScheme>('standard');
  const [ageOver70, setAgeOver70] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanMatch, setScanMatch] = useState<{ medicationId: string; method: ScanMatchMethod } | null>(null);

  const matches = useMemo(() => searchMedications(MEDICATIONS, query), [query]);
  const medication = MEDICATIONS.find((item) => item.id === selectedId) ?? MEDICATIONS[0];
  const paidPrice = parseAmount(paidPriceInput);
  const monthlyItems = parseAmount(monthlyItemsInput);
  const priceError = paidPrice !== null && (!Number.isFinite(paidPrice) || paidPrice < 0)
    ? 'Enter a valid non-negative price.'
    : null;
  const itemsError = monthlyItems === null || !Number.isInteger(monthlyItems) || monthlyItems < 0
    ? 'Enter a whole number of dispensed items (zero or more).'
    : null;
  const comparison = medication && paidPrice !== null && !priceError
    ? comparePrice(paidPrice, medication.referencePriceEur)
    : null;
  const genericSavings = medication ? estimateGenericSavings(medication, medication.referencePriceEur) : null;
  const monthlySpend = medication && paidPrice !== null && !priceError && !itemsError
    && monthlyItems !== null
    ? estimateMonthlySpend({
      monthlyMedicationCostEur: paidPrice * monthlyItems,
      prescriptionItems: monthlyItems,
      scheme,
      ageOver70,
    })
    : null;

  const saveComparison = async () => {
    if (!medication || !comparison || !monthlySpend || paidPrice === null || monthlyItems === null || saving) return;
    setSaving(true);
    setError(null);
    setSavedMessage(null);
    try {
      const input: MedicationComparisonInput = {
        medicationId: medication.id,
        medicationName: medication.brandName,
        activeIngredient: medication.activeIngredient,
        strength: medication.strength,
        packSize: medication.packSize,
        pharmacy: pharmacyInput,
        notes: notesInput,
        paidPriceEur: paidPrice,
        referencePriceEur: medication.referencePriceEur,
        verdict: comparison.verdict,
        deltaEur: comparison.deltaEur,
        percentageDelta: comparison.percentageDelta,
        genericSavingsEur: genericSavings,
        scheme,
        monthlyItems,
        monthlyOutOfPocketEur: monthlySpend.outOfPocketEur,
      };
      await createMedicationComparison(input);
      setPharmacyInput('');
      setNotesInput('');
      setSavedMessage('Comparison saved on this device.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this comparison.');
    } finally {
      setSaving(false);
    }
  };

  const selectMedication = (medicationId: string) => {
    setSelectedId(medicationId);
    setScanMatch(null);
  };

  const selectCapturedMedication = (medicationId: string, method: ScanMatchMethod) => {
    const capturedMedication = MEDICATIONS.find((item) => item.id === medicationId);
    if (!capturedMedication) return;
    scrollToMedicationCardRef.current = true;
    setSelectedId(capturedMedication.id);
    setScanMatch({ medicationId: capturedMedication.id, method });
    setQuery(capturedMedication.brandName);
    setSavedMessage(null);
  };

  const scanMatchNotice = medication && scanMatch?.medicationId === medication.id
    ? createScanMatchNotice(medication, scanMatch.method)
    : null;

  return (
    <ScrollView
      ref={scrollViewRef}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>IRISH MEDICATION PRICE GUIDE</Text>
        <Text style={styles.title}>Compare a price</Text>
        <Text style={styles.subtitle}>Check an illustrative benchmark and estimate monthly costs.</Text>
      </View>

      <MedicationCapture onMedicationFound={selectCapturedMedication} onSearchText={setQuery} />

      <Text style={styles.sectionLabel}>Find a medication</Text>
      <TextInput
        accessibilityLabel="Search medications"
        onChangeText={setQuery}
        placeholder="Brand, ingredient, strength or pack"
        placeholderTextColor="#8A93A2"
        style={styles.input}
        value={query}
      />
      {matches.length === 0 ? (
        <Text style={styles.emptySearch}>No matching examples. Try an ingredient or pack size.</Text>
      ) : (
        <View style={styles.results}>
          {matches.slice(0, 5).map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: item.id === selectedId }}
              onPress={() => selectMedication(item.id)}
              style={({ pressed }) => [
                styles.result,
                item.id === selectedId && styles.selectedResult,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.resultCopy}>
                <Text style={styles.resultTitle}>{item.brandName} · {item.activeIngredient}</Text>
                <Text style={styles.resultDetail}>{item.strength} · {item.packSize}</Text>
              </View>
              <Text style={styles.resultPrice}>{formatEuro(item.referencePriceEur)}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {medication ? (
        <View
          style={styles.card}
          onLayout={(event) => {
            medicationCardYRef.current = event.nativeEvent.layout.y;
            if (scrollToMedicationCardRef.current) {
              scrollToMedicationCardRef.current = false;
              requestAnimationFrame(() => {
                scrollViewRef.current?.scrollTo({ y: medicationCardYRef.current, animated: true });
              });
            }
          }}
        >
          {scanMatchNotice ? (
            <View style={styles.matchBanner}>
              <View style={styles.matchCopy}>
                <Text accessibilityLiveRegion="polite" style={styles.matchTitle}>{scanMatchNotice.title}</Text>
                <Text style={styles.matchDetail}>{scanMatchNotice.details}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss scan match confirmation"
                onPress={() => setScanMatch(null)}
                style={({ pressed }) => [styles.dismissButton, pressed && styles.pressed]}
              >
                <Text style={styles.dismissText}>Dismiss</Text>
              </Pressable>
            </View>
          ) : null}
          <Text style={styles.sectionLabel}>Your price</Text>
          <Text style={styles.medicationTitle}>{medication.brandName}</Text>
          <Text style={styles.muted}>{medication.activeIngredient} · {medication.strength} · {medication.packSize}</Text>
          <Text style={styles.reference}>Illustrative reference: {formatEuro(medication.referencePriceEur)}</Text>
          <TextInput
            accessibilityLabel="Price paid in euro"
            keyboardType="decimal-pad"
            onChangeText={(value) => {
              setPaidPriceInput(value);
              setSavedMessage(null);
            }}
            placeholder="Price paid (€)"
            placeholderTextColor="#8A93A2"
            style={styles.input}
            value={paidPriceInput}
          />
          {priceError ? <Text style={styles.error}>{priceError}</Text> : null}
          {comparison ? (
            <View style={styles.verdict}>
              <Text style={styles.verdictTitle}>
                {comparison.verdict === 'below_reference'
                  ? 'Below reference'
                  : comparison.verdict === 'above_reference'
                    ? 'Above reference'
                    : 'Around reference'}
              </Text>
              <Text style={styles.verdictDetail}>
                {comparison.deltaEur === 0
                  ? 'Exactly at reference'
                  : `${formatEuro(Math.abs(comparison.deltaEur))} ${comparison.deltaEur < 0 ? 'below' : 'above'}`}
                {' · '}{Math.abs(comparison.percentageDelta).toFixed(1)}%
              </Text>
            </View>
          ) : null}
          {genericSavings === null ? (
            <Text style={styles.muted}>No generic price estimate is listed for this example.</Text>
          ) : (
            <Text style={styles.savings}>Illustrative generic saving: {formatEuro(genericSavings)} per pack</Text>
          )}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionLabel}>Monthly estimate</Text>
        <View style={styles.schemeOptions}>
          {SCHEMES.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: scheme === option.value }}
              onPress={() => setScheme(option.value)}
              style={[styles.schemeButton, scheme === option.value && styles.activeScheme]}
            >
              <Text style={[styles.schemeText, scheme === option.value && styles.activeSchemeText]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.fieldLabel}>Dispensed items per month</Text>
        <TextInput
          accessibilityLabel="Dispensed items per month"
          keyboardType="number-pad"
          onChangeText={setMonthlyItemsInput}
          style={styles.input}
          value={monthlyItemsInput}
        />
        {itemsError ? <Text style={styles.error}>{itemsError}</Text> : null}
        {scheme === 'medical_card' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: ageOver70 }}
            onPress={() => setAgeOver70((value) => !value)}
            style={styles.ageToggle}
          >
            <Text style={styles.ageToggleText}>{ageOver70 ? '✓ ' : ''}Over 70</Text>
          </Pressable>
        ) : null}
        {monthlySpend ? (
          <View style={styles.estimate}>
            <Text style={styles.estimateLabel}>Estimated out-of-pocket per month</Text>
            <Text style={styles.estimateValue}>{formatEuro(monthlySpend.outOfPocketEur)}</Text>
            {monthlySpend.savingsEur > 0 ? (
              <Text style={styles.savings}>Estimated scheme difference: {formatEuro(monthlySpend.savingsEur)}</Text>
            ) : null}
          </View>
        ) : null}
        <Text style={styles.ruleNote}>
          Planning assumptions for this selected medication: DPS cap {formatEuro(80)}/month; Medical Card levy €1.50 per item (under 70, capped at €15/month) or €1 (over 70, capped at €10/month). Estimates assume entered costs/items qualify and do not include other household medicines; rules and eligibility can vary.
        </Text>
        <Text style={styles.fieldLabel}>Optional details</Text>
        <TextInput
          accessibilityLabel="Pharmacy (optional)"
          editable={!saving}
          onChangeText={(value) => {
            setPharmacyInput(value);
            setSavedMessage(null);
          }}
          placeholder="Pharmacy"
          placeholderTextColor="#8A93A2"
          style={styles.input}
          value={pharmacyInput}
        />
        <TextInput
          accessibilityLabel="Notes (optional)"
          editable={!saving}
          multiline
          onChangeText={(value) => {
            setNotesInput(value);
            setSavedMessage(null);
          }}
          placeholder="Notes"
          placeholderTextColor="#8A93A2"
          style={[styles.input, styles.notesInput]}
          value={notesInput}
        />
        <Pressable
          accessibilityRole="button"
          disabled={!comparison || !monthlySpend || saving}
          onPress={saveComparison}
          style={({ pressed }) => [
            styles.saveButton,
            pressed && styles.pressed,
            (!comparison || !monthlySpend || saving) && styles.disabled,
          ]}
        >
          <Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save comparison'}</Text>
        </Pressable>
        {savedMessage ? <Text accessibilityLiveRegion="polite" style={styles.success}>{savedMessage}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {saving ? <ActivityIndicator style={styles.loader} color="#315C96" /> : null}
      </View>

      <Text style={styles.disclaimer}>{PRICE_DATA_DISCLAIMER}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, paddingTop: 30, paddingBottom: 36, backgroundColor: '#F5F7FA' },
  header: { marginBottom: 20 },
  eyebrow: { color: '#667085', fontSize: 10, fontWeight: '800', letterSpacing: 1.3, marginBottom: 8 },
  title: { color: '#182230', fontSize: 30, fontWeight: '800', letterSpacing: -0.7 },
  subtitle: { color: '#667085', fontSize: 13, lineHeight: 19, marginTop: 7 },
  sectionLabel: { color: '#344054', fontSize: 12, fontWeight: '800', marginBottom: 9 },
  input: { padding: 13, borderRadius: 11, borderWidth: 1, borderColor: '#D7DEE8', backgroundColor: '#FFFFFF', color: '#182230', fontSize: 14, marginTop: 8 },
  notesInput: { minHeight: 68, textAlignVertical: 'top' },
  results: { gap: 7, marginTop: 9 },
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 11, borderWidth: 1, borderColor: '#E4E8EF', backgroundColor: '#FFFFFF' },
  selectedResult: { borderColor: '#7898C5', backgroundColor: '#EDF4FF' },
  resultCopy: { flex: 1, paddingRight: 8 },
  resultTitle: { color: '#182230', fontSize: 12, fontWeight: '700' },
  resultDetail: { color: '#667085', fontSize: 11, marginTop: 4 },
  resultPrice: { color: '#315C96', fontSize: 12, fontWeight: '800' },
  emptySearch: { color: '#667085', fontSize: 12, paddingVertical: 13 },
  matchBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: '#9CC7AB', backgroundColor: '#EDF8F0' },
  matchCopy: { flex: 1 },
  matchTitle: { color: '#1F5E38', fontSize: 13, lineHeight: 18, fontWeight: '800' },
  matchDetail: { color: '#41634D', fontSize: 11, lineHeight: 16, marginTop: 3 },
  dismissButton: { paddingVertical: 8, paddingHorizontal: 5 },
  dismissText: { color: '#315C96', fontSize: 11, fontWeight: '700' },
  card: { padding: 16, borderRadius: 15, borderWidth: 1, borderColor: '#E4E8EF', backgroundColor: '#FFFFFF', marginTop: 16 },
  medicationTitle: { color: '#182230', fontSize: 18, fontWeight: '800' },
  muted: { color: '#667085', fontSize: 12, lineHeight: 18, marginTop: 5 },
  reference: { color: '#315C96', fontSize: 12, fontWeight: '700', marginTop: 12 },
  verdict: { padding: 13, borderRadius: 11, backgroundColor: '#EDF4FF', marginTop: 12 },
  verdictTitle: { color: '#274A78', fontSize: 15, fontWeight: '800' },
  verdictDetail: { color: '#536981', fontSize: 12, marginTop: 4 },
  savings: { color: '#226447', fontSize: 12, fontWeight: '700', lineHeight: 18, marginTop: 12 },
  schemeOptions: { flexDirection: 'row', gap: 7, marginTop: 4 },
  schemeButton: { flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 5, borderRadius: 9, borderWidth: 1, borderColor: '#D7DEE8', backgroundColor: '#FFFFFF' },
  activeScheme: { borderColor: '#315C96', backgroundColor: '#315C96' },
  schemeText: { color: '#536174', fontSize: 10, fontWeight: '700' },
  activeSchemeText: { color: '#FFFFFF' },
  fieldLabel: { color: '#667085', fontSize: 11, fontWeight: '700', marginTop: 14 },
  ageToggle: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 2 },
  ageToggleText: { color: '#536174', fontSize: 12, fontWeight: '700' },
  estimate: { padding: 13, borderRadius: 11, backgroundColor: '#F2F8F5', marginTop: 13 },
  estimateLabel: { color: '#536981', fontSize: 11, fontWeight: '700' },
  estimateValue: { color: '#226447', fontSize: 22, fontWeight: '800', marginTop: 4 },
  ruleNote: { color: '#667085', fontSize: 10, lineHeight: 15, marginTop: 12 },
  saveButton: { alignItems: 'center', padding: 13, borderRadius: 10, backgroundColor: '#315C96', marginTop: 14 },
  saveButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  success: { color: '#226447', fontSize: 12, marginTop: 10 },
  error: { color: '#9B2C2C', fontSize: 11, marginTop: 8 },
  disclaimer: { color: '#667085', fontSize: 10, lineHeight: 15, paddingHorizontal: 2, marginTop: 18 },
  loader: { alignSelf: 'center', marginTop: 10 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
