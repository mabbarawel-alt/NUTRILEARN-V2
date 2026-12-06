'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  Check,
  HeartHandshake,
  ShieldAlert,
  TrendingDown,
  Users,
} from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import {
  getBarangayZoneCount,
  getShortZonesForBarangay,
  isAnnouncementForBarangay,
  sameBarangay,
} from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';

export default function AdminOverviewPage() {
  const { announcements, users, childrenList, parentGroups, barangays } = useNutri();
  const [barangayFilter, setBarangayFilter] = useState('ALL');

  const isAllBarangays = barangayFilter === 'ALL';
  const scopedUsers = isAllBarangays
    ? users
    : users.filter((u) => u.role === 'mho' || sameBarangay(u.barangay, barangayFilter));
  const scopedChildren = isAllBarangays
    ? childrenList
    : childrenList.filter((c) => sameBarangay(c.barangay, barangayFilter));
  const activeScopedChildren = scopedChildren.filter((c) => (c.caseStatus || 'Active') === 'Active');
  const recoveredScopedCount = scopedChildren.filter((c) => c.caseStatus === 'Recovered').length;
  const scopedGroups = isAllBarangays
    ? parentGroups
    : parentGroups.filter((g) => sameBarangay(g.barangay, barangayFilter));
  const activeScopedGroups = scopedGroups.filter((g) => (g.caseStatus || 'Active') === 'Active');
  const scopedAnnouncements = isAllBarangays
    ? announcements
    : announcements.filter((a) => isAnnouncementForBarangay(a, barangayFilter));

  // 1. Live Families Enrolled (active parents/families)
  const familyNames = new Set<string>();
  scopedUsers
    .filter((u) => u.role === 'parent' && u.status === 'Active')
    .forEach((u) => familyNames.add(u.name.trim().toLowerCase()));
  activeScopedGroups.forEach((g) => {
    if (g.parentName.trim()) familyNames.add(g.parentName.trim().toLowerCase());
  });
  activeScopedChildren.forEach((c) => {
    if (c.parentName.trim()) familyNames.add(c.parentName.trim().toLowerCase());
  });
  const familiesCount = familyNames.size;

  // 2. Live Critical / Wasted & Group Critical (active cases)
  const wastedCount = activeScopedChildren.filter((c) => c.status === 'Wasted').length;
  const criticalGroupCount = activeScopedGroups.filter((g) => g.status === 'Critical').length;

  // 3. Live At-Risk Rate (%) across active monitored children
  const atRiskChildren = activeScopedChildren.filter(
    (c) => c.status === 'At Risk' || c.status === 'Underweight' || c.status === 'Wasted'
  );
  const atRiskRate = activeScopedChildren.length
    ? Math.round((atRiskChildren.length / activeScopedChildren.length) * 100)
    : 0;

  // 4. Live Active Health Workers
  const activeBhwCount = scopedUsers.filter((u) => u.role === 'chw' && u.status === 'Active').length;
  const zoneTotalForScope = isAllBarangays
    ? barangays.reduce((sum, b) => sum + (b.zoneCount || 7), 0)
    : getBarangayZoneCount(barangayFilter, barangays);

  // Left Chart: Live Nutrition Status Breakdown
  const normalCount = scopedChildren.filter((c) => c.status === 'Normal').length;
  const improvedCount = scopedChildren.filter((c) => c.status === 'Improved').length;
  const atRiskUwCount = scopedChildren.filter(
    (c) => c.status === 'At Risk' || c.status === 'Underweight'
  ).length;
  const statusBars = [
    { label: 'Normal', count: normalCount, color: '#1B5E3F' },
    { label: 'Improved', count: improvedCount, color: '#2E7D57' },
    { label: 'At Risk / UW', count: atRiskUwCount, color: '#D48820' },
    { label: 'Wasted', count: wastedCount, color: '#C53030' },
  ];
  const maxChartVal = Math.max(4, ...statusBars.map((b) => b.count));
  const yTicks = [
    maxChartVal,
    Math.round(maxChartVal * 0.66),
    Math.round(maxChartVal * 0.33),
    0,
  ];

  // Right Card: Live Breakdown by Barangay (when All + multi-barangay) or by Zone
  const showByBarangay = isAllBarangays && barangays.length > 1;
  const activeZoneBarangay = isAllBarangays
    ? barangays[0]?.name || 'Barangay Manguring'
    : barangayFilter;

  const breakdownRows = showByBarangay
    ? barangays.map((b) => {
        const bChildren = childrenList.filter((c) => sameBarangay(c.barangay, b.name));
        const bHealthy = bChildren.filter((c) => c.status === 'Normal' || c.status === 'Improved').length;
        const bAtRisk = bChildren.filter(
          (c) => c.status === 'At Risk' || c.status === 'Underweight' || c.status === 'Wasted'
        ).length;
        const pct = bChildren.length ? Math.round((bHealthy / bChildren.length) * 100) : 0;
        return {
          key: b.id,
          label: b.name,
          pct,
          totalChildren: bChildren.length,
          atRiskCount: bAtRisk,
        };
      })
    : getShortZonesForBarangay(activeZoneBarangay, barangays).map((z) => {
        const zChildren = scopedChildren.filter((c) => {
          const sameBrgy = sameBarangay(c.barangay, activeZoneBarangay);
          const childShortZone = c.zone.split(',')[0].trim().toLowerCase();
          return sameBrgy && childShortZone === z.toLowerCase();
        });
        const zHealthy = zChildren.filter((c) => c.status === 'Normal' || c.status === 'Improved').length;
        const zAtRisk = zChildren.filter(
          (c) => c.status === 'At Risk' || c.status === 'Underweight' || c.status === 'Wasted'
        ).length;
        const pct = zChildren.length ? Math.round((zHealthy / zChildren.length) * 100) : 0;
        return {
          key: z,
          label: z,
          pct,
          totalChildren: zChildren.length,
          atRiskCount: zAtRisk,
        };
      });

  // Bottom 3 Live Program Progress Cards
  const healthyCount = normalCount + improvedCount;
  const healthyPct = scopedChildren.length
    ? Math.round((healthyCount / scopedChildren.length) * 100)
    : 0;
  const measuredCount = scopedChildren.filter((c) => c.weightKg > 0 && c.heightCm > 0).length;
  const measuredPct = scopedChildren.length
    ? Math.round((measuredCount / scopedChildren.length) * 100)
    : 0;
  const deliveredCount = scopedAnnouncements.filter(
    (a) =>
      a.deliveryMode === 'direct' ||
      a.status === 'relayed' ||
      Object.keys(a.relayedBarangays || {}).length > 0
  ).length;
  const deliveredPct = scopedAnnouncements.length
    ? Math.round((deliveredCount / scopedAnnouncements.length) * 100)
    : 0;

  return (
    <AdminShell>
      <div className="desktop-row-header">
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title">Program overview</h1>
          <p className="page-subtitle">
            {isAllBarangays
              ? `All Barangays (${barangays.length}) · Calabanga, Camarines Sur`
              : `${barangayFilter} · Calabanga, Camarines Sur`}
          </p>
        </div>

        <select
          className="select"
          aria-label="Filter dashboard by barangay"
          value={barangayFilter}
          onChange={(e) => setBarangayFilter(e.target.value)}
          style={{ width: 'auto', minWidth: 195 }}
        >
          <option value="ALL">All Barangays ({barangays.length})</option>
          {barangays.map((b) => (
            <option key={b.id} value={b.name}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="desktop-grid-4">
        <div className="card admin-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: '#F0F4F1',
                color: '#1B5E3F',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Users size={17} />
            </span>
          </div>
          <div className="font-display admin-kpi-value" style={{ marginTop: 12 }}>
            {familiesCount}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>Families enrolled</div>
          <div style={{ fontSize: 12, color: '#6C7D73' }}>
            {activeScopedChildren.length} active · {recoveredScopedCount} recovered
          </div>
        </div>

        <div className="card admin-kpi-card" style={{ background: '#FDECEC', borderColor: '#F7D2D2' }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: '#FADADA',
              color: '#C53030',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldAlert size={17} />
          </span>
          <div className="font-display admin-kpi-value" style={{ color: '#C53030', marginTop: 12 }}>
            {wastedCount}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#9B2C2C', marginTop: 2 }}>
            Critical / Wasted
          </div>
          <div style={{ fontSize: 12, color: '#B84B4B' }}>
            {criticalGroupCount} critical in BHW groups
          </div>
        </div>

        <div className="card admin-kpi-card" style={{ background: '#FEF7E6', borderColor: '#F4DFB0' }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: '#FCEBC4',
              color: '#C47A16',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TrendingDown size={17} />
          </span>
          <div className="font-display admin-kpi-value" style={{ color: '#C47A16', marginTop: 12 }}>
            {atRiskRate}%
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#8A5309', marginTop: 2 }}>
            At-risk rate
          </div>
          <div style={{ fontSize: 12, color: '#A16207' }}>
            {atRiskChildren.length} of {activeScopedChildren.length} active
          </div>
        </div>

        <div className="card admin-kpi-card">
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: '#F0F4F1',
              color: '#1B5E3F',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <HeartHandshake size={17} />
          </span>
          <div className="font-display admin-kpi-value" style={{ marginTop: 12 }}>
            {activeBhwCount}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>Health Workers</div>
          <div style={{ fontSize: 12, color: '#6C7D73' }}>
            {isAllBarangays
              ? `Across ${barangays.length} barangay${barangays.length === 1 ? '' : 's'} (${zoneTotalForScope} zones)`
              : `Across ${zoneTotalForScope} zones`}
          </div>
        </div>
      </div>

      {/* 2-Column Live Charts Row */}
      <div className="desktop-split-even">
        {/* Left: Live Nutrition Status Breakdown */}
        <div className="card card-pad-lg">
          <div style={{ fontWeight: 700, fontSize: 17 }}>Nutrition status breakdown</div>
          <div style={{ fontSize: 12.5, color: '#6C7D73', marginBottom: 14 }}>
            Live count across {scopedChildren.length} monitored child{scopedChildren.length === 1 ? '' : 'ren'}
          </div>

          <svg viewBox="0 0 420 190" style={{ width: '100%', height: 'auto', display: 'block' }}>
            {yTicks.map((tick, idx) => {
              const y = 20 + (idx / 3) * 128;
              return (
                <g key={idx}>
                  <line x1={34} y1={y} x2={404} y2={y} stroke="#EEF3EF" strokeWidth="1" />
                  <text x={28} y={y + 4} textAnchor="end" fontSize="11" fill="#6C7D73">
                    {tick}
                  </text>
                </g>
              );
            })}

            {statusBars.map((bar, i) => {
              const barW = 46;
              const centerX = 82 + i * 92;
              const x = centerX - barW / 2;
              const barH = (bar.count / maxChartVal) * 128;
              const topY = 148 - barH;
              return (
                <g key={bar.label}>
                  <rect
                    x={x}
                    y={barH > 0 ? topY : 146}
                    width={barW}
                    height={barH > 0 ? barH : 2}
                    rx={6}
                    fill={bar.color}
                  />
                  <text
                    x={centerX}
                    y={(barH > 0 ? topY : 146) - 6}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill="#17231C"
                  >
                    {bar.count}
                  </text>
                  <text x={centerX} y={172} textAnchor="middle" fontSize="11" fill="#4E5F55" fontWeight="600">
                    {bar.label}
                  </text>
                </g>
              );
            })}
          </svg>

          <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
            <span className="badge badge-green">● Normal / Improved: {healthyCount}</span>
            <span className="badge badge-amber">● At Risk / UW: {atRiskUwCount}</span>
            <span className="badge badge-red">● Wasted: {wastedCount}</span>
          </div>
        </div>

        {/* Right: Live By Barangay / By Zone */}
        <div className="card card-pad-lg">
          <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 4 }}>
            {showByBarangay ? 'By Barangay' : `By ${activeZoneBarangay} zone`}
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73', marginBottom: 14 }}>
            Normal &amp; improved children share per {showByBarangay ? 'barangay' : 'zone'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {breakdownRows.map((row) => (
              <div key={row.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                  <span>{row.label}</span>
                  <span>{row.totalChildren > 0 ? `${row.pct}%` : '—'}</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${row.pct}%` }} />
                </div>
                <div style={{ fontSize: 11.5, color: '#6C7D73', marginTop: 3 }}>
                  {row.totalChildren} {row.totalChildren === 1 ? 'child' : 'children'} · {row.atRiskCount} at risk/wasted
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent announcements */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h2 className="font-display" style={{ fontSize: 18, fontWeight: 700 }}>
            Recent announcements
          </h2>
          <Link
            href="/admin/announcements/"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13.5, fontWeight: 600, color: '#4E5F55' }}
          >
            View all <ArrowRight size={14} />
          </Link>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {scopedAnnouncements.length === 0 ? (
            <div className="card card-pad" style={{ fontSize: 13, color: '#6C7D73' }}>
              No announcements targeted to {barangayFilter} yet.
            </div>
          ) : (
            scopedAnnouncements.slice(0, 3).map((ann) => {
              const relayedList = Object.entries(ann.relayedBarangays || {});
              const isDirect = ann.deliveryMode === 'direct';
              const isRelayed = ann.status === 'relayed' || relayedList.length > 0;
              const targetBarangayLabel =
                !ann.barangay || ann.barangay.toLowerCase() === 'all barangays'
                  ? 'All Barangays'
                  : ann.barangay;
              return (
                <div key={ann.id} className="card card-pad">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 12, flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          background: '#F0F4F1',
                          color: '#1B5E3F',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Calendar size={16} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{ann.title}</div>
                        <div style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 2 }}>
                          {ann.eventDate} · Relay by {ann.relayByDate}
                          {ann.eventTime ? ` · ${ann.eventTime}` : ''}
                          {ann.location ? ` · ${ann.location}` : ''}
                        </div>
                        {isDirect ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, fontWeight: 600, color: '#1B5E3F', marginTop: 6 }}>
                            <Check size={14} /> Direct to Parents / Guardians
                          </div>
                        ) : isRelayed ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, fontWeight: 600, color: '#1B5E3F', marginTop: 6, flexWrap: 'wrap' }}>
                            <Check size={14} />{' '}
                            {relayedList.length > 0
                              ? `Relayed in ${relayedList.map(([b, r]) => `${b} (${r.relayedBy})`).join(', ')}`
                              : `Relayed by ${ann.relayedBy || 'Nurse Ana Reyes'}`}
                          </div>
                        ) : (
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: '#C53030', marginTop: 6 }}>
                            {ann.status === 'overdue' ? 'Relay overdue' : 'Awaiting Health Worker relay'}
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className={`badge ${ann.category === 'Seminar' ? 'badge-neutral' : 'badge-amber'}`}>
                        {ann.category}
                      </span>
                      <span className="badge badge-green">{targetBarangayLabel}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom 3 Live Program Progress Cards */}
      <div className="desktop-grid-3">
        <div className="card card-pad-lg">
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>{healthyPct}%</div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 4 }}>Normal / Improved &amp; Recovered</div>
          <div style={{ fontSize: 12, color: '#6C7D73', marginBottom: 12 }}>
            {healthyCount} of {scopedChildren.length} children ({recoveredScopedCount} graduated)
          </div>
          <span className={`badge ${scopedChildren.length === 0 || healthyPct >= 70 ? 'badge-green' : 'badge-amber'}`}>
            {scopedChildren.length === 0 ? 'No records yet' : healthyPct >= 70 ? 'On track' : 'Needs attention'}
          </span>
        </div>

        <div className="card card-pad-lg">
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>{measuredPct}%</div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 4 }}>Children with recorded measurements</div>
          <div style={{ fontSize: 12, color: '#6C7D73', marginBottom: 12 }}>
            {measuredCount} of {scopedChildren.length} with weight &amp; height
          </div>
          <span className={`badge ${scopedChildren.length === 0 || measuredPct >= 75 ? 'badge-green' : 'badge-amber'}`}>
            {scopedChildren.length === 0 ? 'No records yet' : measuredPct >= 75 ? 'On track' : 'In progress'}
          </span>
        </div>

        <div className="card card-pad-lg">
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>{deliveredPct}%</div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 4 }}>Announcements delivered / relayed</div>
          <div style={{ fontSize: 12, color: '#6C7D73', marginBottom: 12 }}>
            {deliveredCount} of {scopedAnnouncements.length} notices active for parents
          </div>
          <span className={`badge ${scopedAnnouncements.length === 0 || deliveredPct >= 75 ? 'badge-green' : 'badge-amber'}`}>
            {scopedAnnouncements.length === 0 ? 'No notices yet' : deliveredPct >= 75 ? 'On track' : 'Pending relay'}
          </span>
        </div>
      </div>
    </AdminShell>
  );
}
