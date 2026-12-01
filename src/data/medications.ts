export interface GenericAlternative {
  name: string;
  referencePriceEur: number;
}

export interface Medication {
  id: string;
  brandName: string;
  activeIngredient: string;
  strength: string;
  packSize: string;
  dosageForm: string;
  category: 'otc' | 'prescription';
  referencePriceEur: number;
  genericAlternative?: GenericAlternative;
  barcode?: string;
  lastUpdated: string;
}

export const PRICE_DATA_DISCLAIMER =
  'Benchmark prices and savings estimates are illustrative information only, not official or live prices, medical advice, or pharmacy dispensing advice. Always confirm current prices, availability, suitability, and any substitution with a pharmacist or prescriber.';

export const MEDICATIONS: Medication[] = [
  {
    id: 'nurofen-ibuprofen-200-24',
    brandName: 'Nurofen',
    activeIngredient: 'ibuprofen',
    strength: '200 mg',
    packSize: '24 tablets',
    dosageForm: 'tablet',
    category: 'otc',
    referencePriceEur: 4.99,
    genericAlternative: { name: 'Ibuprofen (generic)', referencePriceEur: 2.99 },
    barcode: '5000167056549',
    lastUpdated: '2026-11-29',
  },
  {
    id: 'panadol-paracetamol-500-24',
    brandName: 'Panadol',
    activeIngredient: 'paracetamol',
    strength: '500 mg',
    packSize: '24 tablets',
    dosageForm: 'tablet',
    category: 'otc',
    referencePriceEur: 3.99,
    genericAlternative: { name: 'Paracetamol (generic)', referencePriceEur: 1.99 },
    lastUpdated: '2026-11-29',
  },
  {
    id: 'losec-omeprazole-20-14',
    brandName: 'Losec',
    activeIngredient: 'omeprazole',
    strength: '20 mg',
    packSize: '14 capsules',
    dosageForm: 'capsule',
    category: 'otc',
    referencePriceEur: 8.99,
    genericAlternative: { name: 'Omeprazole (generic)', referencePriceEur: 5.49 },
    lastUpdated: '2026-11-29',
  },
  {
    id: 'zirtek-cetirizine-10-7',
    brandName: 'Zirtek',
    activeIngredient: 'cetirizine',
    strength: '10 mg',
    packSize: '7 tablets',
    dosageForm: 'tablet',
    category: 'otc',
    referencePriceEur: 4.5,
    genericAlternative: { name: 'Cetirizine (generic)', referencePriceEur: 2.5 },
    lastUpdated: '2026-11-29',
  },
  {
    id: 'amoxil-amoxicillin-500-21',
    brandName: 'Amoxil',
    activeIngredient: 'amoxicillin',
    strength: '500 mg',
    packSize: '21 capsules',
    dosageForm: 'capsule',
    category: 'prescription',
    referencePriceEur: 9.5,
    genericAlternative: { name: 'Amoxicillin (generic)', referencePriceEur: 5.5 },
    lastUpdated: '2026-11-29',
  },
  {
    id: 'lipitor-atorvastatin-20-28',
    brandName: 'Lipitor',
    activeIngredient: 'atorvastatin',
    strength: '20 mg',
    packSize: '28 tablets',
    dosageForm: 'tablet',
    category: 'prescription',
    referencePriceEur: 8.2,
    genericAlternative: { name: 'Atorvastatin (generic)', referencePriceEur: 4.5 },
    lastUpdated: '2026-11-29',
  },
  {
    id: 'glucophage-metformin-500-56',
    brandName: 'Glucophage',
    activeIngredient: 'metformin',
    strength: '500 mg',
    packSize: '56 tablets',
    dosageForm: 'tablet',
    category: 'prescription',
    referencePriceEur: 7.5,
    genericAlternative: { name: 'Metformin (generic)', referencePriceEur: 4 },
    lastUpdated: '2026-11-29',
  },
  {
    id: 'ventolin-salbutamol-100-200',
    brandName: 'Ventolin',
    activeIngredient: 'salbutamol',
    strength: '100 micrograms per actuation',
    packSize: '200 inhalations',
    dosageForm: 'inhaler',
    category: 'prescription',
    referencePriceEur: 9.5,
    genericAlternative: { name: 'Salbutamol (generic)', referencePriceEur: 6 },
    lastUpdated: '2026-11-29',
  },
  {
    id: 'clarityn-loratadine-10-30',
    brandName: 'Clarityn',
    activeIngredient: 'loratadine',
    strength: '10 mg',
    packSize: '30 tablets',
    dosageForm: 'tablet',
    category: 'otc',
    referencePriceEur: 7.99,
    genericAlternative: { name: 'Loratadine (generic)', referencePriceEur: 4.99 },
    lastUpdated: '2026-11-29',
  },
  {
    id: 'zocor-simvastatin-20-28',
    brandName: 'Zocor',
    activeIngredient: 'simvastatin',
    strength: '20 mg',
    packSize: '28 tablets',
    dosageForm: 'tablet',
    category: 'prescription',
    referencePriceEur: 7.8,
    genericAlternative: { name: 'Simvastatin (generic)', referencePriceEur: 4.2 },
    lastUpdated: '2026-11-29',
  },
];
