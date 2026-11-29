'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';
import { UserRole } from '@/lib/types';

function EditUserInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = searchParams.get('id') || '';
  const { currentUser, users, saveUserAccount } = useNutri();
  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin);

  const target = users.find((u) => u.id === userId) || users[0];
  const isRestricted = Boolean(target?.role === 'mho' && !isSuperAdmin);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('chw');
  const [zone, setZone] = useState('Zone 1');

  useEffect(() => {
    if (!target) return;
    setName(target.name);
    setEmail(target.email);
    setRole(target.role);
    setZone(target.zone || target.location.split(',')[0].trim() || 'Zone 1');
  }, [target]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || isRestricted) return;
    await saveUserAccount(
      {
        id: target.id,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        zone: role === 'mho' ? 'All Zones' : zone,
        location:
          role === 'mho'
            ? 'Barangay Manguring Health Office'
            : `${zone}, Barangay Manguring`,
      },
      false
    );
    router.push('/admin/users/');
  };

  return (
    <AdminShell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title" style={{ fontSize: 30 }}>
            Edit user
          </h1>
          <p className="page-subtitle">Set the user&apos;s role and location.</p>
        </div>

        <Link href="/admin/users/" className="btn btn-outline btn-sm">
          <ArrowLeft size={14} /> Back
        </Link>
      </div>

      {isRestricted ? (
        <div className="callout-red" style={{ maxWidth: 540 }}>
          Only the Super Admin can modify Administrator accounts.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card card-pad-lg" style={{ maxWidth: 540, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field-group">
            <label className="field-label">
              Full name <span className="req">*</span>
            </label>
            <input
              type="text"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label">
              Email address <span className="req">*</span>
            </label>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label">
              Role <span className="req">*</span>
            </label>
            <select
              className="select"
              value={role}
              disabled={Boolean(target?.isSuperAdmin)}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="chw">Health Worker</option>
              <option value="parent">Parent/Guardian</option>
              {isSuperAdmin && <option value="mho">Administrator</option>}
            </select>
          </div>

          {role !== 'mho' && (
            <div className="field-group">
              <label className="field-label">
                Manguring zone <span className="req">*</span>
              </label>
              <select
                className="select"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
              >
                {['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5', 'Zone 6'].map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
            </div>
          )}

          <div style={{ marginTop: 6 }}>
            <button type="submit" className="btn btn-primary">
              Save changes
            </button>
          </div>
        </form>
      )}
    </AdminShell>
  );
}

export default function AdminEditUserPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32 }}>Loading user...</div>}>
      <EditUserInner />
    </Suspense>
  );
}
