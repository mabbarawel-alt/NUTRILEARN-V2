'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Heart,
  Sprout,
  Users,
} from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import {
  getRelayReceiptForBarangay,
  isAnnouncementVisibleToParent,
  normalizeBarangayName,
} from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { getDynamicAgeMonths } from '@/lib/whoCalculator';

export default function ParentHomePage() {
  const {
    currentUser,
    childrenList,
    modules,
    lessonProgress,
    activityLogs,
    announcements,
    tryAtHomeItems,
  } = useNutri();

  const firstName = currentUser?.name.split(' ')[0] || 'Maria';
  const parentBarangay = normalizeBarangayName(currentUser?.barangay);
  const myChildren = childrenList.filter(
    (c) =>
      c.parentUserId === currentUser?.id ||
      c.parentName.toLowerCase() === (currentUser?.name || '').toLowerCase()
  );
  const primaryChild = myChildren[0];

  const myLogs = activityLogs.filter(
    (l) =>
      l.parentUserId === currentUser?.id ||
      l.parentName.toLowerCase() === (currentUser?.name || '').toLowerCase()
  );
  const actionsTriedCount = new Set(myLogs.map((l) => l.activityId)).size;

  const publishedModules = modules.filter((m) => m.status === 'published');
  const totalLessons = publishedModules.reduce((acc, m) => acc + m.lessons.length, 0);
  const completedLessonsCount = publishedModules.reduce(
    (acc, m) => acc + (lessonProgress[m.id]?.length || 0),
    0
  );
  const learningPct = totalLessons ? Math.round((completedLessonsCount / totalLessons) * 100) : 0;

  const visibleNotices = announcements.filter((a) =>
    isAnnouncementVisibleToParent(a, parentBarangay)
  );

  const moduleIcons = [BookOpen, Heart, Sprout, Users];

  return (
    <MobileShell role="parent">
      <div className="desktop-split">
        {/* Hero Card */}
        <div className="hero-card">
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: '#BCE3CD',
            }}
          >
            MY LEARNING
          </div>
          <h1
            className="font-display"
            style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: '#FFFFFF' }}
          >
            Good morning, {firstName}
          </h1>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
            {primaryChild && (
              <span
                style={{
                  background: 'rgba(255,255,255,0.16)',
                  color: '#FFFFFF',
                  padding: '4px 12px',
                  borderRadius: 9999,
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                {primaryChild.name} · {getDynamicAgeMonths(primaryChild)} months
              </span>
            )}
            <span style={{ fontSize: 12.5, color: '#D2EDE0' }}>
              Activities tried · {actionsTriedCount} of {tryAtHomeItems.length}
            </span>
          </div>
        </div>

        {/* Upcoming events & reminders */}
        <div className="card card-pad">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
            <Calendar size={16} color="#4E5F55" />
            <span>Upcoming events &amp; reminders</span>
          </div>
          {visibleNotices.length === 0 ? (
            <p style={{ fontSize: 13, color: '#6C7D73', marginTop: 6 }}>
              No announcements for {parentBarangay} yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
              {visibleNotices.slice(0, 3).map((ann) => {
                const receipt = getRelayReceiptForBarangay(ann, parentBarangay);
                const isDirect = ann.deliveryMode === 'direct';
                return (
                  <div
                    key={ann.id}
                    style={{
                      background: '#F5F7F5',
                      borderRadius: 10,
                      padding: '10px 12px',
                      border: '1px solid #E4EBE6',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{ann.title}</span>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        <span className="badge badge-green" style={{ fontSize: 11 }}>{ann.category}</span>
                        {isDirect && (
                          <span className="badge badge-neutral" style={{ fontSize: 11 }}>Direct from Admin</span>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: 12, color: '#4E5F55', marginTop: 4 }}>
                      {ann.eventDate} {ann.location ? `· ${ann.location}` : ''}
                    </div>
                    {receipt?.relayNote && (
                      <div style={{ fontSize: 12, color: '#1B5E3F', marginTop: 4, fontWeight: 500 }}>
                        Note from {receipt.relayedBy || 'Health Worker'}: {receipt.relayNote}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="desktop-grid-4">
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
            {actionsTriedCount}
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73' }}>Actions tried</div>
        </div>
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
            {tryAtHomeItems.length}
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73' }}>Available activities</div>
        </div>
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
            {learningPct}%
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73' }}>Learning progress</div>
        </div>
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 20, fontWeight: 700 }}>
            Practice
          </div>
          <div style={{ fontSize: 12.5, color: '#6C7D73' }}>Learning style</div>
        </div>
      </div>

      {/* Nutrition Modules */}
      <div>
        <h2 className="font-display" style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>
          Your nutrition modules
        </h2>
        <div className="desktop-grid-2">
          {publishedModules.map((mod, index) => {
            const Icon = moduleIcons[index % moduleIcons.length];
            const doneCount = lessonProgress[mod.id]?.length || 0;
            const total = mod.lessons.length || mod.lessonsCount || 1;
            const pct = Math.min(100, Math.round((doneCount / total) * 100));
            const status =
              pct >= 100 ? 'Completed' : pct > 0 ? 'In progress' : 'Not started';

            return (
              <div key={mod.id} className="card card-pad">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: '#F0F4F1',
                      color: '#1B5E3F',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={17} />
                  </div>

                  <span
                    className={`badge ${
                      status === 'Completed'
                        ? 'badge-green'
                        : status === 'In progress'
                        ? 'badge-amber'
                        : 'badge-neutral'
                    }`}
                  >
                    {status}
                  </span>
                </div>

                <div style={{ fontWeight: 700, fontSize: 15, color: '#17231C' }}>
                  {mod.title}
                </div>
                <div style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 2 }}>
                  {total} lessons · {mod.duration}
                </div>

                <div className="progress-track" style={{ marginTop: 12 }}>
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                  {status === 'Completed' ? (
                    <Link
                      href={`/parent/lesson/?id=${encodeURIComponent(mod.id)}`}
                      style={{ fontSize: 12.5, fontWeight: 700, color: '#1B5E3F' }}
                    >
                      100% complete · Review
                    </Link>
                  ) : (
                    <Link
                      href={`/parent/lesson/?id=${encodeURIComponent(mod.id)}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 13,
                        fontWeight: 700,
                        color: '#17231C',
                      }}
                    >
                      {status === 'In progress' ? 'Continue lesson' : 'Start module'}{' '}
                      <ArrowRight size={14} />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Action Links */}
      <div className="desktop-grid-2" style={{ marginTop: 4 }}>
        <Link href="/parent/meal-planner/" className="btn btn-outline btn-full" style={{ justifyContent: 'space-between' }}>
          <span>Today&apos;s meal plan</span>
          <ArrowRight size={16} />
        </Link>
        <Link href="/parent/weight-tracker/" className="btn btn-outline btn-full" style={{ justifyContent: 'space-between' }}>
          <span>Weight tracker</span>
          <ArrowRight size={16} />
        </Link>
      </div>
    </MobileShell>
  );
}
