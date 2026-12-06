'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, CheckCircle2, MapPinOff, X } from 'lucide-react';
import { getShortZonesForBarangay, sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';

interface RecoverChildModalProps {
  open: boolean;
  childName: string;
  onClose: () => void;
  onConfirm: (closingNote: string) => Promise<void>;
}

export function RecoverChildModal({ open, childName, onClose, onConfirm }: RecoverChildModalProps) {
  const [closingNote, setClosingNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await onConfirm(closingNote);
    setSubmitting(false);
    setClosingNote('');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={20} color="#1B5E3F" />
            <h2 className="font-display" style={{ fontSize: 19, fontWeight: 700 }}>
              Mark child as recovered?
            </h2>
          </div>
          <button type="button" onClick={onClose} style={{ border: 'none', background: 'transparent' }}>
            <X size={20} />
          </button>
        </div>

        <p style={{ fontSize: 13.5, color: '#4E5F55', marginTop: 10 }}>
          Graduating <strong>{childName}</strong> moves this case out of your active monitoring dashboard, while keeping the full growth history and spreadsheet/CSV record saved in the database.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
          <div className="field-group">
            <label className="field-label">Recovery / closing note (optional)</label>
            <textarea
              className="textarea"
              placeholder="e.g. Normal weight and MUAC achieved across two consecutive checkups."
              value={closingNote}
              onChange={(e) => setClosingNote(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn btn-primary btn-sm">
              <CheckCircle2 size={14} /> {submitting ? 'Saving...' : 'Confirm Recovery'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TransferFamilyModalProps {
  open: boolean;
  parentName: string;
  parentUserId?: string;
  currentBarangay: string;
  onClose: () => void;
  onCompleted?: () => void;
}

export function TransferFamilyModal({
  open,
  parentName,
  parentUserId,
  currentBarangay,
  onClose,
  onCompleted,
}: TransferFamilyModalProps) {
  const { barangays, transferFamily } = useNutri();
  const otherBarangays = barangays.filter((b) => !sameBarangay(b.name, currentBarangay));

  const [mode, setMode] = useState<'barangay' | 'moved_out'>(
    otherBarangays.length > 0 ? 'barangay' : 'moved_out'
  );
  const [toBarangay, setToBarangay] = useState(otherBarangays[0]?.name || '');
  const [toZone, setToZone] = useState('Zone 1');
  const [note, setNote] = useState('');
  const [deactivateAccount, setDeactivateAccount] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (otherBarangays.length > 0) {
      setMode('barangay');
      setToBarangay(otherBarangays[0].name);
    } else {
      setMode('moved_out');
      setToBarangay('');
    }
    setToZone('Zone 1');
    setNote('');
    setDeactivateAccount(true);
  }, [open, currentBarangay, barangays.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const destinationZones = toBarangay ? getShortZonesForBarangay(toBarangay, barangays) : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'barangay' && !toBarangay) return;
    setSubmitting(true);
    await transferFamily({
      parentName,
      parentUserId,
      fromBarangay: currentBarangay,
      mode,
      toBarangay: mode === 'barangay' ? toBarangay : undefined,
      toZone: mode === 'barangay' ? toZone : undefined,
      note,
      deactivateAccount: mode === 'moved_out' ? deactivateAccount : false,
    });
    setSubmitting(false);
    onClose();
    if (onCompleted) onCompleted();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <div>
            <h2 className="font-display" style={{ fontSize: 19, fontWeight: 700 }}>
              Transfer or relocate family
            </h2>
            <div style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 2 }}>
              {parentName} · Currently in {currentBarangay}
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ border: 'none', background: 'transparent' }}>
            <X size={20} />
          </button>
        </div>

        <div className="pill-tabs" style={{ marginTop: 14 }}>
          <button
            type="button"
            className={`pill-tab ${mode === 'barangay' ? 'active' : ''}`}
            onClick={() => setMode('barangay')}
          >
            <ArrowRightLeft size={13} style={{ marginRight: 4 }} /> Another Barangay
          </button>
          <button
            type="button"
            className={`pill-tab ${mode === 'moved_out' ? 'active' : ''}`}
            onClick={() => setMode('moved_out')}
          >
            <MapPinOff size={13} style={{ marginRight: 4 }} /> Moved Out of Municipality
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
          {mode === 'barangay' ? (
            otherBarangays.length === 0 ? (
              <div className="callout-warm" style={{ fontSize: 13 }}>
                No other barangay is registered in the municipality yet. Ask the Administrator to add one under{' '}
                <strong>Admin → Barangays</strong>, or choose <strong>Moved Out of Municipality</strong>.
              </div>
            ) : (
              <>
                <div className="callout-mint" style={{ fontSize: 12.5, padding: '10px 12px' }}>
                  Transfers {parentName} and all child growth history to the destination barangay&apos;s Health Worker.
                </div>
                <div className="field-group">
                  <label className="field-label">
                    Destination Barangay <span className="req">*</span>
                  </label>
                  <select
                    className="select"
                    value={toBarangay}
                    onChange={(e) => {
                      setToBarangay(e.target.value);
                      setToZone('Zone 1');
                    }}
                    required
                  >
                    {otherBarangays.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">
                    Destination Zone <span className="req">*</span>
                  </label>
                  <select
                    className="select"
                    value={toZone}
                    onChange={(e) => setToZone(e.target.value)}
                    required
                  >
                    {destinationZones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">Transfer note (optional)</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Family relocated near Belen Elementary School"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </>
            )
          ) : (
            <>
              <div className="callout-warm" style={{ fontSize: 12.5, padding: '10px 12px' }}>
                Removes {parentName} and their children from active monitoring while preserving all records in the database and CSV / spreadsheet exports as <strong>Moved Out</strong>.
              </div>
              <div className="field-group">
                <label className="field-label">Relocation / reason note (optional)</label>
                <textarea
                  className="textarea"
                  placeholder="e.g. Family moved to Naga City"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#17231C', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={deactivateAccount}
                  onChange={(e) => setDeactivateAccount(e.target.checked)}
                />
                <span>Also deactivate Parent login account</span>
              </label>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Cancel
            </button>
            {(mode === 'moved_out' || otherBarangays.length > 0) && (
              <button type="submit" disabled={submitting} className="btn btn-primary btn-sm">
                {submitting
                  ? 'Processing...'
                  : mode === 'barangay'
                  ? 'Confirm Transfer'
                  : 'Archive as Moved Out'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
