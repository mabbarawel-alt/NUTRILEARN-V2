'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ChevronLeft, Plus, Users } from 'lucide-react';
import { NutriLogo } from '@/components/NutriLogo';
import { getBarangayZoneCount, getFullZonesForBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { computeAgeInMonths, formatAgeMonths } from '@/lib/whoCalculator';

interface ChildFormEntry {
  fullName: string;
  gender: 'Male' | 'Female' | '';
  birthDate: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const { barangays, registerAccount } = useNutri();

  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState('');
  const [barangay, setBarangay] = useState(barangays[0]?.name || 'Barangay Manguring');
  const [zone, setZone] = useState('');
  const [email, setEmail] = useState('');
  const [relationship, setRelationship] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [children, setChildren] = useState<ChildFormEntry[]>([
    { fullName: '', gender: '', birthDate: '' },
  ]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim() || !barangay || !zone || !email.trim() || !relationship) {
      setError('Please complete all required account fields.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setStep(2);
  };

  const updateChild = (idx: number, patch: Partial<ChildFormEntry>) => {
    setChildren((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const addAnotherChild = () => {
    setChildren((prev) => [
      ...prev,
      { fullName: '', gender: '', birthDate: '' },
    ]);
  };

  const removeChild = (idx: number) => {
    if (children.length <= 1) return;
    setChildren((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const validChildren = children.filter((c) => c.fullName.trim());
    if (validChildren.length === 0) {
      setError('Please enter at least one child’s full name.');
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const computedEntries: Array<{ c: ChildFormEntry; months: number }> = [];
    for (const c of validChildren) {
      if (!c.birthDate) {
        setError('Date of birth is required for each child.');
        return;
      }
      if (c.birthDate > today) {
        setError('Date of birth cannot be in the future.');
        return;
      }
      const computedMonths = computeAgeInMonths(c.birthDate, today);
      if (computedMonths === null || computedMonths < 0 || computedMonths > 72 || !c.gender) {
        setError('Please enter a valid Date of birth (0–72 months old) and gender for each child.');
        return;
      }
      computedEntries.push({ c, months: computedMonths });
    }

    setSubmitting(true);
    const res = await registerAccount({
      role: 'parent',
      fullName,
      barangay,
      zone,
      email,
      relationship,
      password,
      children: computedEntries.map(({ c, months }) => ({
        fullName: c.fullName,
        birthDate: c.birthDate,
        age: months,
        ageUnit: 'Months',
        gender: (c.gender || 'Male') as 'Male' | 'Female',
      })),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Could not create account.');
      return;
    }
    router.push('/parent/');
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#F5F7F5',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '32px 16px',
      }}
    >
      <div style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column' }}>
        <div style={{ marginBottom: 18 }}>
          <NutriLogo size="sm" />
        </div>

        {step === 1 ? (
          <Link
            href="/login/?role=parent"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 13.5,
              fontWeight: 600,
              color: '#1B5E3F',
              marginBottom: 14,
              width: 'fit-content',
            }}
          >
            <ChevronLeft size={16} /> Back
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setStep(1)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 13.5,
              fontWeight: 600,
              color: '#1B5E3F',
              marginBottom: 14,
              border: 'none',
              background: 'transparent',
              width: 'fit-content',
            }}
          >
            <ChevronLeft size={16} /> Back
          </button>
        )}

        <div className="eyebrow" style={{ color: '#1B5E3F', marginBottom: 6 }}>
          CREATING ACCOUNT AS PARENT / GUARDIAN
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
          <h1 className="page-title" style={{ fontSize: 28 }}>
            {step === 1 ? 'Your details' : 'Your children'}
          </h1>
          <span className="badge badge-green">
            <Users size={13} /> Parent / Guardian
          </span>
        </div>

        <p className="page-subtitle" style={{ marginBottom: 14 }}>
          {step === 1
            ? 'Create your Parent/Guardian NutriLearn account.'
            : "A Health Worker will measure and record your child's height and weight."}
        </p>

        <div className="eyebrow" style={{ color: '#1B5E3F', marginBottom: 6 }}>
          {step === 1 ? 'STEP 1 OF 2 · ACCOUNT DETAILS' : 'STEP 2 OF 2 · CHILD INFORMATION'}
        </div>
        <div className="progress-track" style={{ marginBottom: 20 }}>
          <div className="progress-fill" style={{ width: step === 1 ? '50%' : '100%' }} />
        </div>

        {step === 1 ? (
          <form onSubmit={handleNextStep} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field-group">
              <label className="field-label">
                Full name <span className="req">*</span>
              </label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Maria Santos"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label">
                Barangay <span className="req">*</span>
              </label>
              <select
                className="select"
                value={barangay}
                onChange={(e) => {
                  setBarangay(e.target.value);
                  setZone('');
                }}
                required
              >
                {barangays.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">
                Zone <span className="req">*</span>
              </label>
              <select
                className="select"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                required
              >
                <option value="">Select a location</option>
                {getFullZonesForBarangay(barangay, barangays).map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
              <span className="field-hint">
                Zones 1–{getBarangayZoneCount(barangay, barangays)}, {barangay}
              </span>
            </div>

            <div className="field-group">
              <label className="field-label">
                Email address <span className="req">*</span>
              </label>
              <input
                type="email"
                className="input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label">
                Relationship to child <span className="req">*</span>
              </label>
              <select
                className="select"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                required
              >
                <option value="">Select your relationship</option>
                <option value="Mother">Mother</option>
                <option value="Father">Father</option>
                <option value="Grandmother">Grandmother</option>
                <option value="Guardian">Guardian</option>
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field-group">
                <label className="field-label">
                  Password <span className="req">*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPass ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: 52 }}
                    placeholder="6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      color: '#1B5E3F',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {showPass ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">
                  Confirm password <span className="req">*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: 52 }}
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((s) => !s)}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      color: '#1B5E3F',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {showConfirm ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
            </div>

            {error && <div className="callout-red" style={{ fontSize: 13 }}>{error}</div>}

            <button type="submit" className="btn btn-primary btn-full" style={{ marginTop: 6 }}>
              Next: Add children <ArrowRight size={16} />
            </button>
          </form>
        ) : (
          <form onSubmit={handleCreateAccount} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {children.map((child, idx) => (
              <div key={idx} className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>Child {idx + 1}</span>
                  {children.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeChild(idx)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#C53030',
                        fontSize: 12.5,
                        fontWeight: 600,
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="field-group">
                  <label className="field-label">
                    Child&apos;s full name <span className="req">*</span>
                  </label>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Liam Santos"
                    value={child.fullName}
                    onChange={(e) => updateChild(idx, { fullName: e.target.value })}
                    required
                  />
                </div>

                <div className="field-group">
                  <label className="field-label">
                    Date of birth <span className="req">*</span>
                  </label>
                  <input
                    type="date"
                    className="input"
                    max={new Date().toISOString().split('T')[0]}
                    value={child.birthDate}
                    onChange={(e) => updateChild(idx, { birthDate: e.target.value })}
                    required
                  />
                  <span className="field-hint">Baseline data used to compute child age automatically</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="field-group">
                    <label className="field-label">Computed age</label>
                    <div
                      className="input"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        background: '#F4F7F5',
                        color: child.birthDate ? '#17231C' : '#6C7D73',
                        fontWeight: child.birthDate ? 600 : 400,
                      }}
                    >
                      {(() => {
                        const computed = computeAgeInMonths(child.birthDate);
                        return computed !== null ? formatAgeMonths(computed) : 'Select date of birth';
                      })()}
                    </div>
                  </div>
                  <div className="field-group">
                    <label className="field-label">
                      Gender <span className="req">*</span>
                    </label>
                    <select
                      className="select"
                      value={child.gender}
                      onChange={(e) => updateChild(idx, { gender: e.target.value as 'Male' | 'Female' })}
                      required
                    >
                      <option value="">Select</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addAnotherChild}
              className="btn btn-outline btn-full"
            >
              <Plus size={16} /> Add another child
            </button>

            {error && <div className="callout-red" style={{ fontSize: 13 }}>{error}</div>}

            <button type="submit" disabled={submitting} className="btn btn-primary btn-full">
              {submitting ? 'Creating account...' : 'Create Parent account'}
            </button>
          </form>
        )}

        <div style={{ textAlign: 'center', marginTop: 18 }}>
          <Link href="/login/?role=parent" style={{ fontSize: 13.5, fontWeight: 600, color: '#1B5E3F' }}>
            Already have an account? Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
