'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useNutri } from '@/lib/store';
import { NutritionModule } from '@/lib/types';

export default function AdminNewModulePage() {
  const router = useRouter();
  const { modules, saveModule } = useNutri();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<NutritionModule['status']>('draft');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const todayStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    await saveModule(
      {
        id: `mod-${Date.now()}`,
        number: `Module ${modules.length + 1}`,
        title: title.trim(),
        version: 'v1.0',
        lessonsCount: 1,
        duration: '20 min',
        lastUpdated: todayStr,
        status,
        description: description.trim() || 'Nutrition learning module aligned with WHO & FNRI.',
        image: '/images/module-malnutrition.jpg',
        lessons: [
          {
            title: `${title.trim()} — Core Guide`,
            content: description.trim() || 'Practical feeding guidance for parents and community health workers.',
          },
        ],
      },
      true
    );
    router.push('/admin/content/');
  };

  return (
    <AdminShell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">ADMINISTRATOR</div>
          <h1 className="page-title">
            New module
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
            placeholder="Enter a module title"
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
