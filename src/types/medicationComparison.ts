import type { PaymentScheme, PriceVerdict } from '@/src/services/pricing';

export interface MedicationComparisonInput {
  medicationId: string;
  medicationName: string;
  activeIngredient: string;
  strength: string;
  packSize: string;
  pharmacy?: string | null;
  notes?: string | null;
  paidPriceEur: number;
  referencePriceEur: number;
  verdict: PriceVerdict;
  deltaEur: number;
  percentageDelta: number;
  genericSavingsEur: number | null;
  scheme: PaymentScheme;
  monthlyItems: number;
  monthlyOutOfPocketEur: number;
}

export interface MedicationComparison extends MedicationComparisonInput {
  id: string;
  createdAt: string;
}
