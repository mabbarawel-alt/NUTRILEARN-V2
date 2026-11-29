import { Child, ChildNutritionStatus } from './types';

// WHO Simplified Reference Cutoffs (-2 SD) for ages 6-60 months
const HFA_TABLE: Record<number, { male: number; female: number }> = {
  6: { male: 63.3, female: 61.2 },
  9: { male: 67.5, female: 65.3 },
  12: { male: 71.0, female: 68.9 },
  15: { male: 74.1, female: 72.0 },
  18: { male: 76.9, female: 74.9 },
  21: { male: 79.4, female: 77.5 },
  24: { male: 81.7, female: 80.0 },
  36: { male: 88.7, female: 87.4 },
  48: { male: 94.9, female: 94.1 },
  60: { male: 100.7, female: 99.9 },
};

const WFA_TABLE: Record<number, { male: number; female: number }> = {
  6: { male: 6.4, female: 5.7 },
  9: { male: 7.2, female: 6.5 },
  12: { male: 7.7, female: 7.0 },
  15: { male: 8.3, female: 7.6 },
  18: { male: 8.8, female: 8.1 },
  21: { male: 9.2, female: 8.6 },
  24: { male: 9.7, female: 9.0 },
  36: { male: 11.3, female: 10.8 },
  48: { male: 12.7, female: 12.3 },
  60: { male: 14.1, female: 13.7 },
};

function nearestAgeBand(ageMonths: number): number {
  const keys = Object.keys(HFA_TABLE).map(Number);
  return keys.reduce((prev, curr) =>
    Math.abs(curr - ageMonths) < Math.abs(prev - ageMonths) ? curr : prev
  );
}

export interface WhoAssessment {
  hfaStatus: 'Normal' | 'Stunted';
  wfaStatus: 'Normal' | 'Underweight';
  muacStatus: 'Normal' | 'Moderate' | 'Severe';
  muacColor: 'green' | 'amber' | 'red';
  overallStatus: ChildNutritionStatus;
  muacMm: number;
}

export function evaluateWhoAnthropometry(params: {
  ageMonths: number;
  sex: 'Male' | 'Female';
  heightCm: number;
  weightKg: number;
  muacCm?: number;
}): WhoAssessment {
  const band = nearestAgeBand(Math.max(6, params.ageMonths || 12));
  const hCutoff = params.sex === 'Female' ? HFA_TABLE[band].female : HFA_TABLE[band].male;
  const wCutoff = params.sex === 'Female' ? WFA_TABLE[band].female : WFA_TABLE[band].male;

  const hfaStatus = params.heightCm > 0 && params.heightCm < hCutoff ? 'Stunted' : 'Normal';
  const wfaStatus = params.weightKg > 0 && params.weightKg < wCutoff ? 'Underweight' : 'Normal';

  const muacMm = Math.round((params.muacCm || 12.5) * 10);
  let muacStatus: 'Normal' | 'Moderate' | 'Severe' = 'Normal';
  let muacColor: 'green' | 'amber' | 'red' = 'green';
  if (muacMm > 0 && muacMm < 115) {
    muacStatus = 'Severe';
    muacColor = 'red';
  } else if (muacMm >= 115 && muacMm < 125) {
    muacStatus = 'Moderate';
    muacColor = 'amber';
  }

  let overallStatus: ChildNutritionStatus = 'Normal';
  if (hfaStatus === 'Stunted') {
    overallStatus = 'Stunted';
  } else if (muacStatus === 'Severe') {
    overallStatus = 'Wasted';
  } else if (muacStatus === 'Moderate' || wfaStatus === 'Underweight') {
    overallStatus = 'At Risk';
  }

  return { hfaStatus, wfaStatus, muacStatus, muacColor, overallStatus, muacMm };
}

export interface RecordValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  duplicateChild?: Child;
}

export function validateChildRecordInput(
  input: {
    parentName: string;
    zone: string;
    childName: string;
    ageValue: number;
    ageUnit: 'Months' | 'Years';
    birthDate?: string;
    weightKg: number;
    heightCm: number;
    muacCm?: number;
  },
  existingChildren: Child[],
  editingChildId?: string
): RecordValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.parentName.trim()) errors.push('Parent/Guardian full name is required.');
  if (!input.zone.trim()) errors.push('Manguring zone is required.');
  if (!input.childName.trim()) errors.push('Child full name is required.');

  const ageMonths = input.ageUnit === 'Years' ? input.ageValue * 12 : input.ageValue;
  if (!input.ageValue || input.ageValue <= 0 || ageMonths > 72) {
    errors.push('Child age must be valid (1–72 months).');
  }

  if (!input.weightKg || input.weightKg < 1.5 || input.weightKg > 35) {
    errors.push('Weight (kg) must be between 1.5 kg and 35.0 kg.');
  }
  if (!input.heightCm || input.heightCm < 40 || input.heightCm > 130) {
    errors.push('Height (cm) must be between 40.0 cm and 130.0 cm.');
  }
  if (input.muacCm !== undefined && input.muacCm > 0 && (input.muacCm < 7 || input.muacCm > 25)) {
    warnings.push('MUAC value looks unusual (expected 7.0–25.0 cm). Please double-check tape reading.');
  }

  const today = new Date().toISOString().split('T')[0];
  if (input.birthDate && input.birthDate > today) {
    errors.push('Date of birth cannot be in the future.');
  }

  let duplicateChild: Child | undefined;
  if (!editingChildId && input.childName.trim() && input.parentName.trim()) {
    const normChild = input.childName.trim().toLowerCase();
    const normParent = input.parentName.trim().toLowerCase();
    duplicateChild = existingChildren.find(
      (c) =>
        c.name.trim().toLowerCase() === normChild &&
        c.parentName.trim().toLowerCase() === normParent
    );
    if (duplicateChild) {
      errors.push(
        `Duplicate record found: ${duplicateChild.name} (Parent: ${duplicateChild.parentName}) is already registered. Open the existing record to log a new measurement.`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    duplicateChild,
  };
}

/** Compute completed months from a YYYY-MM-DD date of birth up to today. */
export function computeAgeInMonths(dobStr: string): number | null {
  if (!dobStr) return null;
  const parts = dobStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const [y, m, d] = parts;
  const dob = new Date(y, m - 1, d);
  if (isNaN(dob.getTime())) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (dob > today) return null;

  let months = (today.getFullYear() - dob.getFullYear()) * 12 + (today.getMonth() - dob.getMonth());
  if (today.getDate() < dob.getDate()) {
    months -= 1;
  }
  return Math.max(0, months);
}
