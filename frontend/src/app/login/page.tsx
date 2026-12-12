'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, ChevronLeft, ChevronUp } from 'lucide-react';
import { NutriLogo } from '@/components/NutriLogo';
import { useNutri } from '@/lib/store';
import { UserRole } from '@/lib/types';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn } = useNutri();

  const rawRole = searchParams.get('role');
  const role: UserRole =
    rawRole === 'chw' || rawRole === 'mho' || rawRole === 'parent' ? rawRole : 'parent';

  const roleBadgeLabel =
    role === 'chw'
      ? 'SIGNING IN AS HEALTH WORKER'
      : role === 'mho'
      ? 'SIGNING IN AS ADMINISTRATOR'
      : 'SIGNING IN AS PARENT';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await signIn(email, password, role);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Unable to sign in.');
      return;
    }
    if (res.user?.mustChangePassword) {
      router.push('/change-password/');
      return;
    }
    if (role === 'parent') router.push('/parent/');
    else if (role === 'chw') router.push('/bhw/');
    else router.push('/admin/');
  };

  const fillDemoAccount = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Password123!');
    setError('');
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
          href="/"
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

        <div className="eyebrow" style={{ color: '#1B5E3F', marginBottom: 4 }}>
          {roleBadgeLabel}
        </div>
        <h1 className="page-title" style={{ fontSize: 28 }}>
          Sign in
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 20 }}>
          Enter your email and password.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field-group">
            <label className="field-label" htmlFor="login-email">
              Email address
            </label>
            <input
              id="login-email"
              type="text"
              className="input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="login-password">
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="input"
                style={{ paddingRight: 64 }}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                style={{
                  position: 'absolute',
                  right: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#1B5E3F',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Link
              href="/reset-password/"
              style={{ fontSize: 13, fontWeight: 600, color: '#1B5E3F' }}
            >
              Forgot password?
            </Link>
          </div>

          {error && (
            <div className="callout-red" style={{ fontSize: 13, padding: '10px 12px' }}>
              {error}
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn btn-primary btn-full">
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        {role === 'parent' ? (
          <div style={{ textAlign: 'center', marginTop: 18 }}>
            <Link href="/register/" style={{ fontSize: 13.5, fontWeight: 600, color: '#1B5E3F' }}>
              New to NutriLearn? Create a Parent account
            </Link>
          </div>
        ) : (
          <div
            className="callout-mint"
            style={{ marginTop: 16, fontSize: 12.5, padding: '10px 12px', textAlign: 'center' }}
          >
            {role === 'chw'
              ? 'Health Worker accounts are created by the Municipal Health Office. Contact your Administrator for login access.'
              : 'Administrator accounts are managed by the Super Admin at the Municipal Health Office.'}
          </div>
        )}

        {/* Prototype verification accounts (Chapter 2.2) */}
        <div className="card" style={{ marginTop: 24, padding: 12 }}>
          <button
            type="button"
            onClick={() => setShowDemo((s) => !s)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              border: 'none',
              background: 'transparent',
              fontSize: 12.5,
              fontWeight: 600,
              color: '#4E5F55',
            }}
          >
            <span>Prototype Test Accounts</span>
            {showDemo ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          {showDemo && (
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {role === 'parent' && (
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => fillDemoAccount('maria.santos@nutrilearn.ph')}
                >
                  Fill Guardian: Maria Santos (maria.santos@nutrilearn.ph)
                </button>
              )}
              {role === 'chw' && (
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => fillDemoAccount('ana.reyes@nutrilearn.ph')}
                >
                  Fill Health Worker: Nurse Ana Reyes (ana.reyes@nutrilearn.ph)
                </button>
              )}
              {role === 'mho' && (
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => fillDemoAccount('mho@nutrilearn.ph')}
                >
                  Fill Admin: Dr. Jose Lim (mho@nutrilearn.ph)
                </button>
              )}
              <p style={{ fontSize: 11.5, color: '#6C7D73', textAlign: 'center' }}>
                Default prototype password: <code>Password123!</code>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '100dvh',
            background: '#F5F7F5',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 32,
          }}
        >
          Loading...
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
