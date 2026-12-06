'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ChevronRight, Save } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { getShortZonesForBarangay, normalizeBarangayName } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { Announcement } from '@/lib/types';

function toDateInputValue(raw: string, fallbackYear = 2026): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const candidate = /\d{4}/.test(trimmed) ? trimmed : `${trimmed}, ${fallbackYear}`;
  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime())) return '';
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function normalizeTargetZone(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || /^all/i.test(trimmed)) return 'All zones';
  return trimmed.split(',')[0].trim();
}

function EditAnnouncementInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const annId = searchParams.get('id') || '';
  const { barangays, announcements, updateAnnouncement } = useNutri();

  const target = announcements.find((a) => a.id === annId);

  const [type, setType] = useState<Announcement['category']>('Meeting');
  const [targetBarangay, setTargetBarangay] = useState('All Barangays');
  const [targetZone, setTargetZone] = useState('All zones');
  const [deliveryMode, setDeliveryMode] = useState<'relay' | 'direct'>('relay');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [relayDeadline, setRelayDeadline] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [venue, setVenue] = useState('');

  useEffect(() => {
    if (!target) return;
    setType(target.category || 'Meeting');
    const rawBrgy = (target.barangay || '').trim();
    setTargetBarangay(
      !rawBrgy || rawBrgy.toLowerCase() === 'all barangays'
        ? 'All Barangays'
        : normalizeBarangayName(rawBrgy)
    );
    setTargetZone(normalizeTargetZone(target.targetZones));
    setDeliveryMode(target.deliveryMode === 'direct' ? 'direct' : 'relay');
    setTitle(target.title || '');
    setDetails(target.content || '');
    setEventDate(toDateInputValue(target.eventDate));
    setRelayDeadline(toDateInputValue(target.relayByDate));
    setEventTime(target.eventTime || '');
    setVenue(target.location || '');
  }, [target]);

  const availableZones =
    targetBarangay === 'All Barangays' ? [] : getShortZonesForBarangay(targetBarangay, barangays);
  const hasCustomZone = Boolean(
    targetZone && targetZone !== 'All zones' && !availableZones.includes(targetZone)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || !title.trim() || !details.trim() || !eventDate || !relayDeadline) return;
    const zoneLabel =
      targetBarangay === 'All Barangays'
        ? 'All zones, All Barangays'
        : targetZone === 'All zones'
        ? `All zones, ${targetBarangay}`
        : `${targetZone}, ${targetBarangay}`;
    await updateAnnouncement(target.id, {
      title: title.trim(),
      category: type,
      targetZones: zoneLabel,
      barangay: targetBarangay,
      deliveryMode,
      content: details.trim(),
      eventDate,
      relayByDate: relayDeadline,
      eventTime: eventTime.trim(),
      location: venue.trim(),
    });
    router.push('/admin/announcements/');
  };

  return (
    <AdminShell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title">Edit announcement</h1>
          <p className="page-subtitle">
            Update the official notice details. Changes sync to Health Workers and families.
          </p>
        </div>

        <Link href="/admin/announcements/" className="btn btn-outline btn-sm">
          <ArrowLeft size={14} /> Back
        </Link>
      </div>

      {/* 3-Step Strip */}
      <div
        className="card"
        style={{
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          fontSize: 12.5,
          background: '#EBF4EE',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="badge badge-green" style={{ background: '#1B5E3F', color: '#FFFFFF' }}>
            Administrator
          </span>
          <span style={{ fontWeight: 600 }}>Updates the official notice</span>
        </div>
        <ChevronRight size={15} color="#4E5F55" />
        <span>Health Workers · Review updated notice</span>
        <ChevronRight size={15} color="#4E5F55" />
        <span>Parents/Guardians · See the update</span>
      </div>

      {!target ? (
        <div className="callout-warm" style={{ width: '100%', maxWidth: 640 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Announcement not found</div>
          <p style={{ fontSize: 13, marginTop: 4 }}>
            The announcement you tried to edit could not be found. Please return to the announcements list.
          </p>
          <div style={{ marginTop: 12 }}>
            <Link href="/admin/announcements/" className="btn btn-primary btn-sm">
              Back to Announcements
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="card card-pad-lg"
          style={{ width: '100%', maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div className="desktop-grid-2">
            <div className="field-group">
              <label className="field-label">
                Type <span className="req">*</span>
              </label>
              <select
                className="select"
                value={type}
                onChange={(e) => setType(e.target.value as Announcement['category'])}
              >
                <option value="Meeting">Meeting</option>
                <option value="Seminar">Seminar</option>
                <option value="Reminder">Reminder</option>
                <option value="Update">Update</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">Target barangay</label>
              <select
                className="select"
                value={targetBarangay}
                onChange={(e) => {
                  setTargetBarangay(e.target.value);
                  setTargetZone('All zones');
                }}
              >
                <option value="All Barangays">All Barangays</option>
                {barangays.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="desktop-grid-2">
            <div className="field-group">
              <label className="field-label">Target zone</label>
              <select
                className="select"
                value={targetZone}
                onChange={(e) => setTargetZone(e.target.value)}
              >
                <option value="All zones">
                  {targetBarangay === 'All Barangays' ? 'All zones (Municipal-wide)' : `All zones, ${targetBarangay}`}
                </option>
                {hasCustomZone && <option value={targetZone}>{targetZone}</option>}
                {availableZones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">Delivery mode</label>
              <select
                className="select"
                value={deliveryMode}
                onChange={(e) => setDeliveryMode(e.target.value as 'relay' | 'direct')}
              >
                <option value="relay">Via Health Worker Relay</option>
                <option value="direct">Direct to Parents / Guardians</option>
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">
              Title <span className="req">*</span>
            </label>
            <input
              type="text"
              className="input"
              placeholder="e.g. Community Nutrition Seminar — October 2026"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label">
              Details <span className="req">*</span>
            </label>
            <textarea
              className="textarea"
              placeholder="Enter the official notice for Health Workers and families."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              required
            />
          </div>

          <div className="desktop-grid-2">
            <div className="field-group">
              <label className="field-label">
                Date <span className="req">*</span>
              </label>
              <input
                type="date"
                className="input"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label">
                Relay deadline <span className="req">*</span>
              </label>
              <input
                type="date"
                className="input"
                value={relayDeadline}
                onChange={(e) => setRelayDeadline(e.target.value)}
                required
              />
              <span className="field-hint">Allow Health Workers time to relay the notice.</span>
            </div>
          </div>

          <div className="field-group" style={{ maxWidth: 280 }}>
            <label className="field-label">Time</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. 9:00 AM – 12:00 PM"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Venue</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. Manguring Covered Court, Zone 4"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
            <Link href="/admin/announcements/" className="btn btn-outline">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary">
              <Save size={15} /> Save changes
            </button>
          </div>
        </form>
      )}
    </AdminShell>
  );
}

export default function AdminEditAnnouncementPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32 }}>Loading announcement...</div>}>
      <EditAnnouncementInner />
    </Suspense>
  );
}
