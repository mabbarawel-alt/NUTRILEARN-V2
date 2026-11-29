'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';
import { UserRole } from '@/lib/types';

export default function AdminNewUserPage() {
  const router = useRouter();
  const { currentUser, saveUserAccount } = useNutri();
  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('chw');
  const [zone, setZone] = useState('Zone 1');
  const [password, setPassword] = useState('Temp1234!');

  const generateTempPassword = () => {
    const code = Math.floor(1000 + Math.random() * 9000);
    setPassword(`Nutri-${code}!`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || password.length < 6) return;
    await saveUserAccount(
      {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        zone: role === 'mho' ? 'All Zones' : zone,
        location:
          role === 'mho'
            ? 'Barangay Manguring Health Office'
            : `${zone}, Barangay Manguring`,
        password,
      },
      true
    );
    router.push('/admin/users/');
  };

  return (
    <AdminShell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title" style={{ fontSize: 30 }}>
            Add user
          </h1>
          <p className="page-subtitle">
            Provision a Health Worker{isSuperAdmin ? ' or Co-Administrator' : ''} account and issue a temporary password.
          </p>
        </div>

        <Link href="/admin/users/" className="btn btn-outline btn-sm">
          <ArrowLeft size={14} /> Back
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="card card-pad-lg" style={{ maxWidth: 540, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field-group">
          <label className="field-label">
            Full name <span className="req">*</span>
          </label>
          <input
            type="text"
            className="input"
            placeholder="Enter their full name"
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
            placeholder="name@nutrilearn.ph"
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
            onChange={(e) => setRole(e.target.value as UserRole)}
          >
            <option value="chw">Health Worker</option>
            <option value="parent">Parent/Guardian</option>
            {isSuperAdmin && <option value="mho">Administrator (Co-Admin)</option>}
          </select>
          {!isSuperAdmin && (
            <span className="field-hint">Only the Super Admin can create Co-Administrator accounts.</span>
          )}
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

        <div className="field-group">
          <label className="field-label">
            Temporary password <span className="req">*</span>
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              className="input"
              value={password}
              minLength={6}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="btn btn-outline"
              onClick={generateTempPassword}
              style={{ flexShrink: 0 }}
            >
              <RefreshCw size={15} /> Generate
            </button>
          </div>
          {(role === 'chw' || role === 'mho') && (
            <span className="field-hint">
              New {role === 'chw' ? 'Health Worker' : 'Co-Administrator'} accounts are required to set a personal password on their first login.
            </span>
          )}
        </div>

        <div style={{ marginTop: 6 }}>
          <button type="submit" className="btn btn-primary">
            Add user
          </button>
        </div>
      </form>
    </AdminShell>
  );
}
