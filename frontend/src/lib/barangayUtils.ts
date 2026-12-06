import { Announcement, Barangay, RelayReceipt } from './types';

export function normalizeBarangayName(name?: string): string {
  const raw = (name || '').trim();
  if (!raw || raw.toLowerCase() === 'barangay manguiring') {
    return 'Barangay Manguring';
  }
  return raw;
}

export function sameBarangay(a?: string, b?: string): boolean {
  return normalizeBarangayName(a).toLowerCase() === normalizeBarangayName(b).toLowerCase();
}

export function getBarangayZoneCount(barangayName: string, barangays: Barangay[]): number {
  const found = barangays.find((b) => sameBarangay(b.name, barangayName));
  return Math.max(1, Math.min(20, found?.zoneCount || 7));
}

export function getShortZonesForBarangay(barangayName: string, barangays: Barangay[]): string[] {
  const count = getBarangayZoneCount(barangayName, barangays);
  return Array.from({ length: count }, (_, i) => `Zone ${i + 1}`);
}

export function getFullZonesForBarangay(barangayName: string, barangays: Barangay[]): string[] {
  const norm = normalizeBarangayName(barangayName);
  return getShortZonesForBarangay(norm, barangays).map((z) => `${z}, ${norm}`);
}

export function isAnnouncementForBarangay(ann: Announcement, barangayName: string): boolean {
  const target = (ann.barangay || '').trim();
  if (!target || target.toLowerCase() === 'all barangays') return true;
  return sameBarangay(target, barangayName);
}

export function getRelayReceiptForBarangay(
  ann: Announcement,
  barangayName: string
): RelayReceipt | null {
  const norm = normalizeBarangayName(barangayName);
  if (ann.relayedBarangays) {
    for (const [key, receipt] of Object.entries(ann.relayedBarangays)) {
      if (sameBarangay(key, norm) && receipt) {
        return receipt;
      }
    }
  }
  if (ann.status === 'relayed') {
    const annBrgy = (ann.barangay || '').trim();
    if (!annBrgy || annBrgy.toLowerCase() === 'all barangays' || sameBarangay(annBrgy, norm)) {
      return {
        relayedBy: ann.relayedBy || 'Health Worker',
        relayedAt: ann.relayedAt || '',
        relayNote: ann.relayNote,
      };
    }
  }
  return null;
}

export function isAnnouncementVisibleToParent(
  ann: Announcement,
  parentBarangay: string
): boolean {
  if (!isAnnouncementForBarangay(ann, parentBarangay)) return false;
  if (ann.deliveryMode === 'direct') return true;
  return Boolean(getRelayReceiptForBarangay(ann, parentBarangay));
}
