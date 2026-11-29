'use client';

import React from 'react';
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
import { MONTHLY_OUTCOMES_CHART, ZONE_OVERVIEW_STATS } from '@/lib/seedData';
import { useNutri } from '@/lib/store';

export default function AdminOverviewPage() {
  const { announcements, users, childrenList } = useNutri();

  const bhwCount = Math.max(8, users.filter((u) => u.role === 'chw').length);
  const stuntedCount = childrenList.filter((c) => c.status === 'Stunted').length;
  const stuntingRate = childrenList.length
    ? Math.max(14, Math.round((stuntedCount / childrenList.length) * 100))
    : 14;

  const maxChartVal = 60;

  return (
    <AdminShell>
      <div>
        <div className="eyebrow">ADMINISTRATOR</div>
        <h1 className="page-title" style={{ fontSize: 30 }}>
          Program overview
        </h1>
        <p className="page-subtitle">
          Barangay Manguring, Calabanga, Camarines Sur · August 2026
        </p>
      </div>

      {/* 4 KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 14,
        }}
      >
        <div className="card card-pad-lg">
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
          <div className="font-display" style={{ fontSize: 32, fontWeight: 700, marginTop: 14 }}>
            150
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>Families enrolled</div>
          <div style={{ fontSize: 12, color: '#6C7D73' }}>+9 this month</div>
        </div>

        <div className="card card-pad-lg" style={{ background: '#FDECEC', borderColor: '#F7D2D2' }}>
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
          <div className="font-display" style={{ fontSize: 32, fontWeight: 700, color: '#C53030', marginTop: 14 }}>
            19
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#9B2C2C', marginTop: 2 }}>
            Critical cases
          </div>
          <div style={{ fontSize: 12, color: '#B84B4B' }}>-3 from last month</div>
        </div>

        <div className="card card-pad-lg" style={{ background: '#FEF7E6', borderColor: '#F4DFB0' }}>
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
          <div className="font-display" style={{ fontSize: 32, fontWeight: 700, color: '#C47A16', marginTop: 14 }}>
            {stuntingRate}%
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#8A5309', marginTop: 2 }}>
            Stunting rate
          </div>
          <div style={{ fontSize: 12, color: '#A16207' }}>Down from 22% in March</div>
        </div>

        <div className="card card-pad-lg">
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
          <div className="font-display" style={{ fontSize: 32, fontWeight: 700, marginTop: 14 }}>
            {bhwCount}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>Health Workers</div>
          <div style={{ fontSize: 12, color: '#6C7D73' }}>Across 6 zones</div>
        </div>
      </div>

      {/* 2-Column Charts Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 16,
        }}
      >
        {/* Left: Nutrition outcomes grouped bar chart */}
        <div className="card card-pad-lg">
          <div style={{ fontWeight: 700, fontSize: 17 }}>Nutrition outcomes</div>
          <div style={{ fontSize: 12.5, color: '#6C7D73', marginBottom: 14 }}>
            March–August 2026
          </div>

          <svg viewBox="0 0 420 185" style={{ width: '100%', height: 'auto', display: 'block' }}>
            {[60, 40, 20, 0].map((tick, idx) => {
              const y = 16 + (idx / 3) * 130;
              return (
                <g key={tick}>
                  <line x1={32} y1={y} x2={408} y2={y} stroke="#EEF3EF" strokeWidth="1" />
                  <text x={26} y={y + 4} textAnchor="end" fontSize="11" fill="#6C7D73">
                    {tick}
                  </text>
                </g>
              );
            })}

            {MONTHLY_OUTCOMES_CHART.map((row, i) => {
              const groupX = 52 + i * 60;
              const sH = (row.stunting / maxChartVal) * 130;
              const iH = (row.improving / maxChartVal) * 130;
              return (
                <g key={row.month}>
                  <rect
                    x={groupX}
                    y={146 - sH}
                    width={14}
                    height={sH}
                    rx={3}
                    fill="#D48820"
                  />
                  <rect
                    x={groupX + 18}
                    y={146 - iH}
                    width={14}
                    height={iH}
                    rx={3}
                    fill="#1B5E3F"
                  />
                  <text x={groupX + 16} y={168} textAnchor="middle" fontSize="11" fill="#6C7D73">
                    {row.month}
                  </text>
                </g>
              );
            })}
          </svg>

          <div style={{ display: 'flex', gap: 14, marginTop: 10, flexWrap: 'wrap' }}>
            <span className="badge badge-amber">● Stunting rate (%)</span>
            <span className="badge badge-green">● Improving families</span>
          </div>
        </div>

        {/* Right: By Manguring zone */}
        <div className="card card-pad-lg">
          <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 14 }}>
            By Manguring zone
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {ZONE_OVERVIEW_STATS.map((z) => (
              <div key={z.zone}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                  <span>{z.zone}</span>
                  <span>{z.rate}%</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${z.rate}%` }} />
                </div>
                <div style={{ fontSize: 11.5, color: '#6C7D73', marginTop: 3 }}>
                  {z.families} families · {z.critical} critical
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
          {announcements.slice(0, 3).map((ann) => {
            const isRelayed = ann.status === 'relayed';
            return (
              <div key={ann.id} className="card card-pad">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 12 }}>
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
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{ann.title}</div>
                      <div style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 2 }}>
                        {ann.eventDate} · Relay by {ann.relayByDate} · {ann.eventTime} · {ann.location}
                      </div>
                      {isRelayed ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, fontWeight: 600, color: '#1B5E3F', marginTop: 6 }}>
                          <Check size={14} /> Relayed by {ann.relayedBy || 'Nurse Ana Reyes'}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: '#C53030', marginTop: 6 }}>
                          Relay overdue
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span className={`badge ${ann.category === 'Seminar' ? 'badge-neutral' : 'badge-amber'}`}>
                      {ann.category}
                    </span>
                    <span className="badge badge-green">
                      {ann.targetZones.includes('All') ? 'All zones' : 'Zones 1–6'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom 3 Target Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 14,
        }}
      >
        <div className="card card-pad-lg">
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>-8%</div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 4 }}>Reduction in stunting rate</div>
          <div style={{ fontSize: 12, color: '#6C7D73', marginBottom: 12 }}>Compared with March 2026</div>
          <span className="badge badge-green">On track</span>
        </div>

        <div className="card card-pad-lg">
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>81%</div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 4 }}>Children with updated field records</div>
          <div style={{ fontSize: 12, color: '#6C7D73', marginBottom: 12 }}>Reported by Health Workers</div>
          <span className="badge badge-green">On track</span>
        </div>

        <div className="card card-pad-lg">
          <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>17%</div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 4 }}>Estimated clinic visit reduction</div>
          <div style={{ fontSize: 12, color: '#6C7D73', marginBottom: 12 }}>Compared with a 20% annual target</div>
          <span className="badge badge-amber">Needs attention</span>
        </div>
      </div>
    </AdminShell>
  );
}
