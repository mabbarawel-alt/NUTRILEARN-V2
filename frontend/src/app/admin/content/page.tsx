'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';

export default function AdminContentPage() {
  const { modules } = useNutri();
  const [filter, setFilter] = useState<'all' | 'published' | 'review' | 'draft' | 'archived'>('all');

  const filtered = modules.filter((m) => (filter === 'all' ? true : m.status === filter));

  return (
    <AdminShell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title" style={{ fontSize: 30 }}>
            Content management
          </h1>
          <p className="page-subtitle">Manage nutrition learning modules aligned with WHO and FNRI guidelines.</p>
        </div>

        <Link href="/admin/content/new/" className="btn btn-primary">
          <Plus size={16} /> New module
        </Link>
      </div>

      {/* Filter Pills */}
      <div className="pill-tabs">
        {([
          { id: 'all', label: 'All' },
          { id: 'published', label: 'Published' },
          { id: 'review', label: 'Review' },
          { id: 'draft', label: 'Draft' },
          { id: 'archived', label: 'Archived' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`pill-tab ${filter === tab.id ? 'active' : ''}`}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Module Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {filtered.map((mod) => {
          const badgeClass =
            mod.status === 'published'
              ? 'badge-green'
              : mod.status === 'review'
              ? 'badge-amber'
              : 'badge-neutral';
          const statusLabel = mod.status.charAt(0).toUpperCase() + mod.status.slice(1);

          return (
            <div
              key={mod.id}
              className="card card-pad-lg"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{mod.title}</div>
                <div style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 2 }}>
                  {mod.version} · {mod.lessonsCount || mod.lessons.length} lessons · Updated {mod.lastUpdated}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={`badge ${badgeClass}`}>{statusLabel}</span>
                <Link
                  href={`/admin/content/edit/?id=${encodeURIComponent(mod.id)}`}
                  className="btn btn-outline btn-sm"
                >
                  Edit
                </Link>
                {mod.status !== 'published' && (
                  <Link
                    href={`/admin/content/publish/?id=${encodeURIComponent(mod.id)}`}
                    className="btn btn-primary btn-sm"
                  >
                    Publish
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Publishing guidance */}
      <div className="callout-mint" style={{ marginTop: 6 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>Publishing guidance</div>
        <p style={{ fontSize: 13, marginTop: 4 }}>
          Review modules against WHO infant and young child feeding guidelines and Philippine FNRI recommendations before publishing.
          <br />
          Published updates appear for enrolled users automatically.
        </p>
      </div>
    </AdminShell>
  );
}
