'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, ChevronRight } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { MANGURING_ZONES } from '@/lib/seedData';
import { useNutri } from '@/lib/store';
import { Announcement } from '@/lib/types';

export default function AdminNewAnnouncementPage() {
  const router = useRouter();
  const { createAnnouncement } = useNutri();

  const [type, setType] = useState<Announcement['category']>('Meeting');
  const [targetZone, setTargetZone] = useState('All zones, Barangay Manguring');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [relayDeadline, setRelayDeadline] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [venue, setVenue] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !details.trim() || !eventDate || !relayDeadline) return;
    await createAnnouncement({
      title: title.trim(),
      category: type,
      targetZones: targetZone,
      barangay: 'Barangay Manguring',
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title" style={{ fontSize: 30 }}>
            New announcement
          </h1>
          <p className="page-subtitle">Post an official notice and set the deadline for Health Workers to relay it.</p>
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
          gap: 10,
          flexWrap: 'wrap',
          fontSize: 12.5,
          background: '#EBF4EE',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="badge badge-green" style={{ background: '#1B5E3F', color: '#FFFFFF' }}>
            Administrator
          </span>
          <span style={{ fontWeight: 600 }}>Posts the official notice</span>
        </div>
        <ChevronRight size={15} color="#4E5F55" />
        <span>Health Workers · Review and relay</span>
        <ChevronRight size={15} color="#4E5F55" />
        <span>Parents/Guardians · See the notice</span>
      </div>

      <form onSubmit={handleSubmit} className="card card-pad-lg" style={{ maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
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
            <label className="field-label">Target zone</label>
            <select
              className="select"
              value={targetZone}
              onChange={(e) => setTargetZone(e.target.value)}
            >
              <option value="All zones, Barangay Manguring">All zones, Barangay Manguring</option>
              {MANGURING_ZONES.map((z) => (
                <option key={z} value={z}>{z}</option>
              ))}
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

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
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

        <div style={{ marginTop: 6 }}>
          <button type="submit" className="btn btn-primary">
            Post to Health Workers <ArrowRight size={15} />
          </button>
        </div>
      </form>
    </AdminShell>
  );
}
