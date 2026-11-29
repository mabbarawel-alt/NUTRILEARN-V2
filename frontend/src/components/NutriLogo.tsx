'use client';

import React from 'react';
import Link from 'next/link';
import { useNutri } from '@/lib/store';

interface NutriLogoProps {
  variant?: 'stacked' | 'inline';
  size?: 'sm' | 'md' | 'lg';
  href?: string;
}

export function NutriLogo({ variant = 'inline', size = 'md', href }: NutriLogoProps) {
  const { currentUser } = useNutri();

  const targetHref =
    href ??
    (currentUser?.role === 'parent'
      ? '/parent/'
      : currentUser?.role === 'chw'
      ? '/bhw/'
      : currentUser?.role === 'mho'
      ? '/admin/'
      : '/');

  const logoSize =
    variant === 'stacked'
      ? size === 'lg'
        ? 68
        : size === 'sm'
        ? 38
        : 52
      : size === 'lg'
      ? 44
      : size === 'sm'
      ? 30
      : 36;

  const nameHeight =
    variant === 'stacked'
      ? size === 'lg'
        ? 30
        : size === 'sm'
        ? 20
        : 24
      : size === 'lg'
      ? 26
      : size === 'sm'
      ? 18
      : 22;

  return (
    <Link
      href={targetHref}
      aria-label="Go to NutriLearn dashboard"
      title="Go to NutriLearn dashboard"
      style={{
        display: 'inline-flex',
        flexDirection: variant === 'stacked' ? 'column' : 'row',
        alignItems: 'center',
        gap: variant === 'stacked' ? 8 : 8,
        cursor: 'pointer',
        textDecoration: 'none',
        transition: 'opacity 0.15s ease',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/official-logo.png"
        alt="NutriLearn Logo"
        style={{
          width: logoSize,
          height: logoSize,
          objectFit: 'contain',
          display: 'block',
          flexShrink: 0,
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/Name.png"
        alt="NutriLearn"
        style={{
          height: nameHeight,
          width: 'auto',
          objectFit: 'contain',
          display: 'block',
        }}
      />
    </Link>
  );
}
