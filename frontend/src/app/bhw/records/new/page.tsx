'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { getFullZonesForBarangay, normalizeBarangayName, sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { Child, ChildNutritionStatus } from '@/lib/types';
import { computeAgeInMonths, evaluateWhoAnthropometry, formatAgeMonths, validateChildRecordInput } from '@/lib/whoCalculator';

function NewChildRecordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editingId = searchParams.get('childId') || '';

  const { currentUser, users, barangays, childrenList, saveChildRecord } = useNutri();
  const bhwBarangay = normalizeBarangayName(currentUser?.barangay);
  const availableZones = getFullZonesForBarangay(bhwBarangay, barangays);
  const existingChild = editingId ? childrenList.find((c) => c.id === editingId) : undefined;

  const [parentName, setParentName] = useState(existingChild?.parentName || '');
  const [zone, setZone] = useState(existingChild?.zone || '');
  const [childName, setChildName] = useState(existingChild?.name || '');
  const [birthDate, setBirthDate] = useState(existingChild?.birthDate || '');
  const [gender, setGender] = useState<'Male' | 'Female'>(existingChild?.sex || 'Male');
  const [weightKg, setWeightKg] = useState(existingChild?.weightKg ? String(existingChild.weightKg) : '');
  const [heightCm, setHeightCm] = useState(existingChild?.heightCm ? String(existingChild.heightCm) : '');
  const [muacCm, setMuacCm] = useState(existingChild?.muacCm ? String(existingChild.muacCm) : '');
  const [dewormingStatus, setDewormingStatus] = useState(existingChild?.dewormingStatus || 'Up to Date');
  const [dewormingDate, setDewormingDate] = useState(existingChild?.dewormingDate || '');
  const [nutritionStatus, setNutritionStatus] = useState<ChildNutritionStatus | ''>('');
  const [statusManuallySet, setStatusManuallySet] = useState(false);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  const today = new Date().toISOString().split('T')[0];
  const computedAgeMonths = computeAgeInMonths(birthDate, today);

  useEffect(() => {
    const w = parseFloat(weightKg);
    const h = parseFloat(heightCm);
    if (w > 0 && h > 0 && computedAgeMonths !== null && !statusManuallySet) {
      const assessed = evaluateWhoAnthropometry({
        ageMonths: computedAgeMonths,
        sex: gender,
        heightCm: h,
        weightKg: w,
        muacCm: parseFloat(muacCm) || undefined,
      });
      setNutritionStatus(assessed.overallStatus);
    }
  }, [weightKg, heightCm, computedAgeMonths, gender, muacCm, statusManuallySet]);

  const muacVal = parseFloat(muacCm);
  const muacBadge =
    !muacVal || isNaN(muacVal)
      ? null
      : muacVal < 11.5
      ? { label: 'Red (< 11.5 cm · Severe Acute)', cls: 'badge-red' }
      : muacVal < 12.5
      ? { label: 'Yellow (11.5–12.4 cm · Moderate)', cls: 'badge-amber' }
      : { label: 'Green (≥ 12.5 cm · Normal)', cls: 'badge-green' };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = parseFloat(weightKg);
    const h = parseFloat(heightCm);
    const m = parseFloat(muacCm);
    const recordDate = new Date().toISOString().split('T')[0];

    const validation = validateChildRecordInput(
      {
        parentName,
        zone,
        childName,
        birthDate,
        recordDate,
        weightKg: w,
        heightCm: h,
        muacCm: isNaN(m) ? undefined : m,
      },
      childrenList,
      existingChild?.id
    );

    setErrors(validation.errors);
    setWarnings(validation.warnings);
    if (!validation.valid) return;

    const ageMonths = computeAgeInMonths(birthDate, recordDate) ?? 0;
    const assessed = evaluateWhoAnthropometry({
      ageMonths,
      sex: gender,
      heightCm: h,
      weightKg: w,
      muacCm: isNaN(m) ? undefined : m,
    });

    const finalStatus: ChildNutritionStatus = nutritionStatus || assessed.overallStatus;
    const newGrowthEntry = {
      id: `gr-${Date.now()}`,
      recordDate,
      ageMonths,
      weightKg: w,
      heightCm: h,
      muacCm: isNaN(m) ? undefined : m,
      statusNote: finalStatus,
      recordedBy: currentUser?.name || 'Nurse Ana Reyes',
    };

    const matchedParentUser = users.find(
      (u) =>
        u.role === 'parent' &&
        sameBarangay(u.barangay, bhwBarangay) &&
        u.name.trim().toLowerCase() === parentName.trim().toLowerCase()
    );
    const record: Child = {
      id: existingChild?.id || `ch-${Date.now()}`,
      name: childName.trim(),
      birthDate,
      ageMonths,
      ageUnit: 'Months',
      sex: gender,
      parentUserId: existingChild?.parentUserId || matchedParentUser?.id,
      parentName: parentName.trim(),
      parentPhone: existingChild?.parentPhone || '',
      barangay: bhwBarangay,
      zone,
      heightCm: h,
      weightKg: w,
      muacCm: isNaN(m) ? existingChild?.muacCm || 12.5 : m,
      muacMm: isNaN(m) ? existingChild?.muacMm || 125 : Math.round(m * 10),
      status: finalStatus,
      hfaStatus: assessed.hfaStatus,
      wfaStatus: assessed.wfaStatus,
      muacStatus: assessed.muacStatus,
      dewormingStatus,
      dewormingDate: dewormingDate || existingChild?.dewormingDate || '',
      improved:
        finalStatus === 'Improved' ||
        ((existingChild?.status === 'At Risk' ||
          existingChild?.status === 'Underweight' ||
          existingChild?.status === 'Wasted') &&
          finalStatus === 'Normal'),
      submittedBy: currentUser?.name || 'Nurse Ana Reyes',
      lastAssessed: recordDate,
      notes: notes.trim() || existingChild?.notes || '',
      growthRecords: [newGrowthEntry, ...(existingChild?.growthRecords || [])],
      assignedModules: existingChild?.assignedModules || ['mod-malnutrition', 'mod-feeding', 'mod-meals'],
      completedModules: existingChild?.completedModules || [],
    };

    await saveChildRecord(record, !existingChild);
    router.push('/bhw/records/');
  };

  return (
    <MobileShell role="chw">
      <Link
        href={existingChild ? `/bhw/records/detail/?id=${encodeURIComponent(existingChild.id)}` : '/bhw/records/'}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 13.5,
          fontWeight: 600,
          color: '#1B5E3F',
          width: 'fit-content',
        }}
      >
        <ChevronLeft size={16} /> Back
      </Link>

      <div>
        <div className="eyebrow">HEALTH WORKER RECORD</div>
        <h1 className="page-title">
          {existingChild ? `Update ${existingChild.name}` : 'New child record'}
        </h1>
        <p className="page-subtitle">Measure the child&apos;s current weight and height before saving. Age is computed automatically from Date of birth.</p>
      </div>

      <form onSubmit={handleSubmit} className="desktop-form-wrap card card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Parent/Guardian Section */}
        <div>
          <h2 className="font-display" style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>
            Parent/Guardian
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field-group">
              <label className="field-label">
                Full name <span className="req">*</span>
              </label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Maria Santos"
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label">
                {bhwBarangay} zone <span className="req">*</span>
              </label>
              <select
                className="select"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                required
              >
                <option value="">Select a zone</option>
                {availableZones.map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
              <span className="field-hint">Assigned barangay: {bhwBarangay}</span>
            </div>
          </div>
        </div>

        {/* Child Measurements Section */}
        <div>
          <h2 className="font-display" style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>
            Child measurements
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field-group">
              <label className="field-label">
                Child name <span className="req">*</span>
              </label>
              <input
                type="text"
                className="input"
                placeholder="Child's full name"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field-group">
                <label className="field-label">
                  Date of birth <span className="req">*</span>
                </label>
                <input
                  type="date"
                  className="input"
                  max={today}
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  required
                />
                {!birthDate && existingChild && (
                  <span className="field-hint" style={{ color: '#C47A16' }}>
                    Please set Date of birth as baseline data.
                  </span>
                )}
              </div>
              <div className="field-group">
                <label className="field-label">Age on record (auto-computed)</label>
                <div
                  className="input"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: '#F4F7F5',
                    color: computedAgeMonths !== null ? '#17231C' : '#6C7D73',
                    fontWeight: computedAgeMonths !== null ? 600 : 400,
                  }}
                >
                  {computedAgeMonths !== null ? formatAgeMonths(computedAgeMonths) : 'Enter date of birth'}
                </div>
                <span className="field-hint">Computed dynamically on {today}</span>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">Gender</label>
              <select
                className="select"
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female')}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">
                Weight (kg) <span className="req">*</span>
              </label>
              <input
                type="number"
                step="0.1"
                className="input"
                placeholder="e.g. 8.5"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label">
                Height (cm) <span className="req">*</span>
              </label>
              <input
                type="number"
                step="0.1"
                className="input"
                placeholder="e.g. 72.0"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label">MUAC (cm)</label>
              <input
                type="number"
                step="0.1"
                className="input"
                placeholder="e.g. 12.5"
                value={muacCm}
                onChange={(e) => setMuacCm(e.target.value)}
              />
              {muacBadge && (
                <div style={{ marginTop: 4 }}>
                  <span className={`badge ${muacBadge.cls}`}>{muacBadge.label}</span>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field-group">
                <label className="field-label">Deworming status</label>
                <select
                  className="select"
                  value={dewormingStatus}
                  onChange={(e) => setDewormingStatus(e.target.value)}
                >
                  <option value="Up to Date">Up to Date</option>
                  <option value="Due for Deworming">Due for Deworming</option>
                  <option value="Not Yet Dewormed">Not Yet Dewormed</option>
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Deworming date</label>
                <input
                  type="date"
                  className="input"
                  value={dewormingDate}
                  onChange={(e) => setDewormingDate(e.target.value)}
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">
                Nutrition status <span className="req">*</span>
              </label>
              <select
                className="select"
                value={nutritionStatus}
                onChange={(e) => {
                  setStatusManuallySet(true);
                  setNutritionStatus(e.target.value as ChildNutritionStatus);
                }}
                required
              >
                <option value="">Select status</option>
                <option value="Normal">Normal</option>
                <option value="At Risk">At risk</option>
                <option value="Underweight">Underweight</option>
                <option value="Wasted">Wasted</option>
                <option value="Improved">Improved</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">Notes / Observations</label>
              <textarea
                className="textarea"
                placeholder="Feeding challenges, household concerns, or follow-up needed"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        {errors.length > 0 && (
          <div className="callout-red" style={{ fontSize: 13 }}>
            <ul style={{ paddingLeft: 18 }}>
              {errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {warnings.length > 0 && (
          <div className="callout-warm" style={{ fontSize: 13 }}>
            {warnings.join(' ')}
          </div>
        )}

        {/* Visible to the Administrator Notice */}
        <div className="callout-mint">
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>Visible to the Administrator</div>
          <p style={{ fontSize: 12.5, marginTop: 2 }}>
            Saving shares the record with the Administrator. No separate submission is required.
          </p>
        </div>

        <button type="submit" className="btn btn-primary btn-full">
          Save record
        </button>
      </form>
    </MobileShell>
  );
}

export default function BhwNewRecordPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32, textAlign: 'center' }}>Loading form...</div>}>
      <NewChildRecordInner />
    </Suspense>
  );
}
