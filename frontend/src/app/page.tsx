'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, HeartHandshake, ShieldCheck, Users } from 'lucide-react';
import { NutriLogo } from '@/components/NutriLogo';
import { useNutri } from '@/lib/store';
import { UserRole } from '@/lib/types';

export default function RoleGatewayPage() {
  const router = useRouter();
  const { hydrated, currentUser, canInstallPwa, installPwa } = useNutri();
  const [selectedRole, setSelectedRole] = useState<UserRole>('parent');

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    if (currentUser.mustChangePassword) {
      router.replace('/change-password/');
      return;
    }
    if (currentUser.role === 'parent') router.replace('/parent/');
    else if (currentUser.role === 'chw') router.replace('/bhw/');
    else if (currentUser.role === 'mho') router.replace('/admin/');
  }, [hydrated, currentUser, router]);

  const roles: Array<{ id: UserRole; label: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'parent', label: 'Parent', icon: Users },
    { id: 'chw', label: 'Health Worker', icon: HeartHandshake },
    { id: 'mho', label: 'Administrator', icon: ShieldCheck },
  ];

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
      <div
        style={{
          width: '100%',
          maxWidth: 400,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ marginBottom: 30, display: 'flex', justifyContent: 'center' }}>
          <NutriLogo variant="stacked" size="lg" />
        </div>

        <h1 className="page-title" style={{ fontSize: 28 }}>
          Welcome back
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 22 }}>
          Choose your role to continue.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {roles.map((r) => {
            const Icon = r.icon;
            const active = selectedRole === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRole(r.id)}
                style={{
                  width: '100%',
                  minHeight: 54,
                  padding: '12px 16px',
                  borderRadius: 12,
                  border: active ? '1.5px solid #1B5E3F' : '1px solid #D6E0DA',
                  background: active ? '#E6F4EC' : '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  transition: 'all 0.15s ease',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 12,
                    fontSize: 15,
                    fontWeight: 600,
                    color: '#17231C',
                  }}
                >
                  <span style={{ color: active ? '#1B5E3F' : '#5E7065', display: 'inline-flex' }}>
                    <Icon size={19} />
                  </span>
                  {r.label}
                </span>

                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: '9999px',
                    border: active ? '1.5px solid #1B5E3F' : '1.5px solid #B5C4BB',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#FFFFFF',
                  }}
                >
                  {active && (
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: '9999px',
                        background: '#1B5E3F',
                      }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="btn btn-primary btn-full"
          style={{ marginTop: 18 }}
          onClick={() => router.push(`/login/?role=${selectedRole}`)}
        >
          Continue
        </button>

        {selectedRole === 'parent' ? (
          <div style={{ textAlign: 'center', marginTop: 18 }}>
            <Link
              href="/register/"
              style={{ fontSize: 13.5, fontWeight: 600, color: '#1B5E3F' }}
            >
              New to NutriLearn? Create a Parent account
            </Link>
          </div>
        ) : (
          <div
            className="callout-mint"
            style={{ marginTop: 16, fontSize: 12.5, padding: '10px 12px', textAlign: 'center' }}
          >
            {selectedRole === 'chw'
              ? 'Health Worker accounts are created by the Municipal Health Office. Contact your Administrator for login access.'
              : 'Administrator accounts are managed by the Super Admin at the Municipal Health Office.'}
          </div>
        )}

        {canInstallPwa && (
          <div style={{ marginTop: 22, display: 'flex', justifyContent: 'center' }}>
            <button type="button" onClick={installPwa} className="btn btn-soft btn-sm">
              <Download size={14} /> Install NutriLearn App
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
