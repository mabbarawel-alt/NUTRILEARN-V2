'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { User } from '@/lib/types';

export default function AdminUsersPage() {
  const { currentUser, users, barangays, toggleUserStatus, resetUserPassword, deleteUserAccount } = useNutri();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | 'parent' | 'chw' | 'mho'>('All');
  const [barangayFilter, setBarangayFilter] = useState('ALL');
  const [confirmRemove, setConfirmRemove] = useState<User | null>(null);

  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin);

  const filtered = users.filter((u) => {
    if (roleFilter !== 'All' && u.role !== roleFilter) return false;
    if (barangayFilter !== 'ALL' && u.role !== 'mho' && !sameBarangay(u.barangay, barangayFilter)) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.location.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <AdminShell>
      <div className="desktop-row-header">
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title">
            User management
          </h1>
          <p className="page-subtitle">
            Manage Health Worker, Parent/Guardian, and Co-Administrator accounts across NutriLearn.
          </p>
        </div>

        <Link href="/admin/users/new/" className="btn btn-primary">
          <Plus size={16} /> Add user
        </Link>
      </div>

      {!isSuperAdmin && (
        <div className="callout-mint" style={{ fontSize: 13 }}>
          Signed in as Co-Administrator. Only the Super Admin can create or modify Administrator accounts.
        </div>
      )}

      {/* Search + Filter Pills */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 0, width: '100%', maxWidth: 420 }}>
          <Search
            size={16}
            color="#6C7D73"
            style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            className="input"
            style={{ paddingLeft: 38 }}
            placeholder="Search users..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="select"
          aria-label="Filter by barangay"
          value={barangayFilter}
          onChange={(e) => setBarangayFilter(e.target.value)}
          style={{ width: 'auto', minWidth: 185 }}
        >
          <option value="ALL">All Barangays</option>
          {barangays.map((b) => (
            <option key={b.id} value={b.name}>{b.name}</option>
          ))}
        </select>

        <div className="pill-tabs">
          <button
            type="button"
            className={`pill-tab ${roleFilter === 'All' ? 'active' : ''}`}
            onClick={() => setRoleFilter('All')}
          >
            All
          </button>
          <button
            type="button"
            className={`pill-tab ${roleFilter === 'parent' ? 'active' : ''}`}
            onClick={() => setRoleFilter('parent')}
          >
            Parent/Guardian
          </button>
          <button
            type="button"
            className={`pill-tab ${roleFilter === 'chw' ? 'active' : ''}`}
            onClick={() => setRoleFilter('chw')}
          >
            Health Worker
          </button>
          <button
            type="button"
            className={`pill-tab ${roleFilter === 'mho' ? 'active' : ''}`}
            onClick={() => setRoleFilter('mho')}
          >
            Administrator
          </button>
        </div>
      </div>

      {/* Users Table (Desktop) */}
      <div className="card desktop-only-block" style={{ overflow: 'hidden' }}>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Location</th>
                <th>Status</th>
                <th>Last login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((user) => {
                const isHealthWorker = user.role === 'chw';
                const isAdmin = user.role === 'mho';
                const isActive = user.status === 'Active';
                const canManageTarget = !isAdmin || isSuperAdmin;
                const canRemoveTarget = canManageTarget && !user.isSuperAdmin && user.id !== currentUser?.id;

                return (
                  <tr key={user.id}>
                    <td>
                      <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span>{user.name}</span>
                        {user.isSuperAdmin && (
                          <span className="badge" style={{ background: '#1B5E3F', color: '#FFFFFF', fontSize: 11 }}>
                            <ShieldCheck size={11} /> Super Admin
                          </span>
                        )}
                        {user.mustChangePassword && (
                          <span className="badge badge-amber" style={{ fontSize: 11 }}>
                            Temp PW
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: '#6C7D73' }}>{user.email}</div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          isAdmin
                            ? 'badge-neutral'
                            : isHealthWorker
                            ? 'badge-green'
                            : 'badge-amber'
                        }`}
                      >
                        {isAdmin
                          ? user.isSuperAdmin
                            ? 'Super Admin'
                            : 'Co-Admin'
                          : isHealthWorker
                          ? 'Health Worker'
                          : 'Parent/Guardian'}
                      </span>
                    </td>
                    <td>{user.location}</td>
                    <td>
                      <span className={`badge ${isActive ? 'badge-green' : 'badge-neutral'}`}>
                        {user.status}
                      </span>
                    </td>
                    <td style={{ color: '#6C7D73' }}>{user.lastLogin}</td>
                    <td>
                      {canManageTarget ? (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <Link
                            href={`/admin/users/edit/?id=${encodeURIComponent(user.id)}`}
                            className="btn btn-outline btn-sm"
                          >
                            Edit
                          </Link>
                          {!user.isSuperAdmin && (
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              onClick={() => toggleUserStatus(user.id)}
                            >
                              {isActive ? 'Deactivate' : 'Reactivate'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => resetUserPassword(user.id)}
                            title="Reset to temporary password Temp1234!"
                          >
                            Reset PW
                          </button>
                          {canRemoveTarget && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ color: '#C53030', borderColor: '#F6C5C5' }}
                              onClick={() => setConfirmRemove(user)}
                              title="Remove user account"
                            >
                              <Trash2 size={13} /> Remove
                            </button>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: '#6C7D73' }}>Super Admin only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Users Cards (Mobile) */}
      <div className="mobile-only-stack">
        {filtered.map((user) => {
          const isHealthWorker = user.role === 'chw';
          const isAdmin = user.role === 'mho';
          const isActive = user.status === 'Active';
          const canManageTarget = !isAdmin || isSuperAdmin;
          const canRemoveTarget = canManageTarget && !user.isSuperAdmin && user.id !== currentUser?.id;
          const roleLabel = isAdmin
            ? user.isSuperAdmin
              ? 'Super Admin'
              : 'Co-Admin'
            : isHealthWorker
            ? 'Health Worker'
            : 'Parent/Guardian';

          return (
            <div key={user.id} className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span>{user.name}</span>
                    {user.isSuperAdmin && (
                      <span className="badge" style={{ background: '#1B5E3F', color: '#FFFFFF', fontSize: 11 }}>
                        <ShieldCheck size={11} /> Super Admin
                      </span>
                    )}
                    {user.mustChangePassword && (
                      <span className="badge badge-amber" style={{ fontSize: 11 }}>
                        Temp PW
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: '#6C7D73', wordBreak: 'break-word', marginTop: 2 }}>
                    {user.email}
                  </div>
                </div>
                <span className={`badge ${isActive ? 'badge-green' : 'badge-neutral'}`}>{user.status}</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, color: '#4E5F55' }}>
                <span
                  className={`badge ${
                    isAdmin ? 'badge-neutral' : isHealthWorker ? 'badge-green' : 'badge-amber'
                  }`}
                >
                  {roleLabel}
                </span>
                <span>{user.location}</span>
                <span style={{ color: '#6C7D73' }}>· Last login: {user.lastLogin}</span>
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid #EEF3EF' }}>
                {canManageTarget ? (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <Link
                      href={`/admin/users/edit/?id=${encodeURIComponent(user.id)}`}
                      className="btn btn-outline btn-sm"
                    >
                      Edit
                    </Link>
                    {!user.isSuperAdmin && (
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => toggleUserStatus(user.id)}
                      >
                        {isActive ? 'Deactivate' : 'Reactivate'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => resetUserPassword(user.id)}
                      title="Reset to temporary password Temp1234!"
                    >
                      Reset PW
                    </button>
                    {canRemoveTarget && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ color: '#C53030', borderColor: '#F6C5C5' }}
                        onClick={() => setConfirmRemove(user)}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                  </div>
                ) : (
                  <span style={{ fontSize: 12, color: '#6C7D73' }}>Super Admin only</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {confirmRemove && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="remove-user-title">
          <div className="modal-panel">
            <h2 id="remove-user-title" className="font-display" style={{ fontSize: 19, fontWeight: 700, color: '#17231C' }}>
              Remove user account?
            </h2>
            <p style={{ fontSize: 13.5, color: '#4E5F55', marginTop: 8 }}>
              You are about to permanently remove <strong>{confirmRemove.name}</strong> ({confirmRemove.email}) from User Management.
            </p>
            <p style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 6 }}>
              This user will no longer be able to sign in. Existing child nutrition records will remain intact.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setConfirmRemove(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ background: '#C53030', color: '#FFFFFF', borderColor: '#C53030' }}
                onClick={async () => {
                  const targetId = confirmRemove.id;
                  setConfirmRemove(null);
                  await deleteUserAccount(targetId);
                }}
              >
                <Trash2 size={14} /> Remove account
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
