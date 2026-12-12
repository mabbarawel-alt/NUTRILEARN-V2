'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { NutriLogo } from '@/components/NutriLogo';
import { useNutri } from '@/lib/store';

export default function ChangePasswordPage() {
  const router = useRouter();
  const { hydrated, currentUser, completePasswordChange, signOut } = useNutri();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace('/');
    } else if (!currentUser.mustChangePassword) {
      if (currentUser.role === 'mho') router.replace('/admin/');
      else if (currentUser.role === 'chw') router.replace('/bhw/');
      else router.replace('/parent/');
    }
  }, [hydrated, currentUser, router]);

  if (!hydrated || !currentUser) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F5F7F5' }}>
        <p style={{ fontSize: 13.5, color: '#6C7D73' }}>Loading...</p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    const res = await completePasswordChange(newPassword);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Could not update password.');
      return;
    }
    if (res.role === 'mho') router.push('/admin/');
    else if (res.role === 'chw') router.push('/bhw/');
    else router.push('/parent/');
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
        <div style={{ marginBottom: 24 }}>
          <NutriLogo size="sm" href="/" />
        </div>

        <div className="eyebrow" style={{ color: '#1B5E3F', marginBottom: 6 }}>
          FIRST-TIME LOGIN · SECURITY REQUIRED
        </div>
        <h1 className="page-title" style={{ fontSize: 28 }}>
          Set your new password
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 16 }}>
          Welcome, <strong>{currentUser.name}</strong>. You signed in using a temporary password.
          Create a personal password before accessing your portal.
        </p>

        <div className="callout-mint" style={{ marginBottom: 18, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={16} />
          <span>Signed in as: <strong>{currentUser.displayRole || currentUser.role}</strong> ({currentUser.email})</span>
        </div>

        <form onSubmit={handleSubmit} className="card card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field-group">
            <label className="field-label">
              New password <span className="req">*</span>
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type={showNew ? 'text' : 'password'}
                className="input"
                style={{ paddingRight: 60 }}
                placeholder="Minimum 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowNew((s) => !s)}
                style={{
                  position: 'absolute',
                  right: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#1B5E3F',
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                {showNew ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">
              Confirm new password <span className="req">*</span>
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type={showConfirm ? 'text' : 'password'}
                className="input"
                style={{ paddingRight: 60 }}
                placeholder="Repeat new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirm((s) => !s)}
                style={{
                  position: 'absolute',
                  right: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#1B5E3F',
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                {showConfirm ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {error && <div className="callout-red" style={{ fontSize: 13 }}>{error}</div>}

          <button type="submit" disabled={submitting} className="btn btn-primary btn-full">
            {submitting ? 'Saving password...' : 'Save new password & continue'}
          </button>

          <button
            type="button"
            className="btn btn-outline btn-full"
            onClick={() => {
              signOut();
              router.push('/');
            }}
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
