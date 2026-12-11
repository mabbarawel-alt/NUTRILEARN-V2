'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Plus, Search } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { normalizeBarangayName, sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { getDynamicAgeMonths } from '@/lib/whoCalculator';

export default function BhwChildRecordsPage() {
  const { currentUser, childrenList } = useNutri();
  const [search, setSearch] = useState('');
  const [caseView, setCaseView] = useState<'Active' | 'Recovered' | 'Moved Out'>('Active');
  const [filter, setFilter] = useState<'All' | 'Normal' | 'At Risk' | 'Underweight' | 'Wasted'>('All');

  const bhwBarangay = normalizeBarangayName(currentUser?.barangay);
  const scopedChildren = childrenList.filter((c) => sameBarangay(c.barangay, bhwBarangay));
  const activeCount = scopedChildren.filter((c) => (c.caseStatus || 'Active') === 'Active').length;
  const recoveredCount = scopedChildren.filter((c) => c.caseStatus === 'Recovered').length;
  const movedOutCount = scopedChildren.filter((c) => c.caseStatus === 'Moved Out').length;

  const filtered = scopedChildren.filter((c) => {
    const lifecycle = c.caseStatus || 'Active';
    if (lifecycle !== caseView) return false;
    if (filter !== 'All' && c.status !== filter) return false;
    if (filter !== 'All' && c.status !== filter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.parentName.toLowerCase().includes(q) ||
        c.zone.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <MobileShell role="chw">
      <div className="desktop-row-header">
        <div>
          <h1 className="page-title">Child records</h1>
          <p className="page-subtitle">
            {activeCount} active in {bhwBarangay}. Graduated and relocated records stay saved for reporting.
          </p>
        </div>

        <Link href="/bhw/records/new/" className="btn btn-primary">
          <Plus size={17} /> New record
        </Link>
      </div>

      {/* Case Lifecycle Tabs */}
      <div className="pill-tabs">
        <button
          type="button"
          className={`pill-tab ${caseView === 'Active' ? 'active' : ''}`}
          onClick={() => setCaseView('Active')}
        >
          Active ({activeCount})
        </button>
        <button
          type="button"
          className={`pill-tab ${caseView === 'Recovered' ? 'active' : ''}`}
          onClick={() => setCaseView('Recovered')}
        >
          Recovered ({recoveredCount})
        </button>
        <button
          type="button"
          className={`pill-tab ${caseView === 'Moved Out' ? 'active' : ''}`}
          onClick={() => setCaseView('Moved Out')}
        >
          Moved Out ({movedOutCount})
        </button>
      </div>

      {/* Search */}
      <div style={{ position: 'relative' }}>
        <Search
          size={16}
          color="#6C7D73"
          style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
        />
        <input
          type="text"
          className="input"
          style={{ paddingLeft: 38 }}
          placeholder="Search by name or zone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Filter Pills */}
      <div className="pill-tabs">
        {(['All', 'Normal', 'At Risk', 'Underweight', 'Wasted'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`pill-tab ${filter === tab ? 'active' : ''}`}
            onClick={() => setFilter(tab)}
          >
            {tab === 'At Risk' ? 'At risk' : tab}
          </button>
        ))}
      </div>

      <div className="desktop-grid-2">
        {filtered.map((child) => {
          const initials = child.name
            .split(' ')
            .map((w) => w[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();
          const badgeClass =
            child.status === 'Normal' || child.status === 'Improved'
              ? 'badge-green'
              : child.status === 'Wasted'
              ? 'badge-red'
              : 'badge-amber';
          const shortZone = child.zone.split(',')[0].trim();
          const dynAge = getDynamicAgeMonths(child);
          const ageLabel =
            dynAge >= 24
              ? `${Math.floor(dynAge / 12)} years`
              : dynAge === 12
              ? '1 year'
              : `${dynAge} months`;
          const dateLabel = child.lastAssessed
            ? new Date(child.lastAssessed + 'T00:00:00').toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })
            : 'Aug 20';

          return (
            <div key={child.id} className="card card-pad">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '9999px',
                      background: '#F0F4F1',
                      color: '#1B5E3F',
                      fontWeight: 700,
                      fontSize: 12.5,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {initials}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{child.name}</div>
                    <div style={{ fontSize: 12, color: '#6C7D73' }}>
                      {child.parentName} · {shortZone} · {ageLabel}
                    </div>
                  </div>
                </div>
                <span className={`badge ${badgeClass}`}>{child.status}</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 12,
                  paddingTop: 10,
                  borderTop: '1px solid #EEF3EF',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {child.weightKg ? `${child.weightKg.toFixed(1)} kg` : 'Not weighed'}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#6C7D73' }}>{dateLabel}</div>
                </div>
                <Link
                  href={`/bhw/records/detail/?id=${encodeURIComponent(child.id)}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#17231C',
                  }}
                >
                  View record <ChevronRight size={14} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </MobileShell>
  );
}
