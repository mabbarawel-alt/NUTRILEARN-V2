'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowRightLeft, CheckCircle2, ChevronLeft, ChevronRight, Plus, RotateCcw } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { RecoverChildModal, TransferFamilyModal } from '@/components/CaseLifecycleModals';
import { normalizeBarangayName, sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { computeAgeInMonths, getDynamicAgeMonths } from '@/lib/whoCalculator';

function ChildDetailInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const childId = searchParams.get('id') || 'ch-102';
  const { currentUser, childrenList, correctionRequests, resolveCorrectionRequest, markChildRecovered, reactivateChildCase } = useNutri();
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);

  const bhwBarangay = normalizeBarangayName(currentUser?.barangay);
  const scopedChildren = childrenList.filter((c) => sameBarangay(c.barangay, bhwBarangay));
  const child = scopedChildren.find((c) => c.id === childId) || scopedChildren[0];

  if (!child) {
    return (
      <MobileShell role="chw">
        <Link href="/bhw/records/" style={{ fontSize: 13.5, fontWeight: 600, color: '#1B5E3F' }}>
          ← Back
        </Link>
        <p>Child record not found.</p>
      </MobileShell>
    );
  }

  const initials = child.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const openCorrections = correctionRequests.filter(
    (r) => r.childId === child.id && r.status === 'Open'
  );

  const muacCm = child.muacCm ?? (child.muacMm ? +(child.muacMm / 10).toFixed(1) : 0);
  const muacColorClass =
    muacCm > 0 && muacCm < 11.5
      ? 'badge-red'
      : muacCm >= 11.5 && muacCm < 12.5
      ? 'badge-amber'
      : 'badge-green';

  const statusBadge =
    child.status === 'Normal' || child.status === 'Improved'
      ? 'badge-green'
      : child.status === 'Wasted'
      ? 'badge-red'
      : 'badge-amber';

  return (
    <MobileShell role="chw">
      <Link
        href="/bhw/records/"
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
        <div className="eyebrow">CHILD RECORD</div>
        <h1 className="page-title">{child.name}</h1>
        <p className="page-subtitle">
          {child.parentName} · {child.zone.split(',')[0]} · {getDynamicAgeMonths(child)} months
          {child.birthDate ? ` (DOB: ${child.birthDate})` : ''}
        </p>
      </div>

      <div className="desktop-split-even">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Summary Card */}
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
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{child.name}</div>
                  <div style={{ fontSize: 12, color: '#6C7D73' }}>
                    {child.parentName} · {child.zone.split(',')[0]} · {getDynamicAgeMonths(child)} months
                    {child.birthDate ? ` · DOB ${child.birthDate}` : ''}
                  </div>
                </div>
              </div>
              <span className={`badge ${statusBadge}`}>{child.status}</span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: 12,
                paddingTop: 10,
                borderTop: '1px solid #EEF3EF',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                  {child.weightKg ? `${child.weightKg.toFixed(1)} kg` : 'Not recorded'}
                </div>
                <div style={{ fontSize: 12, color: '#6C7D73' }}>{child.lastAssessed}</div>
              </div>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, fontWeight: 600, color: '#1B5E3F' }}>
                {child.heightCm ? `${child.heightCm} cm` : ''} <ChevronRight size={14} />
              </span>
            </div>
          </div>

          <Link
            href={`/bhw/records/new/?childId=${encodeURIComponent(child.id)}`}
            className="btn btn-primary btn-full"
          >
            <Plus size={16} /> Log new measurement
          </Link>

          {(child.caseStatus || 'Active') === 'Active' ? (
            <div className="desktop-grid-2">
              <button
                type="button"
                className="btn btn-soft btn-full"
                onClick={() => setRecoverOpen(true)}
              >
                <CheckCircle2 size={16} /> Mark as Recovered
              </button>
              <button
                type="button"
                className="btn btn-outline btn-full"
                onClick={() => setTransferOpen(true)}
              >
                <ArrowRightLeft size={16} /> Transfer / Relocate Family
              </button>
            </div>
          ) : (
            <div className={child.caseStatus === 'Recovered' ? 'callout-mint' : 'callout-warm'} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                Case Status: {child.caseStatus} {child.caseClosedDate ? `(${child.caseClosedDate})` : ''}
              </div>
              {child.caseCloseNote && <div style={{ fontSize: 12.5 }}>{child.caseCloseNote}</div>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    await reactivateChildCase(child.id);
                  }}
                >
                  <RotateCcw size={14} /> Reactivate Case
                </button>
              </div>
            </div>
          )}

          {child.transferredFrom && (
            <div className="callout-mint" style={{ fontSize: 12.5 }}>
              Transferred from <strong>{child.transferredFrom}</strong> {child.transferredAt ? `on ${child.transferredAt}` : ''}.
            </div>
          )}

          {/* Open Data Correction Requests */}
          {openCorrections.map((cr) => (
            <div key={cr.id} className="callout-warm" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
                <AlertTriangle size={15} /> Correction requested by {cr.requestedBy}
              </div>
              <p style={{ fontSize: 13 }}>{cr.message}</p>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => resolveCorrectionRequest(cr.id)}
              >
                Mark resolved
              </button>
            </div>
          ))}

          {/* Anthropometric & Deworming Breakdown */}
          <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>WHO Growth &amp; Health Profile</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
              <div>
                <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Height</div>
                <div style={{ fontWeight: 700 }}>{child.heightCm ? `${child.heightCm} cm` : 'Not recorded'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Weight-for-Age</div>
                <div style={{ fontWeight: 700 }}>{child.wfaStatus || 'Normal'} ({child.weightKg} kg)</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: '#6C7D73' }}>MUAC Band</div>
                <div>
                  <span className={`badge ${muacColorClass}`}>
                    {muacCm ? `${muacCm} cm (${child.muacStatus || 'Normal'})` : 'Not measured'}
                  </span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: '#6C7D73' }}>Deworming</div>
                <div style={{ fontWeight: 700 }}>{child.dewormingStatus}</div>
              </div>
            </div>
            {child.notes && (
              <div style={{ fontSize: 12.5, color: '#4E5F55', paddingTop: 8, borderTop: '1px solid #EEF3EF' }}>
                <strong>Notes:</strong> {child.notes}
              </div>
            )}
          </div>
        </div>

        {/* Growth History */}
        <div className="card card-pad">
        <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 8 }}>Measurement history</div>
        {(!child.growthRecords || child.growthRecords.length === 0) ? (
          <p style={{ fontSize: 13, color: '#6C7D73' }}>No historical measurements yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {child.growthRecords.map((gr) => {
              const ageAtRecord =
                gr.ageMonths ??
                (child.birthDate ? computeAgeInMonths(child.birthDate, gr.recordDate) : null);
              return (
                <div
                  key={gr.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '8px 0',
                    borderBottom: '1px solid #EEF3EF',
                    fontSize: 13,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>{gr.weightKg.toFixed(1)} kg · {gr.heightCm} cm</div>
                    <div style={{ fontSize: 11.5, color: '#6C7D73' }}>
                      {gr.recordDate}
                      {ageAtRecord !== null ? ` · Age: ${ageAtRecord} mo` : ''}
                      {gr.recordedBy ? ` · ${gr.recordedBy}` : ''}
                    </div>
                  </div>
                  {gr.statusNote && <span className="badge badge-neutral">{gr.statusNote}</span>}
                </div>
              );
            })}
          </div>
        )}
        </div>
      </div>

      <RecoverChildModal
        open={recoverOpen}
        childName={child.name}
        onClose={() => setRecoverOpen(false)}
        onConfirm={async (closingNote) => {
          await markChildRecovered(child.id, closingNote);
          setRecoverOpen(false);
          router.push('/bhw/records/');
        }}
      />

      <TransferFamilyModal
        open={transferOpen}
        parentName={child.parentName}
        parentUserId={child.parentUserId}
        currentBarangay={normalizeBarangayName(child.barangay)}
        onClose={() => setTransferOpen(false)}
        onCompleted={() => router.push('/bhw/records/')}
      />
    </MobileShell>
  );
}

export default function BhwChildDetailPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32, textAlign: 'center' }}>Loading child record...</div>}>
      <ChildDetailInner />
    </Suspense>
  );
}
