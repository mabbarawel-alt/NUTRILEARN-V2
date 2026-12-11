import { Child, ChildNutritionStatus } from './types';

// WHO Simplified Reference Cutoffs (-2 SD) for ages 6-60 months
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
  const keys = Object.keys(WFA_TABLE).map(Number);
  return keys.reduce((prev, curr) =>
    Math.abs(curr - ageMonths) < Math.abs(prev - ageMonths) ? curr : prev
  );
}

export interface WhoAssessment {
  hfaStatus: 'Normal';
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
  const wCutoff = params.sex === 'Female' ? WFA_TABLE[band].female : WFA_TABLE[band].male;

  const hfaStatus: 'Normal' = 'Normal';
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
  if (muacStatus === 'Severe') {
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
    birthDate?: string;
    recordDate?: string;
    ageValue?: number;
    ageUnit?: 'Months' | 'Years';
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
  if (!input.zone.trim()) errors.push('Barangay zone is required.');
  if (!input.childName.trim()) errors.push('Child full name is required.');

  const today = new Date().toISOString().split('T')[0];
  const dob = (input.birthDate || '').trim();
  if (!dob) {
    errors.push('Date of birth is required.');
  } else if (dob > today) {
    errors.push('Date of birth cannot be in the future.');
  } else {
    const ageMonths = computeAgeInMonths(dob, input.recordDate);
    if (ageMonths === null || ageMonths < 0 || ageMonths > 72) {
      errors.push('Date of birth must correspond to a child aged 0–72 months.');
    }
  }

  if (!input.weightKg || isNaN(input.weightKg) || input.weightKg < 1.5 || input.weightKg > 35) {
    errors.push('Weight (kg) must be measured (1.5 kg – 35.0 kg).');
  }
  if (!input.heightCm || isNaN(input.heightCm) || input.heightCm < 40 || input.heightCm > 130) {
    errors.push('Height (cm) must be measured (40.0 cm – 130.0 cm).');
  }
  if (input.muacCm !== undefined && input.muacCm > 0 && (input.muacCm < 7 || input.muacCm > 25)) {
    warnings.push('MUAC value looks unusual (expected 7.0–25.0 cm). Please double-check tape reading.');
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

/** Compute completed months from a YYYY-MM-DD date of birth up to asOfDateStr (or today). */
export function computeAgeInMonths(dobStr?: string, asOfDateStr?: string): number | null {
  if (!dobStr) return null;
  const parts = dobStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const [y, m, d] = parts;
  const dob = new Date(y, m - 1, d);
  if (isNaN(dob.getTime())) return null;

  let refDate: Date;
  if (asOfDateStr) {
    const refParts = asOfDateStr.split('-').map(Number);
    if (refParts.length === 3 && !refParts.some(isNaN)) {
      refDate = new Date(refParts[0], refParts[1] - 1, refParts[2]);
    } else {
      const now = new Date();
      refDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
  } else {
    const now = new Date();
    refDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  if (isNaN(refDate.getTime()) || dob > refDate) return null;

  let months = (refDate.getFullYear() - dob.getFullYear()) * 12 + (refDate.getMonth() - dob.getMonth());
  if (refDate.getDate() < dob.getDate()) {
    months -= 1;
  }
  return Math.max(0, months);
}

/** Dynamically get a child's current age in months from birthDate when available. */
export function getDynamicAgeMonths(
  child?: { birthDate?: string; ageMonths?: number } | null,
  asOfDateStr?: string
): number {
  if (!child) return 0;
  const computed = computeAgeInMonths(child.birthDate, asOfDateStr);
  return computed !== null ? computed : Number(child.ageMonths ?? 0);
}

/** Format age in months cleanly for badges and summaries. */
export function formatAgeMonths(months: number): string {
  const m = Math.max(0, Math.round(months));
  if (m === 1) return '1 month';
  if (m < 24) return `${m} months`;
  const yrs = Math.floor(m / 12);
  const rem = m % 12;
  const yrLabel = yrs === 1 ? '1 yr' : `${yrs} yrs`;
  return rem ? `${m} months (${yrLabel} ${rem} mo)` : `${m} months (${yrLabel})`;
}
