'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, ArrowRightLeft, CheckCircle2, ChevronLeft, RotateCcw } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { RecoverChildModal, TransferFamilyModal } from '@/components/CaseLifecycleModals';
import { normalizeBarangayName, sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { getDynamicAgeMonths } from '@/lib/whoCalculator';

function GroupDetailInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const groupId = searchParams.get('id') || 'pgg-1';
  const {
    currentUser,
    parentGroups,
    childrenList,
    modules,
    activityLogs,
    saveParentGroup,
    evaluateActivityLog,
    markChildRecovered,
    reactivateChildCase,
    showToast,
  } = useNutri();
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);

  const bhwBarangay = normalizeBarangayName(currentUser?.barangay);
  const scopedGroups = parentGroups.filter((g) => sameBarangay(g.barangay, bhwBarangay));
  const family = scopedGroups.find((g) => g.id === groupId) || scopedGroups[0];
  const linkedChild = family
    ? childrenList.find((c) => c.id === family.childId) ||
      childrenList.find(
        (c) =>
          sameBarangay(c.barangay, bhwBarangay) &&
          c.parentName.toLowerCase() === family.parentName.toLowerCase()
      )
    : undefined;

  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  if (!family) {
    return (
      <MobileShell role="chw">
        <Link href="/bhw/groups/" style={{ fontSize: 13.5, fontWeight: 600, color: '#1B5E3F' }}>
          ← Back
        </Link>
        <p>Family record not found.</p>
      </MobileShell>
    );
  }

  const initials = family.parentName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const pct = family.actionsTotal ? Math.round((family.actionsTried / family.actionsTotal) * 100) : 0;

  const familyLogs = activityLogs.filter(
    (l) => l.parentName.toLowerCase() === family.parentName.toLowerCase()
  );

  const toggleAssignModule = (modId: string) => {
    const exists = family.assignedModules.includes(modId);
    const updated = exists
      ? family.assignedModules.filter((id) => id !== modId)
      : [...family.assignedModules, modId];
    saveParentGroup({ ...family, assignedModules: updated });
    showToast(exists ? 'Module unassigned.' : 'Module assigned to parent.', 'success');
  };

  return (
    <MobileShell role="chw">
      <Link
        href="/bhw/groups/"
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
        <ChevronLeft size={16} /> Back
      </Link>

      <div>
        <div className="eyebrow">PARENT/GUARDIAN</div>
        <h1 className="page-title">{family.parentName}</h1>
        <p className="page-subtitle">
          {family.zone} · {family.childName} · {linkedChild ? getDynamicAgeMonths(linkedChild) : family.childAgeMonths} months
          {(linkedChild?.birthDate || family.childBirthDate) ? ` (DOB: ${linkedChild?.birthDate || family.childBirthDate})` : ''}
        </p>
      </div>

      <div className="desktop-split-even">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Family Summary Card */}
          <div className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '9999px',
                    background: '#F0F4F1',
                    color: '#1B5E3F',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {initials}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{family.parentName}</div>
                  <div style={{ fontSize: 12, color: '#6C7D73' }}>
                    {family.zone} · {family.childName} · {family.childAgeMonths} mo
                  </div>
                </div>
              </div>
              <span
                className={`badge ${
                  family.status === 'Improving'
                    ? 'badge-green'
                    : family.status === 'Critical'
                    ? 'badge-red'
                    : 'badge-amber'
                }`}
              >
                {family.status}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginTop: 14, marginBottom: 6 }}>
              <span style={{ color: '#4E5F55' }}>Actions tried</span>
              <span style={{ fontWeight: 700 }}>
                {family.actionsTried} / {family.actionsTotal}
              </span>
            </div>

            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, fontSize: 12 }}>
              <span style={{ color: '#6C7D73' }}>
                Last active · {family.lastActive} &nbsp; {pct}%
              </span>
              <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                View details <ArrowRight size={12} />
              </span>
            </div>
          </div>

          {linkedChild && (
            <Link
              href={`/bhw/records/detail/?id=${encodeURIComponent(linkedChild.id)}`}
              className="btn btn-primary btn-full"
            >
              View {family.childName.split(' ')[0]}&apos;s child record
            </Link>
          )}

          {(family.caseStatus || 'Active') === 'Active' ? (
            <div className="desktop-grid-2">
              {linkedChild && (linkedChild.caseStatus || 'Active') === 'Active' && (
                <button
                  type="button"
                  className="btn btn-soft btn-full"
                  onClick={() => setRecoverOpen(true)}
                >
                  <CheckCircle2 size={15} /> Mark Child Recovered
                </button>
              )}
              <button
                type="button"
                className="btn btn-outline btn-full"
                onClick={() => setTransferOpen(true)}
              >
                <ArrowRightLeft size={15} /> Transfer / Relocate Family
              </button>
            </div>
          ) : (
            <div className={family.caseStatus === 'Recovered' ? 'callout-mint' : 'callout-warm'} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                Archived Status: {family.caseStatus} {family.caseClosedDate ? `(${family.caseClosedDate})` : ''}
              </div>
              {family.caseCloseNote && <div style={{ fontSize: 12.5 }}>{family.caseCloseNote}</div>}
              {linkedChild && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ width: 'fit-content' }}
                  onClick={async () => {
                    await reactivateChildCase(linkedChild.id);
                  }}
                >
                  <RotateCcw size={14} /> Reactivate Case
                </button>
              )}
            </div>
          )}

          {/* Assign Learning Modules (UC-11) */}
          <div className="card card-pad">
            <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 4 }}>
              Assign nutrition modules
            </div>
            <p style={{ fontSize: 12.5, color: '#6C7D73', marginBottom: 10 }}>
              Toggle modules assigned to {family.parentName}.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {modules
                .filter((m) => m.status === 'published')
                .map((mod) => {
                  const assigned = family.assignedModules.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => toggleAssignModule(mod.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: assigned ? '1.5px solid #1B5E3F' : '1px solid #E4EBE6',
                        background: assigned ? '#E6F4EC' : '#FFFFFF',
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ fontSize: 13.5, fontWeight: 600 }}>{mod.title}</span>
                      <span className={`badge ${assigned ? 'badge-green' : 'badge-neutral'}`}>
                        {assigned ? 'Assigned' : 'Assign'}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>

        {/* Evaluate Caregiver Action Logs (UC-12) */}
        <div className="card card-pad">
        <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 8 }}>
          Try It at Home action logs
        </div>
        {familyLogs.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {family.actionsList.map((act) => (
              <div
                key={act.title}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 0',
                  borderBottom: '1px solid #EEF3EF',
                  fontSize: 13,
                }}
              >
                <span>{act.title}</span>
                {act.tried ? (
                  <span className="badge badge-green">
                    <CheckCircle2 size={12} /> Tried
                  </span>
                ) : (
                  <span className="badge badge-neutral">Pending</span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {familyLogs.map((log) => (
              <div key={log.id} style={{ padding: 10, borderRadius: 10, background: '#F5F7F5', border: '1px solid #E4EBE6' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: 13.5 }}>{log.activityTitle}</span>
                  <span className={`badge ${log.status === 'Evaluated' ? 'badge-green' : 'badge-amber'}`}>
                    {log.status}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#6C7D73', marginTop: 4 }}>
                  {log.completionDate} · {log.childAcceptance}
                </div>
                {log.notes && <p style={{ fontSize: 12.5, marginTop: 4 }}>&ldquo;{log.notes}&rdquo;</p>}

                {log.bhwFeedback ? (
                  <div className="callout-mint" style={{ marginTop: 8, padding: 8, fontSize: 12 }}>
                    <strong>Feedback sent:</strong> {log.bhwFeedback}
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    <input
                      type="text"
                      className="input"
                      style={{ minHeight: 36, fontSize: 12.5 }}
                      placeholder="Write guidance or encouragement..."
                      value={feedbackDrafts[log.id] || ''}
                      onChange={(e) =>
                        setFeedbackDrafts((prev) => ({ ...prev, [log.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        const txt = (feedbackDrafts[log.id] || '').trim();
                        if (txt) evaluateActivityLog(log.id, txt);
                      }}
                    >
                      Send
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        </div>
      </div>

      {linkedChild && (
        <RecoverChildModal
          open={recoverOpen}
          childName={linkedChild.name}
          onClose={() => setRecoverOpen(false)}
          onConfirm={async (closingNote) => {
            await markChildRecovered(linkedChild.id, closingNote);
            setRecoverOpen(false);
            router.push('/bhw/groups/');
          }}
        />
      )}

      <TransferFamilyModal
        open={transferOpen}
        parentName={family.parentName}
        parentUserId={linkedChild?.parentUserId}
        currentBarangay={normalizeBarangayName(family.barangay || bhwBarangay)}
        onClose={() => setTransferOpen(false)}
        onCompleted={() => router.push('/bhw/groups/')}
      />
    </MobileShell>
  );
}

export default function BhwGroupDetailPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32, textAlign: 'center' }}>Loading family details...</div>}>
      <GroupDetailInner />
    </Suspense>
  );
}
