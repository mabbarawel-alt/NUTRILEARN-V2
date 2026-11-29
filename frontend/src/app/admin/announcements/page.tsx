'use client';

import React from 'react';
import Link from 'next/link';
import { Calendar, Check, ChevronRight, Plus } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';

export default function AdminAnnouncementsPage() {
  const { announcements } = useNutri();

  return (
    <AdminShell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title" style={{ fontSize: 30 }}>
            Announcements
          </h1>
          <p className="page-subtitle">Post official notices for Health Workers to relay to families.</p>
        </div>

        <Link href="/admin/announcements/new/" className="btn btn-primary">
          <Plus size={16} /> New announcement
        </Link>
      </div>

      {/* 3-Step Workflow Strip */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="badge badge-neutral" style={{ background: '#FFFFFF' }}>Health Workers</span>
          <span>Review and relay</span>
        </div>
        <ChevronRight size={15} color="#4E5F55" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="badge badge-neutral" style={{ background: '#FFFFFF' }}>Parents/Guardians</span>
          <span>See the notice</span>
        </div>
      </div>

      {/* Announcements List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {announcements.map((ann) => {
          const isRelayed = ann.status === 'relayed';
          return (
            <div key={ann.id} className="card card-pad-lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 12, flex: 1 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: '#F0F4F1',
                      color: '#1B5E3F',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Calendar size={17} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{ann.title}</div>
                    <p style={{ fontSize: 13.5, color: '#4E5F55', marginTop: 4 }}>{ann.content}</p>
                    <div style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 8 }}>
                      {ann.eventDate} · Relay by {ann.relayByDate}
                      {ann.eventTime ? ` · ${ann.eventTime}` : ''}
                      {ann.location ? ` · ${ann.location}` : ''}
                    </div>
                    {isRelayed ? (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, fontWeight: 700, color: '#1B5E3F', marginTop: 8 }}>
                        <Check size={14} /> Relayed by {ann.relayedBy || 'Nurse Ana Reyes'}
                      </div>
                    ) : (
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#C53030', marginTop: 8 }}>
                        {ann.status === 'overdue' ? 'Relay overdue' : 'Awaiting Health Worker relay'}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <span className={`badge ${ann.category === 'Seminar' ? 'badge-neutral' : 'badge-amber'}`}>
                    {ann.category}
                  </span>
                  <span className="badge badge-green">
                    {ann.targetZones.includes('All') ? 'All zones' : ann.targetZones}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </AdminShell>
  );
}
