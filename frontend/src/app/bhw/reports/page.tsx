'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, Printer, Send } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import {
  getBarangayZoneCount,
  getFullZonesForBarangay,
  normalizeBarangayName,
  sameBarangay,
} from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';

export default function BhwReportsPage() {
  const { currentUser, barangays, childrenList, reports, submitFieldReport } = useNutri();
  const bhwBarangay = normalizeBarangayName(currentUser?.barangay);
  const zoneCount = getBarangayZoneCount(bhwBarangay, barangays);
  const allZonesLabel = `All Zones (1-${zoneCount})`;
  const availableZones = getFullZonesForBarangay(bhwBarangay, barangays);

  const [period, setPeriod] = useState('August 2026');
  const [zoneGroup, setZoneGroup] = useState(allZonesLabel);
  const [notes, setNotes] = useState('');

  const scopedChildren = childrenList.filter((c) => {
    if (!sameBarangay(c.barangay, bhwBarangay)) return false;
    return zoneGroup.startsWith('All Zones') ? true : c.zone.includes(zoneGroup.split(',')[0]);
  });
  const scopedReports = reports.filter((r) => sameBarangay(r.barangay, bhwBarangay));

  const total = scopedChildren.length;
  const wasted = scopedChildren.filter(
    (c) => (c.caseStatus || 'Active') === 'Active' && c.status === 'Wasted'
  ).length;
  const underweight = scopedChildren.filter(
    (c) =>
      (c.caseStatus || 'Active') === 'Active' &&
      (c.status === 'Underweight' || c.status === 'At Risk')
  ).length;
  const improved = scopedChildren.filter(
    (c) => c.improved || c.status === 'Improved' || c.caseStatus === 'Recovered'
  ).length;
  const atRiskRate = total ? `${(((underweight + wasted) / total) * 100).toFixed(1)}%` : '0.0%';

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitFieldReport({
      barangay: bhwBarangay,
      chwName: currentUser?.name || 'Nurse Ana Reyes',
      submittedDate: new Date().toISOString().split('T')[0],
      reportPeriod: period,
      childGroup: zoneGroup,
      totalChildren: total,
      stuntedCount: 0,
      wastedCount: wasted,
      underweightCount: underweight,
      improvedCount: improved,
      stuntingRate: '0.0%',
      stuntingReductionAchieved: '0.0%',
      notes: notes.trim() || `Field report for ${zoneGroup} (${period}).`,
    });
    setNotes('');
  };

  return (
    <MobileShell role="chw">
      <Link
        href="/bhw/"
        className="no-print"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 13.5,
          fontWeight: 600,
          color: '#1B5E3F',
          width: 'fit-content',
        }}
      >
        <ChevronLeft size={16} /> Back to Dashboard
      </Link>

      <div>
        <div className="eyebrow">FIELD REPORTING</div>
        <h1 className="page-title">Prepare &amp; submit report</h1>
        <p className="page-subtitle">Generate an automated summary for the Municipal Health Office.</p>
      </div>

      <div className="desktop-split-even">
        <form onSubmit={handleSubmitReport} className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="field-group">
          <label className="field-label">Reporting period</label>
          <select className="select" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="August 2026">August 2026</option>
            <option value="September 2026">September 2026</option>
            <option value="October 2026">October 2026</option>
          </select>
        </div>

        <div className="field-group">
          <label className="field-label">Child group / {bhwBarangay} zone</label>
          <select className="select" value={zoneGroup} onChange={(e) => setZoneGroup(e.target.value)}>
            <option value={allZonesLabel}>{allZonesLabel}</option>
            {availableZones.map((z) => (
              <option key={z} value={z}>{z}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: 12, background: '#F5F7F5', borderRadius: 10 }}>
          <div>
            <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Children included</div>
            <div className="font-display" style={{ fontSize: 20, fontWeight: 700 }}>{total}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#6C7D73' }}>At-risk / Underweight rate</div>
            <div className="font-display" style={{ fontSize: 20, fontWeight: 700 }}>{atRiskRate}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#6C7D73' }}>At risk / Underweight</div>
            <div style={{ fontWeight: 700 }}>{underweight}</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Improved cases</div>
            <div style={{ fontWeight: 700, color: '#1B5E3F' }}>{improved}</div>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label">Summary notes</label>
          <textarea
            className="textarea"
            placeholder="Field observations, supply needs, or follow-up priorities..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="submit" className="btn btn-primary btn-full">
            <Send size={15} /> Submit report to MHO
          </button>
          <button
            type="button"
            className="btn btn-outline btn-full"
            onClick={() => window.print()}
          >
            <Printer size={15} /> Print / Save as PDF
          </button>
        </div>
      </form>

      <div>
        <h2 className="font-display" style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 10 }}>
          Submitted reports
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {scopedReports.map((rep) => (
            <div key={rep.id} className="card card-pad">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>{rep.reportPeriod} · {rep.reportId}</span>
                <span className={`badge ${rep.status === 'Verified & Approved' ? 'badge-green' : 'badge-amber'}`}>
                  {rep.status}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#6C7D73', marginTop: 4 }}>
                {rep.childGroup} · {rep.totalChildren} children · {rep.submittedDate}
              </div>
            </div>
          ))}
        </div>
      </div>
      </div>
    </MobileShell>
  );
}
