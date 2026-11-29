'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Plus, Search, ShieldCheck } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';

export default function AdminUsersPage() {
  const { currentUser, users, toggleUserStatus, resetUserPassword } = useNutri();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | 'parent' | 'chw' | 'mho'>('All');

  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin);

  const filtered = users.filter((u) => {
    if (roleFilter !== 'All' && u.role !== roleFilter) return false;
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title" style={{ fontSize: 30 }}>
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: 420 }}>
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

      {/* Users Table */}
      <div className="card" style={{ overflow: 'hidden' }}>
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
    </AdminShell>
  );
}
