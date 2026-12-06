'use client';

import React, { useState } from 'react';
import { ArrowRight, Calendar, Check, X } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import {
  getRelayReceiptForBarangay,
  isAnnouncementForBarangay,
  normalizeBarangayName,
} from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { Announcement } from '@/lib/types';

export default function BhwAnnouncementsPage() {
  const { currentUser, announcements, relayAnnouncement } = useNutri();
  const [relayTarget, setRelayTarget] = useState<Announcement | null>(null);
  const [personalNote, setPersonalNote] = useState('');

  const bhwBarangay = normalizeBarangayName(currentUser?.barangay);
  const scopedAnnouncements = announcements.filter((a) =>
    isAnnouncementForBarangay(a, bhwBarangay)
  );
  const pendingCount = scopedAnnouncements.filter(
    (a) => a.deliveryMode !== 'direct' && !getRelayReceiptForBarangay(a, bhwBarangay)
  ).length;

  const handleConfirmRelay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relayTarget) return;
    await relayAnnouncement(relayTarget.id, personalNote.trim());
    setPersonalNote('');
    setRelayTarget(null);
  };

  return (
    <MobileShell role="chw">
      <div>
        <h1 className="page-title">Announcements</h1>
        <p className="page-subtitle">Review official notices and relay them to families.</p>
      </div>

      {/* Pending Relay Banner */}
      <div className="callout-warm">
        <div style={{ fontWeight: 700, fontSize: 14 }}>
          {pendingCount > 0
            ? `${pendingCount} notice${pendingCount === 1 ? '' : 's'} still need${pendingCount === 1 ? 's' : ''} relaying`
            : 'All notices have been relayed'}
        </div>
        <div style={{ fontSize: 12.5, marginTop: 2 }}>
          Review the remaining notices before their deadlines.
        </div>
      </div>

      {/* 3-Step Pipeline */}
      <div
        className="card"
        style={{
          padding: '10px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 11.5,
          fontWeight: 600,
          color: '#4E5F55',
        }}
      >
        <span>Admin posts</span>
        <ArrowRight size={13} />
        <span style={{ color: '#1B5E3F', fontWeight: 700 }}>You review</span>
        <ArrowRight size={13} />
        <span>Families see it</span>
      </div>

      {/* Announcements List */}
      <div className="desktop-grid-2">
        {scopedAnnouncements.map((ann) => {
          const isDirect = ann.deliveryMode === 'direct';
          const receipt = getRelayReceiptForBarangay(ann, bhwBarangay);
          const isRelayed = Boolean(receipt);
          const catBadge =
            ann.category === 'Reminder' || ann.category === 'Update'
              ? 'badge-amber'
              : 'badge-neutral';

          return (
            <div key={ann.id} className="card card-pad">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: '#F0F4F1',
                    color: '#1B5E3F',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Calendar size={14} />
                </div>
                <span className={`badge ${catBadge}`}>{ann.category}</span>
                {isDirect && <span className="badge badge-green">Direct to Parents</span>}
              </div>

              <div style={{ fontWeight: 700, fontSize: 15.5, color: '#17231C' }}>
                {ann.title}
              </div>
              <div style={{ fontSize: 12, color: '#6C7D73', marginTop: 2 }}>
                {ann.targetZones}
              </div>

              <p style={{ fontSize: 13, color: '#4E5F55', marginTop: 8 }}>
                {ann.content}
              </p>

              <div style={{ fontSize: 12, color: '#C53030', fontWeight: 600, marginTop: 10 }}>
                {ann.eventDate} · Relay by {ann.relayByDate}
              </div>

              {isDirect ? (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    marginTop: 10,
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#1B5E3F',
                  }}
                >
                  <Check size={15} /> Sent directly to {bhwBarangay} parents by Admin
                </div>
              ) : isRelayed ? (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    marginTop: 10,
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#1B5E3F',
                  }}
                >
                  <Check size={15} /> Relayed to {bhwBarangay} parents and guardians
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  style={{ marginTop: 12 }}
                  onClick={() => setRelayTarget(ann)}
                >
                  Relay to {bhwBarangay} parents
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Relay Modal */}
      {relayTarget && (
        <div className="modal-backdrop" onClick={() => setRelayTarget(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 className="font-display" style={{ fontSize: 19, fontWeight: 700 }}>
                  Relay to parents and guardians
                </h2>
                <div style={{ fontSize: 13, color: '#6C7D73', marginTop: 2 }}>
                  {relayTarget.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRelayTarget(null)}
                style={{ border: 'none', background: 'transparent' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmRelay} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
              <div className="field-group">
                <label className="field-label">Personal note (optional)</label>
                <textarea
                  className="textarea"
                  placeholder="e.g. Please bring your child's health booklet."
                  value={personalNote}
                  onChange={(e) => setPersonalNote(e.target.value)}
                />
              </div>

              <div className="callout-mint" style={{ fontSize: 12.5, padding: '10px 12px' }}>
                The notice appears on enrolled families&apos; NutriLearn dashboards immediately.
              </div>

              <button type="submit" className="btn btn-primary btn-full">
                Announce to parents and guardians
              </button>
              <button
                type="button"
                className="btn btn-outline btn-full"
                onClick={() => setRelayTarget(null)}
              >
                Cancel
              </button>
            </form>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
