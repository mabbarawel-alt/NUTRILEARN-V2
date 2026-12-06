'use client';

import React, { useState } from 'react';
import { MapPin, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { sameBarangay } from '@/lib/barangayUtils';
import { useNutri } from '@/lib/store';
import { Barangay } from '@/lib/types';

export default function AdminBarangaysPage() {
  const { barangays, users, childrenList, addBarangay, updateBarangay, deleteBarangay } = useNutri();

  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingTarget, setEditingTarget] = useState<Barangay | null>(null);
  const [name, setName] = useState('');
  const [municipality, setMunicipality] = useState('Calabanga, Camarines Sur');
  const [zoneCount, setZoneCount] = useState('7');
  const [formError, setFormError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<Barangay | null>(null);

  const openAddModal = () => {
    setModalMode('add');
    setEditingTarget(null);
    setName('');
    setMunicipality('Calabanga, Camarines Sur');
    setZoneCount('7');
    setFormError('');
  };

  const openEditModal = (brgy: Barangay) => {
    setModalMode('edit');
    setEditingTarget(brgy);
    setName(brgy.name);
    setMunicipality(brgy.municipality || 'Calabanga, Camarines Sur');
    setZoneCount(String(brgy.zoneCount || 7));
    setFormError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const count = Math.max(1, Math.min(20, parseInt(zoneCount, 10) || 7));
    const res =
      modalMode === 'edit' && editingTarget
        ? await updateBarangay(editingTarget.id, name, municipality, count)
        : await addBarangay(name, municipality, count);

    if (!res.ok) {
      setFormError(res.error || 'Could not save barangay.');
      return;
    }
    setModalMode(null);
    setEditingTarget(null);
  };

  return (
    <AdminShell>
      <div className="desktop-row-header">
        <div>
          <div className="eyebrow">MUNICIPAL EXPANSION</div>
          <h1 className="page-title">Barangay registry</h1>
          <p className="page-subtitle">
            Manage enrolled barangays and zone counts across the municipality. Health Workers and Parents are scoped to their assigned barangay.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={openAddModal}>
          <Plus size={16} /> Add barangay
        </button>
      </div>

      {/* Desktop Table */}
      <div className="card desktop-only-block" style={{ overflow: 'hidden' }}>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Barangay</th>
                <th>Municipality</th>
                <th>Zones</th>
                <th>Health Workers</th>
                <th>Parents</th>
                <th>Child Records</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {barangays.map((brgy) => {
                const isPrimary = brgy.id === 'brgy-1' || brgy.name.toLowerCase() === 'barangay manguring';
                const bhwCount = users.filter((u) => u.role === 'chw' && sameBarangay(u.barangay, brgy.name)).length;
                const parentCount = users.filter((u) => u.role === 'parent' && sameBarangay(u.barangay, brgy.name)).length;
                const childCount = childrenList.filter((c) => sameBarangay(c.barangay, brgy.name)).length;

                return (
                  <tr key={brgy.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700 }}>{brgy.name}</span>
                        {isPrimary && (
                          <span className="badge badge-green" style={{ fontSize: 11 }}>
                            <ShieldCheck size={11} /> Primary Pilot
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{brgy.municipality || 'Calabanga, Camarines Sur'}</td>
                    <td>Zones 1–{brgy.zoneCount}</td>
                    <td>{bhwCount}</td>
                    <td>{parentCount}</td>
                    <td>{childCount}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => openEditModal(brgy)}
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        {!isPrimary && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ color: '#C53030', borderColor: '#F6C5C5' }}
                            onClick={() => setConfirmRemove(brgy)}
                          >
                            <Trash2 size={13} /> Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="mobile-only-stack">
        {barangays.map((brgy) => {
          const isPrimary = brgy.id === 'brgy-1' || brgy.name.toLowerCase() === 'barangay manguring';
          const bhwCount = users.filter((u) => u.role === 'chw' && sameBarangay(u.barangay, brgy.name)).length;
          const parentCount = users.filter((u) => u.role === 'parent' && sameBarangay(u.barangay, brgy.name)).length;
          const childCount = childrenList.filter((c) => sameBarangay(c.barangay, brgy.name)).length;

          return (
            <div key={brgy.id} className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ display: 'flex', gap: 10, minWidth: 0, flex: 1 }}>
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
                      flexShrink: 0,
                    }}
                  >
                    <MapPin size={16} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>{brgy.name}</span>
                      {isPrimary && (
                        <span className="badge badge-green" style={{ fontSize: 11 }}>
                          Primary Pilot
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: '#6C7D73' }}>
                      {brgy.municipality || 'Calabanga, Camarines Sur'} · Zones 1–{brgy.zoneCount}
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, background: '#F5F7F5', padding: '8px 10px', borderRadius: 10, fontSize: 12 }}>
                <div>
                  <div style={{ color: '#6C7D73' }}>BHWs</div>
                  <div style={{ fontWeight: 700 }}>{bhwCount}</div>
                </div>
                <div>
                  <div style={{ color: '#6C7D73' }}>Parents</div>
                  <div style={{ fontWeight: 700 }}>{parentCount}</div>
                </div>
                <div>
                  <div style={{ color: '#6C7D73' }}>Children</div>
                  <div style={{ fontWeight: 700 }}>{childCount}</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => openEditModal(brgy)}
                >
                  <Pencil size={13} /> Edit
                </button>
                {!isPrimary && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ color: '#C53030', borderColor: '#F6C5C5' }}
                    onClick={() => setConfirmRemove(brgy)}
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Modal */}
      {modalMode && (
        <div className="modal-backdrop" onClick={() => setModalMode(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="font-display" style={{ fontSize: 19, fontWeight: 700 }}>
                {modalMode === 'edit' ? 'Edit barangay' : 'Add barangay'}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                style={{ border: 'none', background: 'transparent' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
              <div className="field-group">
                <label className="field-label">
                  Barangay name <span className="req">*</span>
                </label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Barangay Belen"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label">Municipality / Province</label>
                <input
                  type="text"
                  className="input"
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label">
                  Number of zones <span className="req">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  className="input"
                  value={zoneCount}
                  onChange={(e) => setZoneCount(e.target.value)}
                  required
                />
                <span className="field-hint">Generates Zone 1 to Zone {zoneCount || 7} in registration and forms.</span>
              </div>

              {formError && <div className="field-error">{formError}</div>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setModalMode(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  {modalMode === 'edit' ? 'Save changes' : 'Add barangay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remove Confirmation Modal */}
      {confirmRemove && (
        <div className="modal-backdrop" onClick={() => setConfirmRemove(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display" style={{ fontSize: 19, fontWeight: 700 }}>
              Remove barangay?
            </h2>
            <p style={{ fontSize: 13.5, color: '#4E5F55', marginTop: 8 }}>
              Remove <strong>{confirmRemove.name}</strong> from the municipality registry? Existing records and accounts will remain stored under their saved barangay name.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmRemove(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ background: '#C53030', color: '#FFFFFF', borderColor: '#C53030' }}
                onClick={async () => {
                  const targetId = confirmRemove.id;
                  setConfirmRemove(null);
                  await deleteBarangay(targetId);
                }}
              >
                <Trash2 size={14} /> Remove barangay
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
