'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  ClipboardList,
  Download,
  FileBarChart2,
  Home,
  LogOut,
  MapPin,
  Megaphone,
  Monitor,
  Plus,
  Smartphone,
  Users,
  WifiOff,
} from 'lucide-react';
import { NutriLogo } from './NutriLogo';
import { useNutri } from '@/lib/store';

const PREVIEW_KEY = 'nutrilearn_preview_mobile';

export function AdminShell({ children }: { children: React.ReactNode }) {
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
      router.replace(signingOutRef.current ? '/' : '/login/?role=mho');
    } else if (currentUser.mustChangePassword) {
      router.replace('/change-password/');
    } else if (currentUser.role !== 'mho') {
      router.replace(currentUser.role === 'chw' ? '/bhw/' : '/parent/');
    }
  }, [hydrated, currentUser, router]);

  if (!hydrated || !currentUser || currentUser.mustChangePassword || currentUser.role !== 'mho') {
    return (
      <div className="mobile-shell-outer">
        <div className="mobile-shell-frame" style={{ padding: 32, justifyContent: 'center', alignItems: 'center' }}>
          <NutriLogo variant="stacked" size="md" />
          <p style={{ marginTop: 12, fontSize: 13, color: '#6C7D73' }}>Loading Administrator Portal...</p>
        </div>
      </div>
    );
  }

  const navItems = [
    { href: '/admin/', label: 'Overview', icon: Home, match: (p: string) => p === '/admin' || p === '/admin/' },
    { href: '/admin/records/', label: 'Field Records', icon: ClipboardList, match: (p: string) => p.startsWith('/admin/records') },
    { href: '/admin/announcements/', label: 'Announcements', icon: Megaphone, match: (p: string) => p.startsWith('/admin/announcements') },
    { href: '/admin/users/', label: 'Users', icon: Users, match: (p: string) => p.startsWith('/admin/users') },
    { href: '/admin/barangays/', label: 'Barangays', icon: MapPin, match: (p: string) => p.startsWith('/admin/barangays') },
    { href: '/admin/content/', label: 'Content', icon: BookOpen, match: (p: string) => p.startsWith('/admin/content') },
    { href: '/admin/reports/', label: 'Reports', icon: FileBarChart2, match: (p: string) => p.startsWith('/admin/reports') },
  ];

  const mobileBottomTabs = [
    { href: '/admin/', label: 'Overview', icon: Home, match: navItems[0].match },
    { href: '/admin/records/', label: 'Records', icon: ClipboardList, match: navItems[1].match },
    { href: '/admin/announcements/', label: 'Notices', icon: Megaphone, match: navItems[2].match },
    { href: '/admin/users/', label: 'Users', icon: Users, match: navItems[3].match },
  ];

  const initials =
    currentUser.name
      .replace(/^Dr\.\s*/i, '')
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'JL';

  return (
    <div className={`mobile-shell-outer ${previewMobile ? 'force-mobile' : ''}`}>
      {/* Desktop Sidebar matching Parent & Health Worker Desktop Mode */}
      <aside className="portal-sidebar no-print" aria-label="Administrator Navigation">
        <div>
          <NutriLogo size="md" />

          <div style={{ marginTop: 12, marginBottom: 18 }}>
            <span className="badge" style={{ background: '#1B5E3F', color: '#FFFFFF' }}>
              Administrator Portal
            </span>
          </div>

          <Link
            href="/admin/announcements/new/"
            className="btn btn-primary btn-full btn-sm"
            style={{ marginBottom: 14, minHeight: 38 }}
          >
            <Plus size={15} /> New announcement
          </Link>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {navItems.map((item) => {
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
                Barangay Manguring Health Office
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
              <span className="badge badge-amber" style={{ fontSize: 11 }}>
                <WifiOff size={12} />
                {!isOnline ? 'Offline' : `${pendingSync}`}
              </span>
            )}
            <button
              type="button"
              aria-label="Administrator menu"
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
              maxWidth: 'calc(100vw - 28px)',
              padding: 12,
              boxShadow: '0 12px 28px rgba(20, 48, 34, 0.14)',
            }}
          >
            <div style={{ padding: '4px 6px 10px', borderBottom: '1px solid #EEF3EF' }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{currentUser.name}</div>
              <div style={{ fontSize: 12, color: '#6C7D73' }}>Barangay Manguring Health Office</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
              <Link
                href="/admin/announcements/new/"
                onClick={() => setMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  background: '#1B5E3F',
                  color: '#FFFFFF',
                }}
              >
                <Plus size={15} /> New announcement
              </Link>
              <Link
                href="/admin/barangays/"
                onClick={() => setMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  background: pathname.startsWith('/admin/barangays') ? '#E6F4EC' : 'transparent',
                  color: pathname.startsWith('/admin/barangays') ? '#1B5E3F' : '#17231C',
                }}
              >
                <MapPin size={15} /> Barangays
              </Link>
              <Link
                href="/admin/content/"
                onClick={() => setMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  background: pathname.startsWith('/admin/content') ? '#E6F4EC' : 'transparent',
                  color: pathname.startsWith('/admin/content') ? '#1B5E3F' : '#17231C',
                }}
              >
                <BookOpen size={15} /> Content Management
              </Link>
              <Link
                href="/admin/reports/"
                onClick={() => setMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  background: pathname.startsWith('/admin/reports') ? '#E6F4EC' : 'transparent',
                  color: pathname.startsWith('/admin/reports') ? '#1B5E3F' : '#17231C',
                }}
              >
                <FileBarChart2 size={15} /> Program Reports
              </Link>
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

        <nav className="mobile-bottomnav no-print" aria-label="Administrator Mobile Navigation">
          {mobileBottomTabs.map((tab) => {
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
