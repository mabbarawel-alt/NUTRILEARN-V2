'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { NutriLogo } from '@/components/NutriLogo';
import { nutriApi } from '@/lib/apiClient';

export default function ResetPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    await nutriApi.directPost('/auth/reset-password', {
      email: email.trim(),
      requestedAt: new Date().toISOString(),
    });
    setLoading(false);
    setSent(true);
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#F5F7F5',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '24px 16px',
      }}
    >
      <div style={{ width: '100%', maxWidth: 400, display: 'flex', flexDirection: 'column' }}>
        <div style={{ marginBottom: 20 }}>
          <NutriLogo size="sm" />
        </div>

        <Link
          href="/login/"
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

        <h1 className="page-title" style={{ fontSize: 28 }}>
          Reset password
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 20 }}>
          Enter the email address for your account.
        </p>

        {sent ? (
          <div className="callout-mint" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Reset link sent</div>
            <p style={{ fontSize: 13.5 }}>
              If an account matches <strong>{email}</strong>, password reset instructions have been sent. You may also contact the Barangay Manguring Health Office for assistance.
            </p>
            <Link href="/login/" className="btn btn-primary btn-full" style={{ marginTop: 6 }}>
              Return to Sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="reset-email">
                Email address
              </label>
              <input
                id="reset-email"
                type="email"
                className="input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary btn-full">
              {loading ? 'Sending...' : 'Send reset link'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
