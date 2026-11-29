'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Monitor,
  Plus,
  Smartphone,
  TrendingUp,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { NutriLogo } from './NutriLogo';
import { useNutri } from '@/lib/store';

interface MobileShellProps {
  role: 'parent' | 'chw';
  children: React.ReactNode;
}

const PREVIEW_KEY = 'nutrilearn_preview_mobile';

export function MobileShell({ role, children }: MobileShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { hydrated, currentUser, signOut, isOnline, pendingSync, canInstallPwa, installPwa } = useNutri();
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewMobile, setPreviewMobile] = useState(false);
  const signingOutRef = useRef(false);

  const handleSignOut = () => {
    signingOutRef.current = true;
    setMenuOpen(false);
    signOut();
    router.replace('/');
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPreviewMobile(sessionStorage.getItem(PREVIEW_KEY) === '1');
    }
  }, []);

  const togglePreviewMode = (nextMobile: boolean) => {
    setPreviewMobile(nextMobile);
    if (typeof window !== 'undefined') {
      if (nextMobile) sessionStorage.setItem(PREVIEW_KEY, '1');
      else sessionStorage.removeItem(PREVIEW_KEY);
    }
    setMenuOpen(false);
  };

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace(signingOutRef.current ? '/' : `/login/?role=${role}`);
    } else if (currentUser.mustChangePassword) {
      router.replace('/change-password/');
    } else if (currentUser.role !== role) {
      if (currentUser.role === 'mho') router.replace('/admin/');
      else if (currentUser.role === 'chw') router.replace('/bhw/');
      else router.replace('/parent/');
    }
  }, [hydrated, currentUser, role, router]);

  if (!hydrated || !currentUser || currentUser.mustChangePassword || currentUser.role !== role) {
    return (
      <div className="mobile-shell-outer">
        <div className="mobile-shell-frame" style={{ padding: 32, justifyContent: 'center', alignItems: 'center' }}>
          <NutriLogo variant="stacked" size="md" />
          <p style={{ marginTop: 12, fontSize: 13, color: '#6C7D73' }}>Loading workspace...</p>
        </div>
      </div>
    );
  }

  const initials =
    currentUser.name
      .split(' ')
      .filter((w) => !w.startsWith('Nurse') && !w.startsWith('Dr.'))
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'NL';

  const parentTabs = [
    { href: '/parent/', label: 'Home', icon: Home, match: (p: string) => p === '/parent' || p === '/parent/' || p.startsWith('/parent/lesson') },
    { href: '/parent/meal-planner/', label: 'Meal Planner', icon: Calendar, match: (p: string) => p.startsWith('/parent/meal-planner') },
    { href: '/parent/try-at-home/', label: 'Try at Home', icon: CheckCircle2, match: (p: string) => p.startsWith('/parent/try-at-home') },
    { href: '/parent/weight-tracker/', label: 'Weight Tracker', icon: TrendingUp, match: (p: string) => p.startsWith('/parent/weight-tracker') },
  ];

  const bhwTabs = [
    { href: '/bhw/', label: 'Dashboard', icon: LayoutDashboard, match: (p: string) => p === '/bhw' || p === '/bhw/' },
    { href: '/bhw/groups/', label: 'Groups', icon: Users, match: (p: string) => p.startsWith('/bhw/groups') },
    { href: '/bhw/announcements/', label: 'Announcements', icon: Megaphone, match: (p: string) => p.startsWith('/bhw/announcements') },
    { href: '/bhw/records/', label: 'Child Records', icon: BookOpen, match: (p: string) => p.startsWith('/bhw/records') },
  ];

  const desktopSidebarNav =
    role === 'parent'
      ? [
          { href: '/parent/', label: 'Home & Modules', icon: Home, match: parentTabs[0].match },
          { href: '/parent/meal-planner/', label: 'Weekly Meal Plan', icon: Calendar, match: parentTabs[1].match },
          { href: '/parent/try-at-home/', label: 'Try It at Home', icon: CheckCircle2, match: parentTabs[2].match },
          { href: '/parent/weight-tracker/', label: 'Weight Tracker', icon: TrendingUp, match: parentTabs[3].match },
        ]
      : [
          { href: '/bhw/', label: 'Dashboard', icon: LayoutDashboard, match: bhwTabs[0].match },
          { href: '/bhw/groups/', label: 'Parent/Guardian Groups', icon: Users, match: bhwTabs[1].match },
          { href: '/bhw/announcements/', label: 'Announcements', icon: Megaphone, match: bhwTabs[2].match },
          { href: '/bhw/records/', label: 'Child Records', icon: BookOpen, match: bhwTabs[3].match },
          { href: '/bhw/reports/', label: 'Field Reports', icon: ClipboardList, match: (p: string) => p.startsWith('/bhw/reports') },
        ];

  const tabs = role === 'parent' ? parentTabs : bhwTabs;

  return (
    <div className={`mobile-shell-outer ${previewMobile ? 'force-mobile' : ''}`}>
      {/* Dedicated Desktop Sidebar for Parent & Health Worker (completely separate from Admin topbar) */}
      <aside className="portal-sidebar no-print" aria-label="Portal Navigation">
        <div>
          <NutriLogo size="md" />

          <div style={{ marginTop: 12, marginBottom: 18 }}>
            {role === 'parent' ? (
              <span className="badge badge-green">Parent / Guardian Portal</span>
            ) : (
              <span className="badge" style={{ background: '#1B5E3F', color: '#FFFFFF' }}>
                Health Worker Portal
              </span>
            )}
          </div>

          {role === 'chw' && (
            <Link
              href="/bhw/records/new/"
              className="btn btn-primary btn-full btn-sm"
              style={{ marginBottom: 14, minHeight: 38 }}
            >
              <Plus size={15} /> New child record
            </Link>
          )}

          <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {desktopSidebarNav.map((item) => {
              const Icon = item.icon;
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`portal-sidebar-link ${active ? 'active' : ''}`}
                >
                  <Icon size={17} strokeWidth={active ? 2.3 : 1.9} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 16, borderTop: '1px solid #EEF3EF' }}>
          {(!isOnline || pendingSync > 0) && (
            <span className="badge badge-amber" style={{ justifyContent: 'center' }}>
              <WifiOff size={12} />
              {!isOnline ? `Offline${pendingSync ? ` · ${pendingSync} queued` : ''}` : `Syncing ${pendingSync}`}
            </span>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: '9999px',
                background: '#1B5E3F',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser.name}
              </div>
              <div style={{ fontSize: 11.5, color: '#6C7D73', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser.location}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => togglePreviewMode(true)}
            className="btn btn-outline btn-sm btn-full"
            style={{ justifyContent: 'flex-start' }}
          >
            <Smartphone size={14} /> Mobile preview
          </button>

          {canInstallPwa && (
            <button
              type="button"
              onClick={installPwa}
              className="btn btn-soft btn-sm btn-full"
              style={{ justifyContent: 'flex-start' }}
            >
              <Download size={14} /> Install App
            </button>
          )}

          <button
            type="button"
            onClick={handleSignOut}
            className="btn btn-outline btn-sm btn-full"
            style={{ justifyContent: 'flex-start', color: '#C53030', borderColor: '#F6D8D8' }}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      <div className="mobile-shell-frame">
        {/* Banner visible on desktop when Mobile Preview is active */}
        {previewMobile && (
          <div className="desktop-preview-banner no-print">
            <span>Mobile Preview (460px)</span>
            <button
              type="button"
              onClick={() => togglePreviewMode(false)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.4)',
                background: 'rgba(255,255,255,0.14)',
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <Monitor size={13} /> Back to Desktop Mode
            </button>
          </div>
        )}

        <header className="mobile-topbar no-print">
          <NutriLogo size="sm" />

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {(!isOnline || pendingSync > 0) && (
              <span
                className="badge badge-amber"
                title="Saved locally and queued for sync"
                style={{ fontSize: 11 }}
              >
                <WifiOff size={12} />
                {!isOnline ? `Offline${pendingSync ? ` · ${pendingSync}` : ''}` : `Syncing ${pendingSync}`}
              </span>
            )}

            {role === 'parent' ? (
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setMenuOpen((o) => !o)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  border: '1px solid #E4EBE6',
                  background: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#17231C',
                }}
              >
                {menuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            ) : (
              <button
                type="button"
                aria-label="Account menu"
                onClick={() => setMenuOpen((o) => !o)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '9999px',
                  border: 'none',
                  background: '#1B5E3F',
                  color: '#FFFFFF',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {initials}
              </button>
            )}
          </div>
        </header>

        {menuOpen && (
          <div
            className="card no-print"
            style={{
              position: 'absolute',
              top: previewMobile ? 96 : 58,
              right: 14,
              zIndex: 50,
              width: 240,
              padding: 12,
              boxShadow: '0 12px 28px rgba(20, 48, 34, 0.14)',
            }}
          >
            <div style={{ padding: '4px 6px 10px', borderBottom: '1px solid #EEF3EF' }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{currentUser.name}</div>
              <div style={{ fontSize: 12, color: '#6C7D73' }}>{currentUser.location}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
              {role === 'chw' && (
                <Link
                  href="/bhw/reports/"
                  onClick={() => setMenuOpen(false)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#17231C',
                  }}
                >
                  <ClipboardList size={15} /> Prepare Field Report
                </Link>
              )}
              {previewMobile && (
                <button
                  type="button"
                  onClick={() => togglePreviewMode(false)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: 'none',
                    background: '#E6F4EC',
                    color: '#1B5E3F',
                    fontSize: 13,
                    fontWeight: 600,
                    textAlign: 'left',
                  }}
                >
                  <Monitor size={15} /> Switch to Desktop Mode
                </button>
              )}
              {canInstallPwa && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    installPwa();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: 'none',
                    background: '#E6F4EC',
                    color: '#1B5E3F',
                    fontSize: 13,
                    fontWeight: 600,
                    textAlign: 'left',
                  }}
                >
                  <Download size={15} /> Install NutriLearn App
                </button>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'transparent',
                  color: '#C53030',
                  fontSize: 13,
                  fontWeight: 600,
                  textAlign: 'left',
                }}
              >
                <LogOut size={15} /> Sign out
              </button>
            </div>
          </div>
        )}

        <main className="mobile-content">{children}</main>

        <nav className="mobile-bottomnav no-print" aria-label="Bottom Navigation">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.match(pathname);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`mobile-nav-item ${active ? 'active' : ''}`}
              >
                <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
