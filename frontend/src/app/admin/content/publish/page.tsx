'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';

function PublishModuleInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const modId = searchParams.get('id') || '';
  const { modules, publishModule } = useNutri();

  const target = modules.find((m) => m.id === modId) || modules[0];

  const handlePublish = async () => {
    if (!target) return;
    await publishModule(target.id);
    router.push('/admin/content/');
  };

  return (
    <AdminShell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title">
            Publish module
          </h1>
          <p className="page-subtitle">Review the module before releasing it to enrolled users.</p>
        </div>

        <Link href="/admin/content/" className="btn btn-outline btn-sm">
          <ArrowLeft size={14} /> Back
        </Link>
      </div>

      <div className="card card-pad-lg" style={{ width: '100%', maxWidth: 520 }}>
        <div style={{ fontWeight: 700, fontSize: 17 }}>Confirm publication</div>
        {target && (
          <div style={{ fontSize: 14, fontWeight: 600, color: '#1B5E3F', marginTop: 6 }}>
            {target.title} ({target.version})
          </div>
        )}
        <p style={{ fontSize: 13.5, color: '#6C7D73', marginTop: 6 }}>
          Publishing makes the module available to enrolled users.
        </p>

        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <Link href="/admin/content/" className="btn btn-outline btn-sm" style={{ padding: '8px 16px' }}>
            Cancel
          </Link>
          <button type="button" onClick={handlePublish} className="btn btn-primary btn-sm" style={{ padding: '8px 18px' }}>
            Publish module
          </button>
        </div>
      </div>
    </AdminShell>
  );
}

export default function AdminPublishModulePage() {
  return (
    <Suspense fallback={<div style={{ padding: 32 }}>Loading...</div>}>
      <PublishModuleInner />
    </Suspense>
  );
}
