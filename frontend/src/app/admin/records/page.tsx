'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Download, RotateCcw, Search } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { getDynamicAgeMonths } from '@/lib/whoCalculator';

export default function AdminFieldRecordsPage() {
  const { childrenList, barangays, reactivateChildCase, showToast } = useNutri();
  const [search, setSearch] = useState('');
  const [barangayFilter, setBarangayFilter] = useState('ALL');
  const [caseFilter, setCaseFilter] = useState<'ALL' | 'Active' | 'Recovered' | 'Moved Out'>('ALL');
  const [filter, setFilter] = useState<'All' | 'Normal' | 'At Risk' | 'Underweight' | 'Wasted'>('All');
  const [expandedId, setExpandedId] = useState<string | null>(childrenList[0]?.id || null);

  const scopedByBrgy = childrenList.filter((c) =>
    barangayFilter === 'ALL' ? true : sameBarangay(c.barangay, barangayFilter)
  );
  const total = scopedByBrgy.length;
  const wasted = scopedByBrgy.filter((c) => (c.caseStatus || 'Active') === 'Active' && c.status === 'Wasted').length;
  const atRisk = scopedByBrgy.filter((c) => (c.caseStatus || 'Active') === 'Active' && (c.status === 'At Risk' || c.status === 'Underweight')).length;
  const normal = scopedByBrgy.filter((c) => c.status === 'Normal' || c.status === 'Improved' || c.caseStatus === 'Recovered').length;

  const filtered = scopedByBrgy.filter((c) => {
    const lifecycle = c.caseStatus || 'Active';
    if (caseFilter !== 'ALL' && lifecycle !== caseFilter) return false;
    if (filter !== 'All' && c.status !== filter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.parentName.toLowerCase().includes(q) ||
        c.zone.toLowerCase().includes(q) ||
        c.submittedBy.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExportCsv = () => {
    const headers = [
      'Record ID',
      'Child',
      'Date of Birth',
      'Parent/Guardian',
      'Barangay',
      'Zone',
      'Age (mo)',
      'Weight (kg)',
      'Height (cm)',
      'MUAC (cm)',
      'Nutrition Status',
      'Case Status',
      'Case Closed Date',
      'Case / Transfer Note',
      'Submitted by',
      'Date',
      'Notes',
    ];
    const rows = filtered.map((c) => [
      c.id,
      c.name,
      c.birthDate || '',
      c.parentName,
      c.barangay,
      c.zone,
      getDynamicAgeMonths(c),
      c.weightKg,
      c.heightCm,
      c.muacCm ?? +(c.muacMm / 10).toFixed(1),
      c.status,
      c.caseStatus || 'Active',
      c.caseClosedDate || '',
      (c.caseCloseNote || '').replace(/"/g, '""'),
      c.submittedBy,
      c.lastAssessed,
      (c.notes || '').replace(/"/g, '""'),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutrilearn-field-records-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Field records exported to CSV.', 'success');
  };

  return (
    <AdminShell>
      <div className="desktop-row-header">
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title">
            Field records
          </h1>
          <p className="page-subtitle">Child nutrition data submitted by Health Workers.</p>
        </div>

        <button type="button" className="btn btn-primary" onClick={handleExportCsv}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      {/* 4 Summary Stat Cards */}
      <div className="desktop-grid-4">
        <div className="card admin-kpi-card">
          <div className="font-display admin-kpi-value">{total}</div>
          <div style={{ fontSize: 13, color: '#6C7D73' }}>Total records</div>
        </div>
        <div className="card admin-kpi-card" style={{ background: '#FDECEC', borderColor: '#F7D2D2' }}>
          <div className="font-display admin-kpi-value" style={{ color: '#C53030' }}>{wasted}</div>
          <div style={{ fontSize: 13, color: '#9B2C2C' }}>Wasted</div>
        </div>
        <div className="card admin-kpi-card" style={{ background: '#FEF7E6', borderColor: '#F4DFB0' }}>
          <div className="font-display admin-kpi-value" style={{ color: '#C47A16' }}>{atRisk}</div>
          <div style={{ fontSize: 13, color: '#8A5309' }}>At risk</div>
        </div>
        <div className="card admin-kpi-card">
          <div className="font-display admin-kpi-value" style={{ color: '#1B5E3F' }}>{normal}</div>
          <div style={{ fontSize: 13, color: '#4E5F55' }}>Normal</div>
        </div>
      </div>

      {/* Search + Filters */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 0, width: '100%', maxWidth: 520 }}>
          <Search
            size={16}
            color="#6C7D73"
            style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            className="input"
            style={{ paddingLeft: 38 }}
            placeholder="Search by child, guardian, zone, or Health Worker..."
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

        <select
          className="select"
          aria-label="Filter by case lifecycle"
          value={caseFilter}
          onChange={(e) => setCaseFilter(e.target.value as 'ALL' | 'Active' | 'Recovered' | 'Moved Out')}
          style={{ width: 'auto', minWidth: 155 }}
        >
          <option value="ALL">All Cases</option>
          <option value="Active">Active Only</option>
          <option value="Recovered">Recovered</option>
          <option value="Moved Out">Moved Out</option>
        </select>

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
      </div>

      {/* Expandable Records Table (Desktop) */}
      <div className="card desktop-only-block" style={{ overflow: 'hidden' }}>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Child</th>
                <th>Parent/Guardian</th>
                <th>Manguring zone</th>
                <th>Age</th>
                <th>Weight</th>
                <th>Status</th>
                <th>Submitted by</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((child, idx) => {
                const isExpanded = expandedId === child.id;
                const badgeClass =
                  child.status === 'Normal' || child.status === 'Improved'
                    ? 'badge-green'
                    : child.status === 'Wasted'
                    ? 'badge-red'
                    : 'badge-amber';
                const muacCm = child.muacCm ?? (child.muacMm ? +(child.muacMm / 10).toFixed(1) : 12.5);
                const dynAge = getDynamicAgeMonths(child);
                const ageText =
                  dynAge === 12
                    ? '1 yr'
                    : dynAge >= 24 && dynAge % 12 === 0
                    ? `${dynAge / 12} yrs`
                    : `${dynAge} mo`;

                return (
                  <React.Fragment key={child.id}>
                    <tr
                      className="clickable"
                      onClick={() => setExpandedId(isExpanded ? null : child.id)}
                    >
                      <td style={{ fontWeight: 700 }}>{child.name}</td>
                      <td>{child.parentName}</td>
                      <td>{child.zone}</td>
                      <td>{ageText}</td>
                      <td>{child.weightKg.toFixed(1)} kg</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          <span className={`badge ${badgeClass}`}>{child.status}</span>
                          {child.caseStatus && child.caseStatus !== 'Active' && (
                            <span className={`badge ${child.caseStatus === 'Recovered' ? 'badge-green' : 'badge-neutral'}`}>
                              {child.caseStatus}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>{child.submittedBy}</td>
                      <td>{child.lastAssessed}</td>
                      <td>{isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</td>
                    </tr>
                    {isExpanded && (
                      <tr>
                        <td colSpan={9} style={{ background: '#F8FAF8', padding: '14px 18px' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                            <div>
                              <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Height</div>
                              <div style={{ fontWeight: 700 }}>{child.heightCm} cm</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11.5, color: '#6C7D73' }}>MUAC</div>
                              <div style={{ fontWeight: 700 }}>{muacCm.toFixed(1)} cm</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Submitted by</div>
                              <div style={{ fontWeight: 700 }}>{child.submittedBy}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Record ID</div>
                              <div style={{ fontWeight: 700 }}>#{idx + 1} ({child.id})</div>
                            </div>
                          </div>
                          {child.notes && (
                            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #E4EBE6', fontSize: 13 }}>
                              <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Notes</div>
                              <div style={{ marginTop: 2 }}>{child.notes}</div>
                            </div>
                          )}
                          {(child.caseStatus && child.caseStatus !== 'Active') && (
                            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #E4EBE6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                              <div style={{ fontSize: 12.5, color: '#4E5F55' }}>
                                <strong>{child.caseStatus}</strong> {child.caseClosedDate ? `(${child.caseClosedDate})` : ''}
                                {child.caseCloseNote ? ` · ${child.caseCloseNote}` : ''}
                              </div>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  reactivateChildCase(child.id);
                                }}
                              >
                                <RotateCcw size={13} /> Reactivate
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Expandable Record Cards (Mobile) */}
      <div className="mobile-only-stack">
        {filtered.map((child, idx) => {
          const isExpanded = expandedId === child.id;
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
          const muacCm = child.muacCm ?? (child.muacMm ? +(child.muacMm / 10).toFixed(1) : 12.5);
          const shortZone = child.zone.split(',')[0].trim();
          const dynAge = getDynamicAgeMonths(child);
          const ageText =
            dynAge === 12
              ? '1 yr'
              : dynAge >= 24 && dynAge % 12 === 0
              ? `${dynAge / 12} yrs`
              : `${dynAge} mo`;

          return (
            <div key={child.id} className="card card-pad">
              <div
                role="button"
                tabIndex={0}
                onClick={() => setExpandedId(isExpanded ? null : child.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setExpandedId(isExpanded ? null : child.id);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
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
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{child.name}</div>
                      <div style={{ fontSize: 12, color: '#6C7D73' }}>
                        {child.parentName} · {shortZone} · {ageText}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <span className={`badge ${badgeClass}`}>{child.status}</span>
                    {child.caseStatus && child.caseStatus !== 'Active' && (
                      <span className={`badge ${child.caseStatus === 'Recovered' ? 'badge-green' : 'badge-neutral'}`}>
                        {child.caseStatus}
                      </span>
                    )}
                  </div>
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
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{child.weightKg.toFixed(1)} kg</div>
                    <div style={{ fontSize: 11.5, color: '#6C7D73' }}>{child.lastAssessed}</div>
                  </div>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: '#1B5E3F',
                    }}
                  >
                    {isExpanded ? 'Hide details' : 'View details'}
                    {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </span>
                </div>
              </div>

              {isExpanded && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #E4EBE6' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Height</div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{child.heightCm} cm</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11.5, color: '#6C7D73' }}>MUAC</div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{muacCm.toFixed(1)} cm</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Submitted by</div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{child.submittedBy}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Record ID</div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, wordBreak: 'break-word' }}>
                        #{idx + 1} ({child.id})
                      </div>
                    </div>
                  </div>
                  {child.notes && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #EEF3EF', fontSize: 13 }}>
                      <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Notes</div>
                      <div style={{ marginTop: 2 }}>{child.notes}</div>
                    </div>
                  )}
                  {(child.caseStatus && child.caseStatus !== 'Active') && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #EEF3EF', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontSize: 12.5, color: '#4E5F55' }}>
                        <strong>{child.caseStatus}</strong> {child.caseClosedDate ? `(${child.caseClosedDate})` : ''}
                        {child.caseCloseNote ? ` · ${child.caseCloseNote}` : ''}
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ width: 'fit-content' }}
                        onClick={() => reactivateChildCase(child.id)}
                      >
                        <RotateCcw size={13} /> Reactivate Case
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p style={{ textAlign: 'center', fontSize: 12, color: '#6C7D73' }}>
        Records appear as soon as a Health Worker saves them.
      </p>
    </AdminShell>
  );
}
