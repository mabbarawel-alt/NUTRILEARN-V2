'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, Search, X } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { getShortZonesForBarangay, normalizeBarangayName, sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { computeAgeInMonths, formatAgeMonths } from '@/lib/whoCalculator';

export default function BhwGroupsPage() {
  const { currentUser, barangays, parentGroups, saveParentGroup, showToast } = useNutri();
  const [search, setSearch] = useState('');
  const [caseView, setCaseView] = useState<'Active' | 'Archived'>('Active');
  const [filter, setFilter] = useState<'All' | 'Improving' | 'Stable' | 'Critical'>('All');
  const [modalOpen, setModalOpen] = useState(false);

  const [parentName, setParentName] = useState('');
  const [zone, setZone] = useState('Zone 1');
  const [childName, setChildName] = useState('');
  const [childBirthDate, setChildBirthDate] = useState('');

  const bhwBarangay = normalizeBarangayName(currentUser?.barangay);
  const availableZones = getShortZonesForBarangay(bhwBarangay, barangays);
  const barangayGroups = parentGroups.filter((g) => sameBarangay(g.barangay, bhwBarangay));
  const activeGroups = barangayGroups.filter((g) => (g.caseStatus || 'Active') === 'Active');
  const archivedGroups = barangayGroups.filter((g) => (g.caseStatus || 'Active') !== 'Active');
  const scopedGroups = caseView === 'Active' ? activeGroups : archivedGroups;

  const counts = {
    All: scopedGroups.length,
    Improving: scopedGroups.filter((g) => g.status === 'Improving').length,
    Stable: scopedGroups.filter((g) => g.status === 'Stable').length,
    Critical: scopedGroups.filter((g) => g.status === 'Critical').length,
  };

  const filtered = scopedGroups.filter((g) => {
    if (filter !== 'All' && g.status !== filter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        g.parentName.toLowerCase().includes(q) ||
        g.childName.toLowerCase().includes(q) ||
        g.zone.toLowerCase().includes(q) ||
        g.barangay.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleAddFamily = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentName.trim() || !childName.trim() || !childBirthDate) return;
    const computedAge = computeAgeInMonths(childBirthDate);
    if (computedAge === null || computedAge < 0 || computedAge > 72) {
      showToast('Please enter a valid child Date of birth (0–72 months).', 'error');
      return;
    }
    saveParentGroup({
      id: `pgg-${Date.now()}`,
      parentName: parentName.trim(),
      barangay: bhwBarangay,
      zone,
      childName: childName.trim(),
      childBirthDate,
      childAgeMonths: computedAge,
      status: 'Stable',
      actionsTried: 0,
      actionsTotal: 5,
      lastActive: 'Today',
      assignedModules: ['mod-malnutrition', 'mod-feeding'],
      actionsList: [
        { title: "Serve malunggay with tonight's dinner", tried: false, date: null },
        { title: 'Prepare a thick, nutrient-rich porridge', tried: false, date: null },
        { title: 'Wash hands before the next meal', tried: false, date: null },
        { title: 'Add an affordable local protein', tried: false, date: null },
        { title: 'Offer a nutritious snack between meals', tried: false, date: null },
      ],
    });
    setParentName('');
    setChildName('');
    setChildBirthDate('');
    setModalOpen(false);
    showToast('Family added to Parent/Guardian group.', 'success');
  };

  return (
    <MobileShell role="chw">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div>
          <h1 className="page-title">Parent/Guardian groups</h1>
          <p className="page-subtitle">Track home actions and nutrition status for enrolled families.</p>
        </div>
        <button
          type="button"
          className="btn btn-soft btn-sm"
          onClick={() => setModalOpen(true)}
          style={{ flexShrink: 0 }}
        >
          <Plus size={15} /> Add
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
          placeholder="Search by name or barangay"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Case View Switch + Filter Pills */}
      <div className="pill-tabs">
        <button
          type="button"
          className={`pill-tab ${caseView === 'Active' ? 'active' : ''}`}
          onClick={() => setCaseView('Active')}
        >
          Active ({activeGroups.length})
        </button>
        <button
          type="button"
          className={`pill-tab ${caseView === 'Archived' ? 'active' : ''}`}
          onClick={() => setCaseView('Archived')}
        >
          Recovered / Relocated ({archivedGroups.length})
        </button>
      </div>

      <div className="pill-tabs">
        {(['All', 'Improving', 'Stable', 'Critical'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`pill-tab ${filter === tab ? 'active' : ''}`}
            onClick={() => setFilter(tab)}
          >
            {tab === 'All' ? 'All' : `${tab} (${counts[tab]})`}
          </button>
        ))}
      </div>

      <div style={{ fontSize: 12.5, color: '#6C7D73' }}>
        {bhwBarangay} · {scopedGroups.length} families enrolled for follow-up
      </div>

      {/* Family Cards */}
      <div className="desktop-grid-2">
        {filtered.map((g) => {
          const initials = g.parentName
            .split(' ')
            .map((w) => w[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();
          const pct = g.actionsTotal ? Math.round((g.actionsTried / g.actionsTotal) * 100) : 0;
          const badgeClass =
            g.status === 'Improving'
              ? 'badge-green'
              : g.status === 'Critical'
              ? 'badge-red'
              : 'badge-amber';

          return (
            <div key={g.id} className="card card-pad">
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
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>{g.parentName}</div>
                    <div style={{ fontSize: 12, color: '#6C7D73' }}>
                      {g.zone} · {g.childName} · {g.childAgeMonths} mo
                    </div>
                  </div>
                </div>
                <span className={`badge ${badgeClass}`}>{g.status}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginTop: 12, marginBottom: 6 }}>
                <span style={{ color: '#4E5F55' }}>Actions tried</span>
                <span style={{ fontWeight: 700 }}>
                  {g.actionsTried} / {g.actionsTotal}
                </span>
              </div>

              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, fontSize: 12 }}>
                <span style={{ color: '#6C7D73' }}>
                  Last active · {g.lastActive} &nbsp; {pct}%
                </span>
                <Link
                  href={`/bhw/groups/detail/?id=${encodeURIComponent(g.id)}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontWeight: 700,
                    color: '#17231C',
                  }}
                >
                  View details <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="font-display" style={{ fontSize: 18, fontWeight: 700 }}>
                Add family to group
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{ border: 'none', background: 'transparent' }}
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleAddFamily} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
              <div className="field-group">
                <label className="field-label">Parent/Guardian name *</label>
                <input
                  type="text"
                  className="input"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label">{bhwBarangay} zone *</label>
                <select className="select" value={zone} onChange={(e) => setZone(e.target.value)}>
                  {availableZones.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="field-group">
                  <label className="field-label">Child first name *</label>
                  <input
                    type="text"
                    className="input"
                    value={childName}
                    onChange={(e) => setChildName(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Child date of birth *</label>
                  <input
                    type="date"
                    className="input"
                    max={new Date().toISOString().split('T')[0]}
                    value={childBirthDate}
                    onChange={(e) => setChildBirthDate(e.target.value)}
                    required
                  />
                  {(() => {
                    const m = computeAgeInMonths(childBirthDate);
                    return m !== null ? (
                      <span className="field-hint">Computed age: {formatAgeMonths(m)}</span>
                    ) : null;
                  })()}
                </div>
              </div>
              <button type="submit" className="btn btn-primary btn-full">
                Save family
              </button>
            </form>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
