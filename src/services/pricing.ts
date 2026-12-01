import type { Medication } from '../data/medications';

export type PriceVerdict = 'below_reference' | 'around_reference' | 'above_reference';
export type PaymentScheme = 'standard' | 'dps' | 'medical_card';

export interface PriceComparison {
  verdict: PriceVerdict;
  deltaEur: number;
  percentageDelta: number;
}

export interface MonthlySpendInput {
  monthlyMedicationCostEur: number;
  prescriptionItems: number;
  scheme: PaymentScheme;
  ageOver70?: boolean;
}

export interface MonthlySpendRules {
  dpsMonthlyThresholdEur: number;
  medicalCardLevyPerItemUnder70Eur: number;
  medicalCardMonthlyCapUnder70Eur: number;
  medicalCardLevyPerItemOver70Eur: number;
  medicalCardMonthlyCapOver70Eur: number;
}

export interface MonthlySpendEstimate {
  scheme: PaymentScheme;
  monthlyMedicationCostEur: number;
  outOfPocketEur: number;
  savingsEur: number;
}

export const DEFAULT_MONTHLY_SPEND_RULES: Readonly<MonthlySpendRules> = {
  dpsMonthlyThresholdEur: 80,
  medicalCardLevyPerItemUnder70Eur: 1.5,
  medicalCardMonthlyCapUnder70Eur: 15,
  medicalCardLevyPerItemOver70Eur: 1,
  medicalCardMonthlyCapOver70Eur: 10,
};

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite, non-negative number.`);
  }
}

function roundToCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function searchMedications(medications: readonly Medication[], query: string): Medication[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...medications];

  return medications.filter((medication) => {
    const searchableText = [
      medication.brandName,
      medication.activeIngredient,
      medication.strength,
      medication.packSize,
      medication.dosageForm,
    ].join(' ').toLocaleLowerCase();
    return terms.every((term) => searchableText.includes(term));
  });
}

export function comparePrice(
  paidPriceEur: number,
  referencePriceEur: number,
  aroundTolerancePercent = 5,
): PriceComparison {
  assertFiniteNonNegative(paidPriceEur, 'Paid price');
  if (!Number.isFinite(referencePriceEur) || referencePriceEur <= 0) {
    throw new RangeError('Reference price must be a finite, positive number.');
  }
  assertFiniteNonNegative(aroundTolerancePercent, 'Around-reference tolerance');

  const deltaEur = paidPriceEur - referencePriceEur;
  const percentageDelta = (deltaEur / referencePriceEur) * 100;
  const verdict: PriceVerdict = Math.abs(percentageDelta) <= aroundTolerancePercent
    ? 'around_reference'
    : deltaEur < 0
      ? 'below_reference'
      : 'above_reference';

  return {
    verdict,
    deltaEur: roundToCents(deltaEur),
    percentageDelta: Math.round((percentageDelta + Number.EPSILON) * 10) / 10,
  };
}

export function estimateGenericSavings(
  medication: Medication,
  brandPriceEur = medication.referencePriceEur,
): number | null {
  assertFiniteNonNegative(brandPriceEur, 'Brand price');
  const genericPrice = medication.genericAlternative?.referencePriceEur;
  if (genericPrice === undefined) return null;
  assertFiniteNonNegative(genericPrice, 'Generic reference price');
  return roundToCents(Math.max(0, brandPriceEur - genericPrice));
}

export function estimateMonthlySpend(
  input: MonthlySpendInput,
  rules: MonthlySpendRules = DEFAULT_MONTHLY_SPEND_RULES,
): MonthlySpendEstimate {
  assertFiniteNonNegative(input.monthlyMedicationCostEur, 'Monthly medication cost');
  assertFiniteNonNegative(input.prescriptionItems, 'Prescription item count');
  if (!Number.isInteger(input.prescriptionItems)) {
    throw new RangeError('Prescription item count must be an integer.');
  }

  for (const [name, value] of Object.entries(rules)) {
    assertFiniteNonNegative(value, name);
  }

  let outOfPocketEur: number;
  if (input.scheme === 'dps') {
    outOfPocketEur = Math.min(input.monthlyMedicationCostEur, rules.dpsMonthlyThresholdEur);
  } else if (input.scheme === 'medical_card') {
    const isOver70 = input.ageOver70 ?? false;
    const levyPerItem = isOver70
      ? rules.medicalCardLevyPerItemOver70Eur
      : rules.medicalCardLevyPerItemUnder70Eur;
    const monthlyCap = isOver70
      ? rules.medicalCardMonthlyCapOver70Eur
      : rules.medicalCardMonthlyCapUnder70Eur;
    outOfPocketEur = Math.min(input.prescriptionItems * levyPerItem, monthlyCap);
  } else if (input.scheme === 'standard') {
    outOfPocketEur = input.monthlyMedicationCostEur;
  } else {
    throw new RangeError('Unknown payment scheme.');
  }

  const roundedOutOfPocket = roundToCents(outOfPocketEur);
  return {
    scheme: input.scheme,
    monthlyMedicationCostEur: roundToCents(input.monthlyMedicationCostEur),
    outOfPocketEur: roundedOutOfPocket,
    savingsEur: roundToCents(Math.max(0, input.monthlyMedicationCostEur - roundedOutOfPocket)),
  };
}
