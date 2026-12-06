'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';
import { NutritionModule } from '@/lib/types';

function EditModuleInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const modId = searchParams.get('id') || '';
  const { modules, saveModule } = useNutri();

  const target = modules.find((m) => m.id === modId) || modules[0];

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<NutritionModule['status']>('draft');

  useEffect(() => {
    if (!target) return;
    setTitle(target.title);
    setDescription(target.description);
    setStatus(target.status);
  }, [target]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    const todayStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    await saveModule(
      {
        ...target,
        title: title.trim(),
        description: description.trim(),
        status,
        lastUpdated: todayStr,
      },
      false
    );
    router.push('/admin/content/');
  };

  return (
    <AdminShell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title">
            Edit module
          </h1>
          <p className="page-subtitle">Set up the module and prepare it for review.</p>
        </div>

        <Link href="/admin/content/" className="btn btn-outline btn-sm">
          <ArrowLeft size={14} /> Back
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="card card-pad-lg" style={{ width: '100%', maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field-group">
          <label className="field-label">
            Title <span className="req">*</span>
          </label>
          <input
            type="text"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label">Description</label>
          <textarea
            className="textarea"
            placeholder="Summarize the learning objectives."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label className="field-label">Status</label>
          <select
            className="select"
            value={status}
            onChange={(e) => setStatus(e.target.value as NutritionModule['status'])}
          >
            <option value="draft">Draft</option>
            <option value="review">Review</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div style={{ marginTop: 6 }}>
          <button type="submit" className="btn btn-primary">
            Save draft
          </button>
        </div>
      </form>
    </AdminShell>
  );
}

export default function AdminEditModulePage() {
  return (
    <Suspense fallback={<div style={{ padding: 32 }}>Loading module...</div>}>
      <EditModuleInner />
    </Suspense>
  );
}
