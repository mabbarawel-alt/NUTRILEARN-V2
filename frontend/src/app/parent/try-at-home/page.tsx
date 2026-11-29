'use client';

import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { useNutri } from '@/lib/store';
import { TryAtHomeActivity } from '@/lib/types';

export default function ParentTryAtHomePage() {
  const { currentUser, childrenList, activityLogs, logTryAtHome, tryAtHomeItems } = useNutri();

  const [activeItem, setActiveItem] = useState<TryAtHomeActivity | null>(null);
  const [ingredientsUsed, setIngredientsUsed] = useState('');
  const [childAcceptance, setChildAcceptance] = useState('Finished full serving');
  const [notes, setNotes] = useState('');

  const myChild =
    childrenList.find(
      (c) =>
        c.parentUserId === currentUser?.id ||
        c.parentName.toLowerCase() === (currentUser?.name || '').toLowerCase()
    ) || childrenList[1];

  const myLogs = activityLogs.filter(
    (l) =>
      l.parentUserId === currentUser?.id ||
      l.parentName.toLowerCase() === (currentUser?.name || '').toLowerCase()
  );

  const triedCount = new Set(myLogs.map((l) => l.activityId)).size;

  const openModal = (item: TryAtHomeActivity) => {
    const existing = myLogs.find((l) => l.activityId === item.id);
    setIngredientsUsed(existing?.ingredientsUsed || '');
    setChildAcceptance(existing?.childAcceptance || 'Finished full serving');
    setNotes(existing?.notes || '');
    setActiveItem(item);
  };

  const handleConfirmDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || !currentUser) return;
    const existing = myLogs.find((l) => l.activityId === activeItem.id);
    await logTryAtHome({
      id: existing?.id,
      activityId: activeItem.id,
      activityTitle: activeItem.title,
      parentUserId: currentUser.id,
      parentName: currentUser.name,
      childId: myChild?.id,
      childName: myChild?.name,
      zone: currentUser.location,
      ingredientsUsed: ingredientsUsed.trim(),
      childAcceptance,
      notes: notes.trim(),
    });
    setActiveItem(null);
  };

  return (
    <MobileShell role="parent">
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
          EVERYDAY CARE
        </div>
        <h1 className="font-display" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
          Try It at Home
        </h1>
        <p style={{ fontSize: 13, color: '#D2EDE0', marginTop: 6 }}>
          Try activities shared by your Health Worker. Record what you complete.
        </p>
        <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 700, color: '#FFFFFF' }}>
          {triedCount} of {tryAtHomeItems.length} activities tried
        </div>
      </div>

      <div className="desktop-grid-2">
        {tryAtHomeItems.map((item) => {
          const log = myLogs.find((l) => l.activityId === item.id);
          const isTried = Boolean(log);

          return (
            <div key={item.id} className="card card-pad">
              <div style={{ marginBottom: 8 }}>
                {isTried ? (
                  <span className="badge badge-green">
                    <CheckCircle2 size={12} /> {item.category}
                  </span>
                ) : (
                  <span className="badge badge-neutral">
                    {item.number} &nbsp; {item.category}
                  </span>
                )}
              </div>

              <div style={{ fontWeight: 700, fontSize: 15, color: '#17231C' }}>
                {item.title}
              </div>
              <p style={{ fontSize: 12.5, color: '#6C7D73', marginTop: 3 }}>
                {item.subtitle}
              </p>

              {log?.bhwFeedback && (
                <div className="callout-mint" style={{ marginTop: 10, padding: '8px 10px', fontSize: 12 }}>
                  <strong>{log.evaluatedBy || 'Health Worker'} feedback:</strong> {log.bhwFeedback}
                </div>
              )}

              <button
                type="button"
                onClick={() => openModal(item)}
                className={`btn btn-full ${isTried ? 'btn-outline' : 'btn-soft'}`}
                style={{ marginTop: 12, minHeight: 40 }}
              >
                {isTried ? 'Edit activity' : 'I tried it'}
              </button>
            </div>
          );
        })}
      </div>

      {activeItem && (
        <div className="modal-backdrop" onClick={() => setActiveItem(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <span className="badge badge-green">{activeItem.category}</span>
                <h2 className="font-display" style={{ fontSize: 18, fontWeight: 700, marginTop: 8 }}>
                  {activeItem.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                style={{ border: 'none', background: 'transparent', color: '#4E5F55' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: 13, color: '#4E5F55', marginTop: 8 }}>
              {activeItem.instructions}
            </p>

            <form onSubmit={handleConfirmDone} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
              <div className="field-group">
                <label className="field-label">Ingredients / steps used</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Lugaw with fresh malunggay and egg yolk"
                  value={ingredientsUsed}
                  onChange={(e) => setIngredientsUsed(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label">Child acceptance</label>
                <select
                  className="select"
                  value={childAcceptance}
                  onChange={(e) => setChildAcceptance(e.target.value)}
                >
                  <option value="Finished full serving">Finished full serving</option>
                  <option value="Ate half">Ate half</option>
                  <option value="Tried a few bites">Tried a few bites</option>
                  <option value="Refused — will try again">Refused — will try again</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label">Notes for Health Worker (optional)</label>
                <textarea
                  className="textarea"
                  placeholder="Share how your child responded..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary btn-full">
                Done
              </button>
              <button
                type="button"
                className="btn btn-outline btn-full"
                onClick={() => setActiveItem(null)}
              >
                Cancel
              </button>
            </form>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
