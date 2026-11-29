'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Download, Search } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';

export default function AdminFieldRecordsPage() {
  const { childrenList, showToast } = useNutri();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Normal' | 'At Risk' | 'Stunted'>('All');
  const [expandedId, setExpandedId] = useState<string | null>(childrenList[0]?.id || null);

  const total = childrenList.length;
  const stunted = childrenList.filter((c) => c.status === 'Stunted').length;
  const atRisk = childrenList.filter((c) => c.status === 'At Risk' || c.status === 'Underweight').length;
  const normal = childrenList.filter((c) => c.status === 'Normal' || c.status === 'Improved').length;

  const filtered = childrenList.filter((c) => {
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
    const headers = ['Record ID', 'Child', 'Parent/Guardian', 'Manguring Zone', 'Age (mo)', 'Weight (kg)', 'Height (cm)', 'MUAC (cm)', 'Status', 'Submitted by', 'Date', 'Notes'];
    const rows = filtered.map((c) => [
      c.id,
      c.name,
      c.parentName,
      c.zone,
      c.ageMonths,
      c.weightKg,
      c.heightCm,
      c.muacCm ?? +(c.muacMm / 10).toFixed(1),
      c.status,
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title" style={{ fontSize: 30 }}>
            Field records
          </h1>
          <p className="page-subtitle">Child nutrition data submitted by Health Workers.</p>
        </div>

        <button type="button" className="btn btn-primary" onClick={handleExportCsv}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      {/* 4 Summary Stat Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
        }}
      >
        <div className="card card-pad-lg">
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>{total}</div>
          <div style={{ fontSize: 13, color: '#6C7D73' }}>Total records</div>
        </div>
        <div className="card card-pad-lg" style={{ background: '#FDECEC', borderColor: '#F7D2D2' }}>
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700, color: '#C53030' }}>{stunted}</div>
          <div style={{ fontSize: 13, color: '#9B2C2C' }}>Stunted</div>
        </div>
        <div className="card card-pad-lg" style={{ background: '#FEF7E6', borderColor: '#F4DFB0' }}>
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700, color: '#C47A16' }}>{atRisk}</div>
          <div style={{ fontSize: 13, color: '#8A5309' }}>At risk</div>
        </div>
        <div className="card card-pad-lg">
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700, color: '#1B5E3F' }}>{normal}</div>
          <div style={{ fontSize: 13, color: '#4E5F55' }}>Normal</div>
        </div>
      </div>

      {/* Search + Filters */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 320px', maxWidth: 520 }}>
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

        <div className="pill-tabs">
          {(['All', 'Normal', 'At Risk', 'Stunted'] as const).map((tab) => (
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

      {/* Expandable Records Table */}
      <div className="card" style={{ overflow: 'hidden' }}>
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
                    : child.status === 'Stunted' || child.status === 'Wasted'
                    ? 'badge-red'
                    : 'badge-amber';
                const muacCm = child.muacCm ?? (child.muacMm ? +(child.muacMm / 10).toFixed(1) : 12.5);
                const ageText =
                  child.ageMonths === 12
                    ? '1 yr'
                    : child.ageMonths >= 24 && child.ageMonths % 12 === 0
                    ? `${child.ageMonths / 12} yrs`
                    : `${child.ageMonths} mo`;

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
                        <span className={`badge ${badgeClass}`}>{child.status}</span>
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

      <p style={{ textAlign: 'center', fontSize: 12, color: '#6C7D73' }}>
        Records appear as soon as a Health Worker saves them.
      </p>
    </AdminShell>
  );
}
