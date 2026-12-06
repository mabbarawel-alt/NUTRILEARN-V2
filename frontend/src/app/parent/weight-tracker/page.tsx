'use client';

import React, { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { useNutri } from '@/lib/store';

export default function ParentWeightTrackerPage() {
  const { currentUser, childrenList } = useNutri();

  const myChildren = childrenList.filter(
    (c) =>
      c.parentUserId === currentUser?.id ||
      c.parentName.toLowerCase() === (currentUser?.name || '').toLowerCase()
  );
  const availableChildren = myChildren;
  const [selectedId, setSelectedId] = useState(availableChildren[0]?.id || '');

  const child =
    availableChildren.find((c) => c.id === selectedId) || availableChildren[0];

  if (!child) {
    return (
      <MobileShell role="parent">
        <div>
          <h1 className="page-title">Weight tracker</h1>
          <p className="page-subtitle">Follow your child&apos;s growth over time.</p>
        </div>
        <div className="card card-pad-lg" style={{ textAlign: 'center', padding: 28 }}>
          <div style={{ fontWeight: 700, fontSize: 16 }}>No child record linked yet</div>
          <p style={{ fontSize: 13, color: '#6C7D73', marginTop: 6 }}>
            Once your Barangay Health Worker logs measurements for your child, their growth chart and history will appear here.
          </p>
        </div>
      </MobileShell>
    );
  }

  const records = (child.growthRecords && child.growthRecords.length > 0
    ? [...child.growthRecords]
    : [
        {
          id: 'fallback-1',
          recordDate: child.lastAssessed || '2026-08-20',
          weightKg: child.weightKg || 0,
          heightCm: child.heightCm || 0,
          statusNote: child.status || 'Recorded',
        },
      ]
  ).sort((a, b) => b.recordDate.localeCompare(a.recordDate));

  const chartRecords = [...records].reverse();
  const latestWeight = records[0]?.weightKg ?? child?.weightKg ?? 0;
  const prevWeight = records[1]?.weightKg;
  const delta = prevWeight !== undefined ? +(latestWeight - prevWeight).toFixed(1) : 0;

  // SVG chart scaling
  const minW = Math.max(5, Math.floor(Math.min(...chartRecords.map((r) => r.weightKg)) - 0.5));
  const maxW = Math.ceil(Math.max(...chartRecords.map((r) => r.weightKg), minW + 2) + 0.4);
  const svgW = 320;
  const svgH = 140;
  const padL = 32;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const coords = chartRecords.map((r, i) => {
    const x =
      chartRecords.length === 1
        ? padL + plotW / 2
        : padL + (i / (chartRecords.length - 1)) * plotW;
    const y = padT + ((maxW - r.weightKg) / Math.max(0.5, maxW - minW)) * plotH;
    const monthLabel = new Date(r.recordDate + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'short',
    });
    return { x, y, weight: r.weightKg, label: monthLabel };
  });

  const polylinePoints = coords.map((p) => `${p.x},${p.y}`).join(' ');
  const yTicks = [maxW, +((maxW + minW) / 2).toFixed(1), minW];

  const firstChildName = child?.name.split(' ')[0] || 'Child';

  return (
    <MobileShell role="parent">
      <div>
        <h1 className="page-title">Weight tracker</h1>
        <p className="page-subtitle">Follow {firstChildName}&apos;s growth over time.</p>

        {availableChildren.length > 1 && (
          <div className="pill-tabs" style={{ marginTop: 10 }}>
            {availableChildren.map((ch) => (
              <button
                key={ch.id}
                type="button"
                className={`pill-tab ${ch.id === child?.id ? 'active' : ''}`}
                onClick={() => setSelectedId(ch.id)}
              >
                {ch.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="desktop-grid-4">
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
            {latestWeight ? `${latestWeight.toFixed(1)} kg` : 'Pending'}
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73' }}>Current weight</div>
        </div>
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
            {records.length}
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73' }}>Records logged</div>
        </div>
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
            {delta >= 0 ? `+${delta.toFixed(1)} kg` : `${delta.toFixed(1)} kg`}
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73' }}>Since last record</div>
        </div>
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 20, fontWeight: 700 }}>
            {child?.status || 'Normal'}
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73' }}>WHO growth status</div>
        </div>
      </div>

      <div className="desktop-split">
        {/* Growth Chart */}
        <div className="card card-pad">
          <div style={{ fontWeight: 700, fontSize: 15 }}>Growth chart · {firstChildName}</div>
          <div style={{ fontSize: 12.5, color: '#6C7D73', marginBottom: 10 }}>
            Child weight in kilograms
          </div>

          <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            {yTicks.map((val, idx) => {
              const y = padT + (idx / (yTicks.length - 1)) * plotH;
              return (
                <g key={val}>
                  <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#EEF3EF" strokeWidth="1" />
                  <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#6C7D73">
                    {val}
                  </text>
                </g>
              );
            })}

            {coords.length > 1 && (
              <polyline
                fill="none"
                stroke="#1B5E3F"
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polylinePoints}
              />
            )}

            {coords.map((p, idx) => (
              <g key={idx}>
                <circle cx={p.x} cy={p.y} r="4" fill="#1B5E3F" stroke="#FFFFFF" strokeWidth="1.5" />
                <text x={p.x} y={svgH - 6} textAnchor="middle" fontSize="10" fill="#6C7D73">
                  {p.label}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {/* Weight history & Tip */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <h2 className="font-display" style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 10 }}>
              Weight history
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {records.map((rec, idx) => {
                const prev = records[idx + 1];
                const diff = prev ? +(rec.weightKg - prev.weightKg).toFixed(1) : null;
                const formattedDate = new Date(rec.recordDate + 'T00:00:00').toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                });
                return (
                  <div
                    key={rec.id}
                    className="card card-pad"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{rec.weightKg.toFixed(1)} kg</div>
                      <div style={{ fontSize: 12.5, color: '#6C7D73' }}>
                        {formattedDate} {rec.statusNote ? `· ${rec.statusNote}` : ''}
                      </div>
                    </div>
                    {diff !== null && (
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#1B5E3F' }}>
                        {diff >= 0 ? `+${diff.toFixed(1)} kg` : `${diff.toFixed(1)} kg`}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Measurement tip */}
          <div className="callout-warm">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14 }}>
              <Lightbulb size={16} /> Measurement tip
            </div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Use the same scale at a similar time of day. Monthly records can help you discuss your
              child&apos;s growth with a Health Worker.
            </p>
          </div>
        </div>
      </div>
    </MobileShell>
  );
}
