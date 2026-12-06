'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  ClipboardList,
  Megaphone,
  TrendingUp,
  Users,
} from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import {
  getRelayReceiptForBarangay,
  isAnnouncementForBarangay,
  normalizeBarangayName,
  sameBarangay,
} from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';

export default function BhwDashboardPage() {
  const {
    currentUser,
    childrenList,
    parentGroups,
    announcements,
    reports,
    correctionRequests,
    activityLogs,
  } = useNutri();

  const bhwBarangay = normalizeBarangayName(currentUser?.barangay);
  const isManguring = sameBarangay(bhwBarangay, 'Barangay Manguring');

  const allBarangayGroups = parentGroups.filter((g) => sameBarangay(g.barangay, bhwBarangay));
  const scopedGroups = allBarangayGroups.filter((g) => (g.caseStatus || 'Active') === 'Active');
  const recoveredChildCount = childrenList.filter(
    (c) => sameBarangay(c.barangay, bhwBarangay) && c.caseStatus === 'Recovered'
  ).length;
  const scopedAnnouncements = announcements.filter((a) => isAnnouncementForBarangay(a, bhwBarangay));
  const scopedReports = reports.filter((r) => sameBarangay(r.barangay, bhwBarangay));
  const scopedLogs = activityLogs.filter(
    (l) => !l.zone || l.zone.toLowerCase().includes(bhwBarangay.toLowerCase()) || isManguring
  );

  const pendingRelayCount = scopedAnnouncements.filter(
    (a) => a.deliveryMode !== 'direct' && !getRelayReceiptForBarangay(a, bhwBarangay)
  ).length;
  const totalFamilies = isManguring
    ? Math.max(0, 24 - recoveredChildCount - allBarangayGroups.filter((g) => g.caseStatus === 'Moved Out').length)
    : scopedGroups.length;
  const criticalCount = scopedGroups.filter((g) => g.status === 'Critical').length;
  const improvingCount = scopedGroups.filter((g) => g.status === 'Improving').length;
  const improvingDisplay = isManguring
    ? 14 + Math.max(0, improvingCount - 3) + recoveredChildCount
    : improvingCount + recoveredChildCount;
  const openCorrections = correctionRequests.filter(
    (r) =>
      r.status === 'Open' &&
      childrenList.some((c) => c.id === r.childId && sameBarangay(c.barangay, bhwBarangay))
  );

  const recentFeed = isManguring
    ? [
        { title: 'Rose Dela Cruz missed 3 lessons', time: '2h ago' },
        {
          title: scopedLogs[0]
            ? `${scopedLogs[0].parentName} tried a feeding activity`
            : 'Ana Reyes tried a feeding activity',
          time: 'Yesterday',
        },
        {
          title: scopedReports[0]
            ? `Monthly report (${scopedReports[0].reportPeriod}) logged`
            : 'Monthly report submitted',
          time: '2 days ago',
        },
        { title: "Grace Tolentino hasn't logged in", time: '5 days ago' },
      ]
    : [
        ...scopedGroups.slice(0, 3).map((g) => ({
          title: `${g.parentName} (${g.childName}) enrolled in ${g.zone}`,
          time: g.lastActive,
        })),
        ...scopedReports.slice(0, 1).map((r) => ({
          title: `Monthly report (${r.reportPeriod}) logged`,
          time: r.submittedDate,
        })),
      ];

  return (
    <MobileShell role="chw">
      <div>
        <div className="eyebrow" style={{ color: '#6C7D73' }}>
          HEALTH WORKER
        </div>
        <h1 className="page-title">
          Good morning, {currentUser?.name.replace(/^Nurse\s+/i, 'Nurse ') || 'Nurse Ana'}
        </h1>
        <p className="page-subtitle">
          {bhwBarangay} Health Center · {currentUser?.zone || 'Zone Station'}, Calabanga
        </p>
      </div>

      {/* Notices Relay Alert Banner */}
      <Link
        href="/bhw/announcements/"
        className="hero-card"
        style={{ display: 'block', padding: '16px 18px' }}
      >
        <div style={{ fontWeight: 700, fontSize: 16 }}>
          {pendingRelayCount > 0
            ? `${pendingRelayCount} notice${pendingRelayCount === 1 ? '' : 's'} need relaying`
            : 'All official notices relayed'}
        </div>
        <div style={{ fontSize: 12.5, color: '#D2EDE0', marginTop: 2 }}>
          Share official notices before the relay deadline.
        </div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            marginTop: 10,
            fontSize: 13,
            fontWeight: 700,
            color: '#FFFFFF',
          }}
        >
          Review announcements <ArrowRight size={14} />
        </div>
      </Link>

      {/* Open Data Correction Warnings */}
      {openCorrections.length > 0 && (
        <div className="callout-warm" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
            <AlertTriangle size={15} /> {openCorrections.length} data correction request(s) from MHO
          </div>
          {openCorrections.slice(0, 2).map((cr) => (
            <Link
              key={cr.id}
              href={`/bhw/records/detail/?id=${encodeURIComponent(cr.childId)}`}
              style={{ fontSize: 12.5, textDecoration: 'underline', color: '#7C4D0E' }}
            >
              {cr.childName}: {cr.message}
            </Link>
          ))}
        </div>
      )}

      {/* KPI Grid */}
      <div className="desktop-grid-4">
        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 24, fontWeight: 700 }}>
            {totalFamilies}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>Total families</div>
          <div style={{ fontSize: 11.5, color: '#6C7D73' }}>In your area</div>
        </div>

        <div className="card card-pad" style={{ background: '#FDECEC', borderColor: '#F7D2D2' }}>
          <div className="font-display" style={{ fontSize: 24, fontWeight: 700, color: '#C53030' }}>
            {criticalCount}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#9B2C2C', marginTop: 2 }}>
            Critical cases
          </div>
          <div style={{ fontSize: 11.5, color: '#B84B4B' }}>Need follow-up</div>
        </div>

        <div className="card card-pad">
          <div className="font-display" style={{ fontSize: 24, fontWeight: 700 }}>
            {improvingDisplay}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>Improving / Recovered</div>
          <div style={{ fontSize: 11.5, color: '#6C7D73' }}>{recoveredChildCount} graduated</div>
        </div>

        <Link
          href="/bhw/reports/"
          className="card card-pad"
          style={{ background: '#FEF7E6', borderColor: '#F4DFB0', display: 'block' }}
        >
          <div className="font-display" style={{ fontSize: 24, fontWeight: 700, color: '#C47A16' }}>
            {isManguring ? 2 : scopedReports.length === 0 ? 1 : 0}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#8A5309', marginTop: 2 }}>
            Reports due
          </div>
          <div style={{ fontSize: 11.5, color: '#A16207' }}>Submit by Friday</div>
        </Link>
      </div>

      <div className="desktop-split-even">
        {/* Quick actions */}
        <div>
          <h2 className="font-display" style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 10 }}>
            Quick actions
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Link
              href="/bhw/records/new/"
              className="card card-pad"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                  }}
                >
                  <TrendingUp size={17} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Log new child data</div>
                  <div style={{ fontSize: 12, color: '#6C7D73' }}>Add or update measurements</div>
                </div>
              </div>
              <ChevronRight size={17} color="#6C7D73" />
            </Link>

            <Link
              href="/bhw/groups/"
              className="card card-pad"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                  }}
                >
                  <Users size={17} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Parent/Guardian groups</div>
                  <div style={{ fontSize: 12, color: '#6C7D73' }}>Review home actions and risk</div>
                </div>
              </div>
              <ChevronRight size={17} color="#6C7D73" />
            </Link>

            <Link
              href="/bhw/announcements/"
              className="card card-pad"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                  }}
                >
                  <Megaphone size={17} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Administrator announcements</div>
                  <div style={{ fontSize: 12, color: '#6C7D73' }}>
                    {pendingRelayCount} notice(s) need relaying
                  </div>
                </div>
              </div>
              <ChevronRight size={17} color="#6C7D73" />
            </Link>

            <Link
              href="/bhw/reports/"
              className="card card-pad"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                  }}
                >
                  <ClipboardList size={17} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Prepare &amp; submit field report</div>
                  <div style={{ fontSize: 12, color: '#6C7D73' }}>Generate printable LGU report</div>
                </div>
              </div>
              <ChevronRight size={17} color="#6C7D73" />
            </Link>
          </div>
        </div>

        {/* Recent activity */}
        <div>
          <h2 className="font-display" style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 10 }}>
            Recent activity
          </h2>
          <div className="card" style={{ padding: '4px 16px' }}>
            {recentFeed.length === 0 ? (
              <div style={{ padding: '16px 0', fontSize: 13, color: '#6C7D73' }}>
                No activity recorded in {bhwBarangay} yet.
              </div>
            ) : (
              recentFeed.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '12px 0',
                    borderBottom: idx < recentFeed.length - 1 ? '1px solid #EEF3EF' : 'none',
                    fontSize: 13,
                  }}
                >
                  <span style={{ color: '#17231C', fontWeight: 500 }}>{item.title}</span>
                  <span style={{ color: '#6C7D73', fontSize: 12, whiteSpace: 'nowrap' }}>{item.time}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </MobileShell>
  );
}
