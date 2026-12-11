'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Printer } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { getShortZonesForBarangay, sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { getDynamicAgeMonths } from '@/lib/whoCalculator';

export default function AdminReportsPage() {
  const {
    childrenList,
    users,
    barangays,
    reports,
    correctionRequests,
    auditLogs,
    approveReport,
    createCorrectionRequest,
    addAuditLog,
    showToast,
  } = useNutri();

  const [tab, setTab] = useState<'analytics' | 'submissions' | 'quality' | 'audit'>('analytics');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [barangayFilter, setBarangayFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [workerFilter, setWorkerFilter] = useState('ALL');
  const [ageGroup, setAgeGroup] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const availableZoneOptions =
    barangayFilter === 'ALL'
      ? Array.from({ length: Math.max(7, ...barangays.map((b) => b.zoneCount || 7)) }, (_, i) => `Zone ${i + 1}`)
      : getShortZonesForBarangay(barangayFilter, barangays);

  const healthWorkers = useMemo(
    () => Array.from(new Set(childrenList.map((c) => c.submittedBy).filter(Boolean))),
    [childrenList]
  );

  const filteredChildren = useMemo(() => {
    return childrenList.filter((c) => {
      if (barangayFilter !== 'ALL' && !sameBarangay(c.barangay, barangayFilter)) return false;
      if (zoneFilter !== 'ALL' && !c.zone.includes(zoneFilter.split(',')[0])) return false;
      if (workerFilter !== 'ALL' && c.submittedBy !== workerFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (dateFrom && c.lastAssessed < dateFrom) return false;
      if (dateTo && c.lastAssessed > dateTo) return false;
      if (ageGroup !== 'ALL') {
        const [min, max] =
          ageGroup === '0-5'
            ? [0, 5]
            : ageGroup === '6-11'
            ? [6, 11]
            : ageGroup === '12-23'
            ? [12, 23]
            : [24, 59];
        if (getDynamicAgeMonths(c) < min || getDynamicAgeMonths(c) > max) return false;
      }
      return true;
    });
  }, [childrenList, barangayFilter, zoneFilter, workerFilter, statusFilter, dateFrom, dateTo, ageGroup]);

  const dataQualityIssues = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const issues: Array<{
      id: string;
      type: string;
      childId?: string;
      name: string;
      zone: string;
      worker: string;
      message: string;
    }> = [];

    childrenList.forEach((c) => {
      if (!c.birthDate) {
        issues.push({
          id: `dq-dob-${c.id}`,
          type: 'Missing Data',
          childId: c.id,
          name: c.name,
          zone: c.zone,
          worker: c.submittedBy,
          message: 'Missing date of birth',
        });
      }
      if (!c.heightCm || !c.weightKg) {
        issues.push({
          id: `dq-hw-${c.id}`,
          type: 'Missing Data',
          childId: c.id,
          name: c.name,
          zone: c.zone,
          worker: c.submittedBy,
          message: 'Missing height or weight measurement',
        });
      }
      if (c.heightCm && (c.heightCm < 40 || c.heightCm > 130)) {
        issues.push({
          id: `dq-uh-${c.id}`,
          type: 'Unusual Value',
          childId: c.id,
          name: c.name,
          zone: c.zone,
          worker: c.submittedBy,
          message: `Improbable height value (${c.heightCm} cm)`,
        });
      }
      if (c.nextFollowUpDate && c.nextFollowUpDate < today) {
        issues.push({
          id: `dq-od-${c.id}`,
          type: 'Overdue Follow-up',
          childId: c.id,
          name: c.name,
          zone: c.zone,
          worker: c.submittedBy,
          message: `Overdue follow-up (${c.nextFollowUpDate})`,
        });
      }
    });

    users
      .filter((u) => u.status !== 'Active')
      .forEach((u) => {
        issues.push({
          id: `dq-usr-${u.id}`,
          type: 'Inactive User',
          name: u.name,
          zone: u.location,
          worker: '-',
          message: `Inactive ${u.displayRole || u.role} account (Last login: ${u.lastLogin})`,
        });
      });

    return issues;
  }, [childrenList, users]);

  const handleExportPdf = () => {
    if (filteredChildren.length === 0) return;
    addAuditLog('Exported LGU Report', 'Reporting', `Exported PDF/Print report (${filteredChildren.length} records)`);
    window.print();
  };

  const handleExportCsv = () => {
    if (filteredChildren.length === 0) return;
    const headers = ['Child', 'Date of Birth', 'Parent/Guardian', 'Barangay', 'Zone', 'Age (mo)', 'Weight (kg)', 'Height (cm)', 'Nutrition Status', 'Case Status', 'Case Closed Date', 'Health Worker', 'Assessed'];
    const rows = filteredChildren.map((c) => [
      c.name,
      c.birthDate || '',
      c.parentName,
      c.barangay,
      c.zone,
      getDynamicAgeMonths(c),
      c.weightKg,
      c.heightCm,
      c.status,
      c.caseStatus || 'Active',
      c.caseClosedDate || '',
      c.submittedBy,
      c.lastAssessed,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutrilearn-lgu-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addAuditLog('Exported LGU CSV', 'Reporting', `Exported CSV (${filteredChildren.length} records)`);
    showToast('LGU Report CSV downloaded.', 'success');
  };

  return (
    <AdminShell>
      <div className="desktop-row-header">
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title">
            Program reports &amp; data quality
          </h1>
          <p className="page-subtitle">
            Filter community analytics, verify field submissions, review data quality warnings, and export LGU reports.
          </p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={filteredChildren.length === 0}
            onClick={handleExportCsv}
          >
            <Download size={16} /> Export CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={filteredChildren.length === 0}
            onClick={handleExportPdf}
          >
            <Printer size={16} /> Export Report (PDF / Print)
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="pill-tabs no-print">
        <button
          type="button"
          className={`pill-tab ${tab === 'analytics' ? 'active' : ''}`}
          onClick={() => setTab('analytics')}
        >
          Filtered LGU Report
        </button>
        <button
          type="button"
          className={`pill-tab ${tab === 'submissions' ? 'active' : ''}`}
          onClick={() => setTab('submissions')}
        >
          Field Submissions ({reports.length})
        </button>
        <button
          type="button"
          className={`pill-tab ${tab === 'quality' ? 'active' : ''}`}
          onClick={() => setTab('quality')}
        >
          Data Quality ({dataQualityIssues.length})
        </button>
        <button
          type="button"
          className={`pill-tab ${tab === 'audit' ? 'active' : ''}`}
          onClick={() => setTab('audit')}
        >
          Audit Log ({auditLogs.length})
        </button>
      </div>

      {tab === 'analytics' && (
        <>
          {/* Filter Panel (UC-14 / UC-15) */}
          <div className="card card-pad-lg no-print">
            <div className="desktop-grid-3">
              <div className="field-group">
                <label className="field-label">From date</label>
                <input type="date" className="input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">To date</label>
                <input type="date" className="input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Barangay</label>
                <select
                  className="select"
                  value={barangayFilter}
                  onChange={(e) => {
                    setBarangayFilter(e.target.value);
                    setZoneFilter('ALL');
                  }}
                >
                  <option value="ALL">All Barangays</option>
                  {barangays.map((b) => (
                    <option key={b.id} value={b.name}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Zone</label>
                <select className="select" value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)}>
                  <option value="ALL">All Zones</option>
                  {availableZoneOptions.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Health Worker</label>
                <select className="select" value={workerFilter} onChange={(e) => setWorkerFilter(e.target.value)}>
                  <option value="ALL">All Health Workers</option>
                  {healthWorkers.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Child age group</label>
                <select className="select" value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)}>
                  <option value="ALL">All Ages</option>
                  <option value="0-5">0–5 months</option>
                  <option value="6-11">6–11 months</option>
                  <option value="12-23">12–23 months</option>
                  <option value="24-59">24–59 months</option>
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Nutrition status</label>
                <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="ALL">All Statuses</option>
                  <option value="Normal">Normal</option>
                  <option value="At Risk">At risk</option>
                  <option value="Underweight">Underweight</option>
                  <option value="Wasted">Wasted</option>
                  <option value="Improved">Improved</option>
                </select>
              </div>
            </div>
          </div>

          {filteredChildren.length === 0 ? (
            <div className="callout-warm" style={{ textAlign: 'center', padding: 28 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>No data found for the selected filters</div>
              <p style={{ fontSize: 13, marginTop: 4 }}>
                Adjust the filter criteria above to view matching records and enable report export.
              </p>
            </div>
          ) : (
            <>
              <div className="card desktop-only-block" style={{ overflow: 'hidden' }}>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Child</th>
                        <th>Parent/Guardian</th>
                        <th>Zone</th>
                        <th>Age</th>
                        <th>Weight / Height</th>
                        <th>Status</th>
                        <th>Health Worker</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredChildren.map((c) => (
                        <tr key={c.id}>
                          <td style={{ fontWeight: 700 }}>{c.name}</td>
                          <td>{c.parentName}</td>
                          <td>{c.zone}</td>
                          <td>{getDynamicAgeMonths(c)} mo</td>
                          <td>{c.weightKg} kg · {c.heightCm} cm</td>
                          <td>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                              <span className={`badge ${c.status === 'Normal' || c.status === 'Improved' ? 'badge-green' : c.status === 'Wasted' ? 'badge-red' : 'badge-amber'}`}>
                                {c.status}
                              </span>
                              {c.caseStatus && c.caseStatus !== 'Active' && (
                                <span className={`badge ${c.caseStatus === 'Recovered' ? 'badge-green' : 'badge-neutral'}`}>
                                  {c.caseStatus}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>{c.submittedBy}</td>
                          <td>{c.lastAssessed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mobile-only-stack no-print">
                {filteredChildren.map((c) => (
                  <div key={c.id} className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{c.name}</div>
                        <div style={{ fontSize: 12, color: '#6C7D73' }}>
                          {c.parentName} · {c.zone.split(',')[0].trim()} · {getDynamicAgeMonths(c)} mo
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        <span className={`badge ${c.status === 'Normal' || c.status === 'Improved' ? 'badge-green' : c.status === 'Wasted' ? 'badge-red' : 'badge-amber'}`}>
                          {c.status}
                        </span>
                        {c.caseStatus && c.caseStatus !== 'Active' && (
                          <span className={`badge ${c.caseStatus === 'Recovered' ? 'badge-green' : 'badge-neutral'}`}>
                            {c.caseStatus}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {c.weightKg} kg · {c.heightCm} cm
                    </div>
                    <div style={{ fontSize: 12, color: '#6C7D73' }}>
                      By {c.submittedBy} · {c.lastAssessed}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {tab === 'submissions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {reports.map((rep) => (
            <div key={rep.id} className="card card-pad-lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>
                    {rep.reportPeriod} — {rep.barangay} ({rep.reportId})
                  </div>
                  <div style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 2 }}>
                    Submitted by {rep.chwName} on {rep.submittedDate} · {rep.childGroup}
                  </div>
                  <div style={{ display: 'flex', gap: 12, marginTop: 10, fontSize: 13, flexWrap: 'wrap' }}>
                    <span><strong>Total:</strong> {rep.totalChildren}</span>
                    <span><strong>Wasted:</strong> {rep.wastedCount}</span>
                    <span><strong>Underweight:</strong> {rep.underweightCount}</span>
                    <span><strong>Improved:</strong> {rep.improvedCount}</span>
                  </div>
                  {rep.notes && <p style={{ fontSize: 13, color: '#4E5F55', marginTop: 8 }}>{rep.notes}</p>}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
                  <span className={`badge ${rep.status === 'Verified & Approved' ? 'badge-green' : 'badge-amber'}`}>
                    {rep.status}
                  </span>
                  {rep.status !== 'Verified & Approved' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => approveReport(rep.id, 'Verified & Approved')}
                    >
                      <CheckCircle2 size={14} /> Verify &amp; Approve
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'quality' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {dataQualityIssues.length === 0 ? (
            <div className="callout-mint">No data quality issues detected.</div>
          ) : (
            dataQualityIssues.map((issue) => {
              const alreadyRequested =
                issue.childId &&
                correctionRequests.some(
                  (cr) => cr.childId === issue.childId && cr.message === issue.message && cr.status === 'Open'
                );
              return (
                <div
                  key={issue.id}
                  className="card card-pad"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className={`badge ${issue.type === 'Overdue Follow-up' || issue.type === 'Unusual Value' ? 'badge-red' : 'badge-amber'}`}>
                        <AlertTriangle size={12} /> {issue.type}
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 14.5 }}>{issue.name}</span>
                    </div>
                    <div style={{ fontSize: 13, color: '#4E5F55', marginTop: 4 }}>{issue.message}</div>
                    <div style={{ fontSize: 12, color: '#6C7D73', marginTop: 2 }}>
                      {issue.zone} · Assigned: {issue.worker}
                    </div>
                  </div>

                  {issue.childId && (
                    <button
                      type="button"
                      disabled={Boolean(alreadyRequested)}
                      className="btn btn-outline btn-sm"
                      onClick={() => createCorrectionRequest(issue.childId!, issue.message)}
                    >
                      {alreadyRequested ? 'Correction requested' : 'Request correction from Health Worker'}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'audit' && (
        <>
          <div className="card desktop-only-block" style={{ overflow: 'hidden' }}>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Category</th>
                    <th>Action</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: '#6C7D73' }}>
                        No administrative actions logged yet in this session.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td style={{ fontSize: 12, color: '#6C7D73' }}>{log.createdAt.slice(0, 19).replace('T', ' ')}</td>
                        <td style={{ fontWeight: 600 }}>{log.actor}</td>
                        <td><span className="badge badge-neutral">{log.category}</span></td>
                        <td style={{ fontWeight: 600 }}>{log.action}</td>
                        <td>{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mobile-only-stack">
            {auditLogs.length === 0 ? (
              <div className="card card-pad" style={{ textAlign: 'center', color: '#6C7D73', fontSize: 13 }}>
                No administrative actions logged yet in this session.
              </div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{log.action}</div>
                    <span className="badge badge-neutral">{log.category}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: '#4E5F55' }}>{log.details}</div>
                  <div style={{ fontSize: 11.5, color: '#6C7D73' }}>
                    {log.actor} · {log.createdAt.slice(0, 19).replace('T', ' ')}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </AdminShell>
  );
}
