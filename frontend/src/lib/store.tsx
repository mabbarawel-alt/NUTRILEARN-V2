'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ActivityLog,
  Announcement,
  AuditLog,
  Barangay,
  CaseLifecycleStatus,
  Child,
  CorrectionRequest,
  MonthlyReport,
  NutritionModule,
  ParentGroupFamily,
  User,
  UserRole,
} from './types';
import {
  SEED_ACTIVITY_LOGS,
  SEED_ANNOUNCEMENTS,
  SEED_BARANGAYS,
  SEED_CHILDREN,
  SEED_MODULES,
  SEED_PARENT_GROUPS,
  SEED_REPORTS,
  SEED_TRY_AT_HOME,
  SEED_USERS,
} from './seedData';
import { hashPassword, verifyPassword } from './security';
import { nutriApi } from './apiClient';
import { normalizeBarangayName, sameBarangay } from './barangayUtils';
import { computeAgeInMonths, getDynamicAgeMonths } from './whoCalculator';

const STORAGE_KEYS = {
  session: 'nutrilearn_session_user_v3',
  users: 'nutrilearn_users_v3',
  children: 'nutrilearn_children_v3',
  groups: 'nutrilearn_groups_v3',
  modules: 'nutrilearn_modules_v3',
  announcements: 'nutrilearn_announcements_v3',
  reports: 'nutrilearn_reports_v3',
  activityLogs: 'nutrilearn_activity_logs_v3',
  corrections: 'nutrilearn_corrections_v3',
  auditLogs: 'nutrilearn_audit_logs_v3',
  lessonProgress: 'nutrilearn_lesson_progress_v3',
  barangays: 'nutrilearn_barangays_v3',
};

const INACTIVITY_LIMIT_MS = 30 * 60 * 1000;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ToastState {
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface NutriContextValue {
  hydrated: boolean;
  currentUser: User | null;
  users: User[];
  barangays: Barangay[];
  childrenList: Child[];
  parentGroups: ParentGroupFamily[];
  modules: NutritionModule[];
  announcements: Announcement[];
  reports: MonthlyReport[];
  activityLogs: ActivityLog[];
  correctionRequests: CorrectionRequest[];
  auditLogs: AuditLog[];
  lessonProgress: Record<string, string[]>;
  isOnline: boolean;
  pendingSync: number;
  canInstallPwa: boolean;
  installPwa: () => Promise<void>;
  toast: ToastState | null;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  signIn: (email: string, password: string, expectedRole: UserRole) => Promise<{ ok: boolean; error?: string; user?: User }>;
  signOut: (reason?: string) => void;
  registerAccount: (payload: {
    role?: UserRole;
    fullName: string;
    barangay?: string;
    zone: string;
    email: string;
    password: string;
    relationship?: string;
    children?: Array<{ fullName: string; birthDate: string; age?: number; ageUnit?: 'Months' | 'Years'; gender: 'Male' | 'Female' }>;
  }) => Promise<{ ok: boolean; error?: string; role?: UserRole }>;
  completePasswordChange: (newPassword: string) => Promise<{ ok: boolean; error?: string; role?: UserRole }>;
  saveChildRecord: (child: Child, isNew: boolean) => Promise<void>;
  saveParentGroup: (group: ParentGroupFamily) => void;
  markChildRecovered: (childId: string, closingNote: string) => Promise<void>;
  reactivateChildCase: (childId: string) => Promise<void>;
  transferFamily: (params: {
    parentName: string;
    parentUserId?: string;
    fromBarangay: string;
    mode: 'barangay' | 'moved_out';
    toBarangay?: string;
    toZone?: string;
    note?: string;
    deactivateAccount?: boolean;
  }) => Promise<void>;
  toggleModuleLessonComplete: (moduleId: string, lessonTitle: string) => void;
  markModuleCompleted: (moduleId: string) => void;
  logTryAtHome: (entry: Omit<ActivityLog, 'id' | 'completedAt' | 'completionDate' | 'status'> & { id?: string }) => Promise<void>;
  evaluateActivityLog: (logId: string, feedback: string) => Promise<void>;
  relayAnnouncement: (annId: string, relayNote: string) => Promise<void>;
  createAnnouncement: (ann: Omit<Announcement, 'id' | 'createdAt' | 'status' | 'authorName'>) => Promise<void>;
  updateAnnouncement: (annId: string, updates: Partial<Omit<Announcement, 'id' | 'createdAt'>>) => Promise<void>;
  saveUserAccount: (user: Partial<User> & { password?: string }, isNew: boolean) => Promise<void>;
  toggleUserStatus: (userId: string) => Promise<void>;
  resetUserPassword: (userId: string, newPassword?: string) => Promise<void>;
  deleteUserAccount: (userId: string) => Promise<void>;
  addBarangay: (name: string, municipality: string, zoneCount: number) => Promise<{ ok: boolean; error?: string }>;
  updateBarangay: (id: string, name: string, municipality: string, zoneCount: number) => Promise<{ ok: boolean; error?: string }>;
  deleteBarangay: (id: string) => Promise<void>;
  saveModule: (mod: NutritionModule, isNew: boolean) => Promise<void>;
  publishModule: (modId: string) => Promise<void>;
  submitFieldReport: (report: Omit<MonthlyReport, 'id' | 'reportId' | 'status'>) => Promise<void>;
  approveReport: (reportId: string, status: MonthlyReport['status']) => Promise<void>;
  createCorrectionRequest: (childId: string, message: string) => Promise<void>;
  resolveCorrectionRequest: (reqId: string) => Promise<void>;
  addAuditLog: (action: string, category: string, details: string) => void;
  tryAtHomeItems: typeof SEED_TRY_AT_HOME;
}

const NutriContext = createContext<NutriContextValue | null>(null);

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota error
  }
}

function normalizeServerChild(raw: Record<string, unknown>): Child {
  const name =
    String(raw.name || `${raw.first_name || ''} ${raw.last_name || ''}`.trim() || 'Child');
  const muacMm = Number(raw.muacMm ?? raw.muac_mm ?? 125);
  const muacCm = Number(raw.muacCm ?? (muacMm ? +(muacMm / 10).toFixed(1) : 12.5));
  const birthDate = String(raw.birthDate || raw.birth_date || '').trim() || undefined;
  const computedAge = computeAgeInMonths(birthDate);
  const ageMonths =
    computedAge !== null ? computedAge : Number(raw.ageMonths ?? raw.age_months ?? 12);
  return {
    id: String(raw.id || `ch-${Date.now()}`),
    name,
    first_name: String(raw.first_name || name.split(' ')[0] || 'Child'),
    last_name: String(raw.last_name || name.split(' ').slice(1).join(' ') || ''),
    birthDate,
    ageMonths,
    ageUnit: (raw.ageUnit as 'Months' | 'Years') || 'Months',
    sex: (raw.sex as 'Male' | 'Female') || 'Male',
    parentUserId: raw.parentUserId ? String(raw.parentUserId) : raw.parent_user_id ? String(raw.parent_user_id) : undefined,
    parentName: String(raw.parentName || raw.parent_name || 'Guardian'),
    parentPhone: String(raw.parentPhone || raw.parent_phone || ''),
    barangay: String(raw.barangay || 'Barangay Manguring'),
    zone: String(raw.zone || 'Zone 1, Barangay Manguring'),
    heightCm: Number(raw.heightCm ?? raw.height_cm ?? 0),
    weightKg: Number(raw.weightKg ?? raw.weight_kg ?? 0),
    muacCm,
    muacMm,
    status: (String(raw.status) === 'Stunted' ? 'At Risk' : (raw.status as Child['status'])) || 'Normal',
    hfaStatus: String(raw.hfaStatus || raw.hfa_status || 'Normal') === 'Stunted' ? 'Normal' : String(raw.hfaStatus || raw.hfa_status || 'Normal'),
    wfaStatus: String(raw.wfaStatus || raw.wfa_status || 'Normal'),
    wfhStatus: String(raw.wfhStatus || raw.wfh_status || 'Normal'),
    muacStatus: String(raw.muacStatus || raw.muac_status || 'Normal'),
    dewormingStatus: String(raw.dewormingStatus || raw.deworming_status || 'Up to Date'),
    dewormingDate: String(raw.dewormingDate || raw.deworming_date || ''),
    dewormingNextDate: String(raw.dewormingNextDate || raw.deworming_next_date || ''),
    improved: Boolean(raw.improved),
    submittedBy: String(raw.submittedBy || raw.submitted_by || 'Nurse Ana Reyes'),
    lastAssessed: String(raw.lastAssessed || raw.last_assessed || '2026-08-22'),
    nextFollowUpDate: raw.nextFollowUpDate ? String(raw.nextFollowUpDate) : undefined,
    notes: String(raw.notes || ''),
    caseStatus: ((raw.caseStatus || raw.case_status || 'Active') as CaseLifecycleStatus),
    caseClosedDate: raw.caseClosedDate ? String(raw.caseClosedDate) : raw.case_closed_date ? String(raw.case_closed_date) : undefined,
    caseCloseNote: raw.caseCloseNote ? String(raw.caseCloseNote) : raw.case_close_note ? String(raw.case_close_note) : undefined,
    transferredFrom: raw.transferredFrom ? String(raw.transferredFrom) : raw.transferred_from ? String(raw.transferred_from) : undefined,
    transferredAt: raw.transferredAt ? String(raw.transferredAt) : raw.transferred_at ? String(raw.transferred_at) : undefined,
    growthRecords: Array.isArray(raw.growthRecords) ? raw.growthRecords : [],
    dewormingRecords: Array.isArray(raw.dewormingRecords) ? raw.dewormingRecords : [],
    followUps: Array.isArray(raw.followUps) ? raw.followUps : [],
    assignedModules: Array.isArray(raw.assignedModules) ? raw.assignedModules : ['mod-malnutrition', 'mod-feeding'],
    completedModules: Array.isArray(raw.completedModules) ? raw.completedModules : [],
  };
}

const REMOVED_DEMO_PARENT_NAMES = new Set([
  'ana reyes',
  'grace tolentino',
  'cristina vega',
  'rose dela cruz',
  'linda mendoza',
  'joanna bautista',
  'mama',
  'bb santos',
]);
const REMOVED_DEMO_USER_IDS = new Set(['usr-4', 'usr-6']);
const REMOVED_DEMO_CHILD_IDS = new Set(['ch-4', 'ch-5', 'ch-6', 'ch-101', 'ch-103', 'ch-104', 'ch-105', 'ch-106', 'ch-107']);
const REMOVED_DEMO_GROUP_IDS = new Set(['pgg-2', 'pgg-3', 'pgg-4', 'pgg-5', 'pgg-6', 'pgg-7']);

function sanitizeUsersList(list: User[]): User[] {
  return list.filter((u) => {
    if (u.role !== 'parent') return true;
    const normName = (u.name || '').trim().toLowerCase();
    return !REMOVED_DEMO_USER_IDS.has(u.id) && !REMOVED_DEMO_PARENT_NAMES.has(normName);
  });
}

function withDynamicChildAge(child: Child): Child {
  const dynamicAge = getDynamicAgeMonths(child);
  return dynamicAge !== child.ageMonths ? { ...child, ageMonths: dynamicAge } : child;
}

function sanitizeChildrenList(list: Child[]): Child[] {
  return list
    .filter((c) => {
      const normParent = (c.parentName || '').trim().toLowerCase();
      return !REMOVED_DEMO_CHILD_IDS.has(c.id) && !REMOVED_DEMO_PARENT_NAMES.has(normParent);
    })
    .map((c) =>
      withDynamicChildAge(
        String(c.status) === 'Stunted' || String(c.hfaStatus) === 'Stunted'
          ? { ...c, status: String(c.status) === 'Stunted' ? 'At Risk' : c.status, hfaStatus: 'Normal' }
          : c
      )
    );
}

function filterConnectedChildren(children: Child[], usersList: User[]): Child[] {
  const parents = usersList.filter((u) => u.role === 'parent');
  const validIds = new Set(parents.map((p) => p.id));
  const validNames = new Set(parents.map((p) => (p.name || '').trim().toLowerCase()).filter(Boolean));
  return children.filter((c) => {
    if (c.parentUserId) return validIds.has(c.parentUserId);
    const normParent = (c.parentName || '').trim().toLowerCase();
    return Boolean(normParent && validNames.has(normParent));
  });
}

function filterConnectedGroups(groups: ParentGroupFamily[], usersList: User[]): ParentGroupFamily[] {
  const validNames = new Set(
    usersList
      .filter((u) => u.role === 'parent')
      .map((p) => (p.name || '').trim().toLowerCase())
      .filter(Boolean)
  );
  return groups.filter((g) => {
    if (g.childId && REMOVED_DEMO_CHILD_IDS.has(g.childId)) return false;
    const normParent = (g.parentName || '').trim().toLowerCase();
    return Boolean(normParent && validNames.has(normParent));
  });
}

function withDynamicGroupAges(groups: ParentGroupFamily[], children: Child[]): ParentGroupFamily[] {
  return groups.map((g) => {
    const linked =
      (g.childId && children.find((c) => c.id === g.childId)) ||
      children.find(
        (c) =>
          sameBarangay(c.barangay, g.barangay) &&
          c.parentName.toLowerCase() === g.parentName.toLowerCase()
      );
    const dob = linked?.birthDate || g.childBirthDate;
    const dynamicAge = dob ? computeAgeInMonths(dob) : null;
    if (dynamicAge !== null) {
      return {
        ...g,
        childBirthDate: dob,
        childAgeMonths: dynamicAge,
      };
    }
    return g;
  });
}

function sanitizeParentGroupsList(list: ParentGroupFamily[]): ParentGroupFamily[] {
  return list.filter((g) => {
    const normParent = (g.parentName || '').trim().toLowerCase();
    if (REMOVED_DEMO_GROUP_IDS.has(g.id) || REMOVED_DEMO_PARENT_NAMES.has(normParent)) {
      return false;
    }
    if (g.childId && REMOVED_DEMO_CHILD_IDS.has(g.childId)) {
      return false;
    }
    return true;
  });
}

function sanitizeModulesList(list: NutritionModule[]): NutritionModule[] {
  return list.map((m) => {
    if (m.id === 'mod-stunting-2026') {
      return SEED_MODULES.find((s) => s.id === 'mod-iycf-2026') || m;
    }
    if (/stunt/i.test(m.title) || /stunt/i.test(m.description) || m.lessons.some((l) => /stunt/i.test(l.title) || /stunt/i.test(l.content))) {
      return SEED_MODULES.find((s) => s.id === m.id) || m;
    }
    return m;
  });
}

function sanitizeAnnouncementsList(list: Announcement[]): Announcement[] {
  return list.map((a) => ({
    ...a,
    content: (a.content || '').replace(/at risk or stunted/gi, 'at risk or underweight'),
  }));
}

export function NutriProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>(SEED_USERS);
  const [barangays, setBarangays] = useState<Barangay[]>(SEED_BARANGAYS);
  const [childrenList, setChildrenList] = useState<Child[]>(() => sanitizeChildrenList(SEED_CHILDREN));
  const [parentGroups, setParentGroups] = useState<ParentGroupFamily[]>(() =>
    withDynamicGroupAges(SEED_PARENT_GROUPS, sanitizeChildrenList(SEED_CHILDREN))
  );
  const [modules, setModules] = useState<NutritionModule[]>(SEED_MODULES);
  const [announcements, setAnnouncements] = useState<Announcement[]>(SEED_ANNOUNCEMENTS);
  const [reports, setReports] = useState<MonthlyReport[]>(SEED_REPORTS);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(SEED_ACTIVITY_LOGS);
  const [correctionRequests, setCorrectionRequests] = useState<CorrectionRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [lessonProgress, setLessonProgress] = useState<Record<string, string[]>>({
    'mod-malnutrition': [
      'Wasting vs Underweight: Understanding Growth Failure',
      'The First 1,000 Days Window',
      'Micronutrient Deficiencies',
      'Reading Child Growth Charts',
      'Catch-up Growth Actions at Home',
    ],
    'mod-feeding': [
      'Exclusive Breastfeeding (0–6 Months)',
      'Starting Solids at Exactly 6 Months',
      'Thick Porridge vs Watery Lugaw',
    ],
    'mod-meals': [
      'Pinggang Pinoy for Toddlers',
      'Malunggay: Free Backyard Superfood',
    ],
  });
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState(0);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Initial hydrate from localStorage + Service Worker + Backend sync
  useEffect(() => {
    const storedSession = readStorage<User | null>(STORAGE_KEYS.session, null);
    if (storedSession && (storedSession.id === 'usr-admin' || storedSession.email.toLowerCase() === 'mho@nutrilearn.ph')) {
      storedSession.isSuperAdmin = true;
    }
    setCurrentUser(storedSession);

    const storedUsers = sanitizeUsersList(
      readStorage<User[]>(STORAGE_KEYS.users, SEED_USERS).map((u) =>
        u.id === 'usr-admin' || u.email.toLowerCase() === 'mho@nutrilearn.ph'
          ? { ...u, isSuperAdmin: true, mustChangePassword: false }
          : u
      )
    );
    writeStorage(STORAGE_KEYS.users, storedUsers);
    setUsers(storedUsers);
    setBarangays(readStorage<Barangay[]>(STORAGE_KEYS.barangays, SEED_BARANGAYS));
    const storedChildren = filterConnectedChildren(
      sanitizeChildrenList(readStorage<Child[]>(STORAGE_KEYS.children, SEED_CHILDREN)),
      storedUsers
    );
    writeStorage(STORAGE_KEYS.children, storedChildren);
    setChildrenList(storedChildren);
    const storedGroups = withDynamicGroupAges(
      filterConnectedGroups(
        sanitizeParentGroupsList(readStorage<ParentGroupFamily[]>(STORAGE_KEYS.groups, SEED_PARENT_GROUPS)),
        storedUsers
      ),
      storedChildren
    );
    writeStorage(STORAGE_KEYS.groups, storedGroups);
    setParentGroups(storedGroups);
    setModules(sanitizeModulesList(readStorage<NutritionModule[]>(STORAGE_KEYS.modules, SEED_MODULES)));
    setAnnouncements(sanitizeAnnouncementsList(readStorage<Announcement[]>(STORAGE_KEYS.announcements, SEED_ANNOUNCEMENTS)));
    setReports(readStorage<MonthlyReport[]>(STORAGE_KEYS.reports, SEED_REPORTS));
    setActivityLogs(readStorage<ActivityLog[]>(STORAGE_KEYS.activityLogs, SEED_ACTIVITY_LOGS));
    setCorrectionRequests(readStorage<CorrectionRequest[]>(STORAGE_KEYS.corrections, []));
    setAuditLogs(readStorage<AuditLog[]>(STORAGE_KEYS.auditLogs, []));
    setLessonProgress(
      readStorage<Record<string, string[]>>(STORAGE_KEYS.lessonProgress, {
        'mod-malnutrition': SEED_MODULES[0].lessons.map((l) => l.title),
        'mod-feeding': SEED_MODULES[1].lessons.slice(0, 3).map((l) => l.title),
        'mod-meals': SEED_MODULES[2].lessons.slice(0, 2).map((l) => l.title),
      })
    );
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    setPendingSync(nutriApi.pendingCount());
    setHydrated(true);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    let isDisposed = false;
    let syncInFlight = false;
    let lastSyncAt = 0;

    const syncFromServer = async (force = false) => {
      if (isDisposed || typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (syncInFlight) return;
      if (!force && Date.now() - lastSyncAt < 8000) return;

      syncInFlight = true;
      try {
        const healthy = await nutriApi.checkHealth();
        if (!healthy || isDisposed) return;
        lastSyncAt = Date.now();

        const [srvUsers, srvChildren, srvAnns, srvReports, srvCorrections, srvAudit, srvModules, srvActivityLogs, srvBarangays, srvGroups] =
          await Promise.all([
            nutriApi.getJson<User[]>('/users'),
            nutriApi.getJson<Record<string, unknown>[]>('/children'),
            nutriApi.getJson<Announcement[]>('/announcements'),
            nutriApi.getJson<MonthlyReport[]>('/reports'),
            nutriApi.getJson<CorrectionRequest[]>('/correction-requests'),
            nutriApi.getJson<AuditLog[]>('/audit-logs'),
            nutriApi.getJson<NutritionModule[]>('/modules'),
            nutriApi.getJson<ActivityLog[]>('/activity-logs'),
            nutriApi.getJson<Barangay[]>('/barangays'),
            nutriApi.getJson<ParentGroupFamily[]>('/groups'),
          ]);
        if (isDisposed) return;

        const pendingQueue = nutriApi.getQueue();
        const hasPending = (prefix: string) => pendingQueue.some((q) => q.path.startsWith(prefix));

        let authoritativeUsersSnapshot: User[] | null = null;
        if (Array.isArray(srvUsers) && srvUsers.length > 0 && !pendingQueue.some((q) => q.method === 'PUT' && q.path.startsWith('/users')) && !pendingQueue.some((q) => q.method === 'DELETE' && q.path.startsWith('/users'))) {
          const pendingUserMarkers = new Set(
            pendingQueue
              .filter((q) => q.method === 'POST' && (q.path.startsWith('/users') || q.path.startsWith('/auth/register')))
              .flatMap((q) => {
                const b = (q.body || {}) as Record<string, unknown>;
                return [String(b.id || ''), String(b.email || '').toLowerCase()].filter(Boolean);
              })
          );
          const sanitizedSrvUsers = sanitizeUsersList(
            srvUsers.map((srvU) => {
              const srvEmail = (srvU.email || '').toLowerCase();
              return {
                ...srvU,
                email: srvEmail || srvU.email,
                isSuperAdmin: Boolean(
                  srvU.isSuperAdmin ||
                    srvU.id === 'usr-admin' ||
                    srvEmail === 'mho@nutrilearn.ph'
                ),
              };
            })
          );
          authoritativeUsersSnapshot = sanitizedSrvUsers;
          setUsers((prev) => {
            const merged = sanitizedSrvUsers.map((srvU) => {
              const srvEmail = (srvU.email || '').toLowerCase();
              const localMatch = prev.find(
                (lu) => lu.id === srvU.id || (srvEmail && lu.email.toLowerCase() === srvEmail)
              );
              const combined: User = {
                ...(localMatch || {}),
                ...srvU,
                isSuperAdmin: Boolean(
                  srvU.isSuperAdmin ||
                    localMatch?.isSuperAdmin ||
                    srvU.id === 'usr-admin' ||
                    srvEmail === 'mho@nutrilearn.ph'
                ),
              };
              if (localMatch?.passwordHash && !combined.passwordHash) {
                combined.passwordHash = localMatch.passwordHash;
                combined.passwordSalt = localMatch.passwordSalt;
                combined.passwordAlgo = localMatch.passwordAlgo;
                combined.passwordIterations = localMatch.passwordIterations;
              }
              return combined;
            });
            // Only preserve local-only users that are still queued for offline upload
            for (const lu of prev) {
              const luEmail = (lu.email || '').toLowerCase();
              const existsOnServer = merged.some(
                (mu) => mu.id === lu.id || (luEmail && mu.email.toLowerCase() === luEmail)
              );
              if (!existsOnServer && (pendingUserMarkers.has(lu.id) || (luEmail && pendingUserMarkers.has(luEmail)))) {
                merged.push(lu);
              }
            }
            const sanitizedMerged = sanitizeUsersList(merged);
            writeStorage(STORAGE_KEYS.users, sanitizedMerged);
            return sanitizedMerged;
          });

          const activeSess = readStorage<User | null>(STORAGE_KEYS.session, null);
          if (activeSess) {
            const sessEmail = (activeSess.email || '').toLowerCase();
            const matchedServerUser = sanitizedSrvUsers.find(
              (su) => su.id === activeSess.id || (sessEmail && su.email.toLowerCase() === sessEmail)
            );
            if (matchedServerUser) {
              if (matchedServerUser.status !== 'Active') {
                setCurrentUser(null);
                writeStorage(STORAGE_KEYS.session, null);
              } else {
                const refreshedSession: User = { ...activeSess, ...matchedServerUser };
                delete refreshedSession.passwordHash;
                delete refreshedSession.passwordSalt;
                setCurrentUser(refreshedSession);
                writeStorage(STORAGE_KEYS.session, refreshedSession);
              }
            } else if (!pendingUserMarkers.has(activeSess.id) && !(sessEmail && pendingUserMarkers.has(sessEmail))) {
              setCurrentUser(null);
              writeStorage(STORAGE_KEYS.session, null);
            }
          }
        }
        let latestChildrenSnapshot: Child[] | null = null;
        const activeUsersRef = authoritativeUsersSnapshot || sanitizeUsersList(readStorage<User[]>(STORAGE_KEYS.users, SEED_USERS));
        if (Array.isArray(srvChildren) && !hasPending('/children') && !hasPending('/families/transfer')) {
          const normalized = filterConnectedChildren(
            sanitizeChildrenList(srvChildren.map(normalizeServerChild)),
            activeUsersRef
          );
          latestChildrenSnapshot = normalized;
          setChildrenList(normalized);
          writeStorage(STORAGE_KEYS.children, normalized);
        }
        if (Array.isArray(srvAnns) && (srvAnns.length > 0 || !hasPending('/announcements')) && !hasPending('/announcements')) {
          const cleanedAnns = sanitizeAnnouncementsList(srvAnns);
          setAnnouncements(cleanedAnns);
          writeStorage(STORAGE_KEYS.announcements, cleanedAnns);
        }
        if (Array.isArray(srvReports) && srvReports.length > 0 && !hasPending('/reports')) {
          setReports(srvReports);
          writeStorage(STORAGE_KEYS.reports, srvReports);
        }
        if (Array.isArray(srvCorrections) && !hasPending('/correction-requests')) {
          setCorrectionRequests(srvCorrections);
          writeStorage(STORAGE_KEYS.corrections, srvCorrections);
        }
        if (Array.isArray(srvAudit) && !hasPending('/audit-logs')) {
          setAuditLogs(srvAudit);
          writeStorage(STORAGE_KEYS.auditLogs, srvAudit);
        }
        if (Array.isArray(srvModules) && srvModules.length > 0 && !hasPending('/modules')) {
          const cleanedMods = sanitizeModulesList(srvModules);
          setModules(cleanedMods);
          writeStorage(STORAGE_KEYS.modules, cleanedMods);
        }
        if (Array.isArray(srvActivityLogs) && srvActivityLogs.length > 0 && !hasPending('/activity-logs')) {
          setActivityLogs(srvActivityLogs);
          writeStorage(STORAGE_KEYS.activityLogs, srvActivityLogs);
        }
        if (Array.isArray(srvBarangays) && srvBarangays.length > 0 && !hasPending('/barangays')) {
          const normalizedBrgys = srvBarangays.map((b) => ({
            ...b,
            name: normalizeBarangayName(b.name),
            municipality: b.municipality || 'Calabanga, Camarines Sur',
            zoneCount: b.zoneCount || 7,
          }));
          setBarangays(normalizedBrgys);
          writeStorage(STORAGE_KEYS.barangays, normalizedBrgys);
        }
        if (Array.isArray(srvGroups) && srvGroups.length > 0 && !hasPending('/groups') && !hasPending('/families/transfer')) {
          const refChildren = latestChildrenSnapshot || sanitizeChildrenList(readStorage<Child[]>(STORAGE_KEYS.children, SEED_CHILDREN));
          const sanitizedGroups = withDynamicGroupAges(
            filterConnectedGroups(sanitizeParentGroupsList(srvGroups), activeUsersRef),
            refChildren
          );
          setParentGroups(sanitizedGroups);
          writeStorage(STORAGE_KEYS.groups, sanitizedGroups);
        }
      } finally {
        syncInFlight = false;
      }
    };

    const onOnline = async () => {
      setIsOnline(true);
      const flushed = await nutriApi.flushQueue();
      if (flushed > 0) {
        showToast(`Synced ${flushed} offline record(s) to server.`, 'success');
      }
      setPendingSync(nutriApi.pendingCount());
      void syncFromServer(true);
    };
    const onOffline = () => {
      setIsOnline(false);
      setPendingSync(nutriApi.pendingCount());
    };
    const onFocus = () => {
      if (navigator.onLine) void syncFromServer(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncFromServer(false);
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const unsub = nutriApi.subscribe(() => {
      setPendingSync(nutriApi.pendingCount());
    });

    // Background hydrate on mount + periodic refresh while online & visible
    void syncFromServer(true);
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncFromServer(false);
      }
    }, 25000);

    return () => {
      isDisposed = true;
      window.clearInterval(pollTimer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsub();
    };
  }, [showToast]);

  const addAuditLog = useCallback(
    (action: string, category: string, details: string) => {
      const entry: AuditLog = {
        id: `aud-${Date.now()}`,
        actor: currentUser?.name || 'System',
        action,
        category,
        details,
        createdAt: new Date().toISOString(),
      };
      setAuditLogs((prev) => {
        const next = [entry, ...prev].slice(0, 200);
        writeStorage(STORAGE_KEYS.auditLogs, next);
        return next;
      });
      nutriApi.send('POST', '/audit-logs', entry);
    },
    [currentUser]
  );

  const signOut = useCallback(
    (reason?: string) => {
      setCurrentUser(null);
      if (typeof window !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.session);
      }
      if (reason) {
        showToast(reason, 'info');
      }
    },
    [showToast]
  );

  // 30-minute inactivity timeout (Chapter 2.2 Security & Privacy)
  useEffect(() => {
    if (!currentUser) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        signOut('Session timed out after 30 minutes of inactivity.');
      }, INACTIVITY_LIMIT_MS);
    };
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [currentUser, signOut]);

  const signIn = useCallback(
    async (email: string, password: string, expectedRole: UserRole) => {
      const normEmail = email.trim().toLowerCase();
      if (!normEmail || !password) {
        return { ok: false, error: 'Email and password are required.' };
      }

      // 1. Try server login first when online
      const serverRes = await nutriApi.directPost<{ user: User }>('/auth/login', {
        email: normEmail,
        password,
        role: expectedRole,
      });
      if (serverRes.ok && serverRes.data?.user) {
        const loggedUser = {
          ...serverRes.data.user,
          isSuperAdmin: Boolean(
            serverRes.data.user.isSuperAdmin ||
              serverRes.data.user.id === 'usr-admin' ||
              serverRes.data.user.email.toLowerCase() === 'mho@nutrilearn.ph'
          ),
        };
        setCurrentUser(loggedUser);
        writeStorage(STORAGE_KEYS.session, loggedUser);
        addAuditLog('User Login', 'Authentication', `${loggedUser.name} (${loggedUser.role}) signed in`);
        return { ok: true, user: loggedUser };
      }
      if (serverRes.status === 401 || serverRes.status === 403) {
        return { ok: false, error: serverRes.detail || 'Incorrect email or password.' };
      }

      // 2. Offline / local fallback verification
      const matched = users.find(
        (u) => u.email.toLowerCase() === normEmail || u.name.toLowerCase() === normEmail
      );
      if (!matched || !verifyPassword(password, matched)) {
        return { ok: false, error: 'Incorrect email or password.' };
      }
      if (matched.status !== 'Active') {
        return { ok: false, error: 'This account is deactivated. Contact the Municipal Health Office.' };
      }
      if (matched.role !== expectedRole) {
        return { ok: false, error: 'This account is registered under a different role.' };
      }
      const cleanUser: User = { ...matched };
      delete cleanUser.passwordHash;
      delete cleanUser.passwordSalt;
      setCurrentUser(cleanUser);
      writeStorage(STORAGE_KEYS.session, cleanUser);
      return { ok: true, user: cleanUser };
    },
    [users, addAuditLog]
  );

  const registerAccount = useCallback(
    async (payload: {
      role?: UserRole;
      fullName: string;
      barangay?: string;
      zone: string;
      email: string;
      password: string;
      relationship?: string;
      children?: Array<{ fullName: string; birthDate: string; age?: number; ageUnit?: 'Months' | 'Years'; gender: 'Male' | 'Female' }>;
    }) => {
      if (payload.role && payload.role !== 'parent') {
        return {
          ok: false,
          error: 'Public registration is restricted to Parent/Guardian accounts only.',
        };
      }

      const email = payload.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        return { ok: false, error: 'An account with this email already exists.' };
      }

      const assignedBarangay = normalizeBarangayName(payload.barangay);
      const shortZone = payload.zone.split(',')[0].trim() || 'Zone 1';
      const fullLocation = `${shortZone}, ${assignedBarangay}`;

      const pwdMeta = hashPassword(payload.password);
      const userId = `usr-${Date.now()}`;
      const newUser: User = {
        id: userId,
        name: payload.fullName.trim(),
        email,
        role: 'parent',
        displayRole: 'Parent/Guardian',
        relationship: payload.relationship,
        location: fullLocation,
        zone: shortZone,
        barangay: assignedBarangay,
        status: 'Active',
        lastLogin: 'Today',
        registeredDate: new Date().toISOString().split('T')[0],
        isSuperAdmin: false,
        mustChangePassword: false,
        ...pwdMeta,
      };

      const newChildren: Child[] = (payload.children || [])
        .filter((c) => c.fullName.trim())
        .map((c, idx) => {
          const computedAge = computeAgeInMonths(c.birthDate);
          const fallbackAge = c.ageUnit === 'Years' ? (c.age || 0) * 12 : (c.age || 0);
          const ageMonths = computedAge !== null ? computedAge : fallbackAge;
          return {
            id: `ch-${Date.now()}-${idx}`,
            name: c.fullName.trim(),
            birthDate: c.birthDate || '',
            ageMonths,
            ageUnit: 'Months',
            sex: c.gender,
            parentUserId: userId,
            parentName: newUser.name,
            parentPhone: email,
            barangay: assignedBarangay,
            zone: fullLocation,
            heightCm: 0,
            weightKg: 0,
            muacCm: 0,
            muacMm: 0,
            status: 'Normal',
            dewormingStatus: 'Pending Check',
            improved: false,
            submittedBy: 'Self-registered',
            lastAssessed: new Date().toISOString().split('T')[0],
            notes: 'Registered by Parent/Guardian. A Health Worker will record height and weight.',
            growthRecords: [],
            assignedModules: ['mod-malnutrition', 'mod-feeding', 'mod-meals'],
            completedModules: [],
          };
        });

      const nextUsers = [...users, newUser];
      setUsers(nextUsers);
      writeStorage(STORAGE_KEYS.users, nextUsers);

      if (newChildren.length > 0) {
        const nextChildren = [...newChildren, ...childrenList];
        setChildrenList(nextChildren);
        writeStorage(STORAGE_KEYS.children, nextChildren);

        const newGroupEntries: ParentGroupFamily[] = newChildren.map((ch, idx) => ({
          id: `pgg-${Date.now()}-${idx}`,
          parentName: newUser.name,
          parentEmail: email,
          barangay: assignedBarangay,
          zone: shortZone,
          childId: ch.id,
          childName: ch.name,
          childBirthDate: ch.birthDate,
          childAgeMonths: ch.ageMonths,
          status: 'Stable',
          actionsTried: 0,
          actionsTotal: 5,
          lastActive: 'Today',
          assignedModules: ['mod-malnutrition', 'mod-feeding'],
          actionsList: [
            { title: "Serve malunggay with tonight's dinner", tried: false, date: null },
            { title: 'Prepare a thick, nutrient-rich porridge', tried: false, date: null },
            { title: 'Wash hands before the next meal', tried: false, date: null },
            { title: 'Add an affordable local protein', tried: false, date: null },
            { title: 'Offer a nutritious snack between meals', tried: false, date: null },
          ],
        }));
        const nextGroups = [...newGroupEntries, ...parentGroups];
        setParentGroups(nextGroups);
        writeStorage(STORAGE_KEYS.groups, nextGroups);
        for (const grp of newGroupEntries) {
          nutriApi.send('POST', '/groups', grp, `grp-${grp.id}`);
        }
      }

      const registerBody = {
        ...payload,
        id: userId,
        barangay: assignedBarangay,
        zone: fullLocation,
        role: 'parent',
        registeredDate: newUser.registeredDate,
        children: (payload.children || [])
          .filter((c) => c.fullName.trim())
          .map((c, idx) => ({
            ...c,
            id: newChildren[idx]?.id || `ch-${Date.now()}-${idx}`,
          })),
      };
      const res = await nutriApi.directPost<{ user: User; children: Record<string, unknown>[] }>('/auth/register', registerBody);
      if (!res.ok && res.status === 0) {
        nutriApi.enqueue('POST', '/auth/register', registerBody, `reg-${email}`);
      } else if (res.ok && res.data?.user) {
        const srvUser = { ...newUser, ...res.data.user };
        const syncedUsers = nextUsers.map((u) => (u.id === userId ? srvUser : u));
        setUsers(syncedUsers);
        writeStorage(STORAGE_KEYS.users, syncedUsers);
        if (Array.isArray(res.data.children) && res.data.children.length > 0) {
          const srvChildren = res.data.children.map(normalizeServerChild);
          const mergedKids = childrenList.filter((c) => !newChildren.some((nc) => nc.id === c.id));
          const finalKids = sanitizeChildrenList([...srvChildren, ...mergedKids]);
          setChildrenList(finalKids);
          writeStorage(STORAGE_KEYS.children, finalKids);
        }
      }

      const cleanSession = { ...newUser };
      delete cleanSession.passwordHash;
      delete cleanSession.passwordSalt;
      setCurrentUser(cleanSession);
      writeStorage(STORAGE_KEYS.session, cleanSession);
      showToast('Parent account created! Welcome to NutriLearn.', 'success');
      return { ok: true, role: 'parent' as UserRole };
    },
    [users, childrenList, parentGroups, showToast]
  );

  const saveChildRecord = useCallback(
    async (rawChild: Child, isNew: boolean) => {
      const child = withDynamicChildAge(rawChild);
      setChildrenList((prev) => {
        const next = isNew
          ? [child, ...prev]
          : prev.map((c) => (c.id === child.id ? child : c));
        writeStorage(STORAGE_KEYS.children, next);
        return next;
      });

      if (isNew) {
        await nutriApi.send('POST', '/children', child, `child-new-${child.id}`);
        addAuditLog('Created Child Record', 'Field Monitoring', `Added ${child.name} (${child.zone})`);
      } else {
        await nutriApi.send('PUT', `/children/${encodeURIComponent(child.id)}`, child, `child-upd-${child.id}`);
        addAuditLog('Updated Child Record', 'Field Monitoring', `Updated ${child.name} (${child.weightKg}kg, ${child.heightCm}cm)`);
      }
      showToast('Child record saved and shared with Administrator.', 'success');
    },
    [addAuditLog, showToast]
  );

  const saveParentGroup = useCallback((group: ParentGroupFamily) => {
    setParentGroups((prev) => {
      const exists = prev.some((g) => g.id === group.id);
      const next = exists ? prev.map((g) => (g.id === group.id ? group : g)) : [group, ...prev];
      writeStorage(STORAGE_KEYS.groups, next);
      return next;
    });
    nutriApi.send('POST', '/groups', group, `grp-${group.id}`);
  }, []);

  const markChildRecovered = useCallback(
    async (childId: string, closingNote: string) => {
      const targetChild = childrenList.find((c) => c.id === childId);
      if (!targetChild) return;
      const today = new Date().toISOString().split('T')[0];
      const noteText = closingNote.trim() || 'Recovered normal nutritional status.';
      const updatedChild: Child = {
        ...targetChild,
        status: 'Improved',
        improved: true,
        caseStatus: 'Recovered',
        caseClosedDate: today,
        caseCloseNote: noteText,
      };

      const nextChildren = childrenList.map((c) => (c.id === childId ? updatedChild : c));
      setChildrenList(nextChildren);
      writeStorage(STORAGE_KEYS.children, nextChildren);
      await nutriApi.send('PUT', `/children/${encodeURIComponent(childId)}`, updatedChild, `child-rec-${childId}`);

      const parentHasOtherActiveChildren = nextChildren.some(
        (c) =>
          c.id !== childId &&
          (c.caseStatus || 'Active') === 'Active' &&
          sameBarangay(c.barangay, targetChild.barangay) &&
          ((targetChild.parentUserId && c.parentUserId === targetChild.parentUserId) ||
            c.parentName.toLowerCase() === targetChild.parentName.toLowerCase())
      );

      if (!parentHasOtherActiveChildren) {
        const affectedGroups: ParentGroupFamily[] = [];
        const nextGroups = parentGroups.map((g) => {
          const matches =
            sameBarangay(g.barangay, targetChild.barangay) &&
            (g.childId === childId || g.parentName.toLowerCase() === targetChild.parentName.toLowerCase());
          if (!matches) return g;
          const updatedGrp: ParentGroupFamily = {
            ...g,
            status: 'Improving',
            caseStatus: 'Recovered',
            caseClosedDate: today,
            caseCloseNote: noteText,
          };
          affectedGroups.push(updatedGrp);
          return updatedGrp;
        });
        setParentGroups(nextGroups);
        writeStorage(STORAGE_KEYS.groups, nextGroups);
        for (const grp of affectedGroups) {
          await nutriApi.send('POST', '/groups', grp, `grp-${grp.id}`);
        }
      }

      addAuditLog('Marked Child Recovered', 'Case Graduation', `${targetChild.name} graduated (${targetChild.barangay})`);
      showToast(`${targetChild.name} marked as Recovered and archived.`, 'success');
    },
    [childrenList, parentGroups, addAuditLog, showToast]
  );

  const reactivateChildCase = useCallback(
    async (childId: string) => {
      const targetChild = childrenList.find((c) => c.id === childId);
      if (!targetChild) return;
      const updatedChild: Child = {
        ...targetChild,
        caseStatus: 'Active',
        caseClosedDate: '',
        caseCloseNote: '',
      };

      const nextChildren = childrenList.map((c) => (c.id === childId ? updatedChild : c));
      setChildrenList(nextChildren);
      writeStorage(STORAGE_KEYS.children, nextChildren);
      await nutriApi.send('PUT', `/children/${encodeURIComponent(childId)}`, updatedChild, `child-react-${childId}`);

      const affectedGroups: ParentGroupFamily[] = [];
      const nextGroups = parentGroups.map((g) => {
        const matches =
          sameBarangay(g.barangay, targetChild.barangay) &&
          (g.childId === childId || g.parentName.toLowerCase() === targetChild.parentName.toLowerCase());
        if (!matches) return g;
        const updatedGrp: ParentGroupFamily = {
          ...g,
          caseStatus: 'Active',
          caseClosedDate: '',
          caseCloseNote: '',
        };
        affectedGroups.push(updatedGrp);
        return updatedGrp;
      });
      setParentGroups(nextGroups);
      writeStorage(STORAGE_KEYS.groups, nextGroups);
      for (const grp of affectedGroups) {
        await nutriApi.send('POST', '/groups', grp, `grp-${grp.id}`);
      }

      addAuditLog('Reactivated Case', 'Case Graduation', `Restored ${targetChild.name} to active monitoring`);
      showToast(`${targetChild.name} restored to active monitoring.`, 'info');
    },
    [childrenList, parentGroups, addAuditLog, showToast]
  );

  const transferFamily = useCallback(
    async (params: {
      parentName: string;
      parentUserId?: string;
      fromBarangay: string;
      mode: 'barangay' | 'moved_out';
      toBarangay?: string;
      toZone?: string;
      note?: string;
      deactivateAccount?: boolean;
    }) => {
      const today = new Date().toISOString().split('T')[0];
      const fromBrgy = normalizeBarangayName(params.fromBarangay);
      const normParent = params.parentName.trim().toLowerCase();
      const shortZone = (params.toZone || 'Zone 1').split(',')[0].trim() || 'Zone 1';
      const toBrgy = normalizeBarangayName(params.toBarangay);
      const noteText = (params.note || '').trim();
      const deactivate = params.deactivateAccount !== false;

      const matchesParent = (nameVal?: string, brgyVal?: string, uidVal?: string) => {
        if (params.parentUserId && uidVal && uidVal === params.parentUserId) return true;
        return Boolean(normParent && (nameVal || '').trim().toLowerCase() === normParent && sameBarangay(brgyVal, fromBrgy));
      };

      const nextUsers = users.map((u) => {
        if (u.role !== 'parent' || !matchesParent(u.name, u.barangay, u.id)) return u;
        if (params.mode === 'barangay') {
          return { ...u, barangay: toBrgy, zone: shortZone, location: `${shortZone}, ${toBrgy}` };
        }
        return deactivate ? { ...u, status: 'Inactive' as const } : u;
      });
      setUsers(nextUsers);
      writeStorage(STORAGE_KEYS.users, nextUsers);

      const nextChildren = childrenList.map((c) => {
        if (!matchesParent(c.parentName, c.barangay, c.parentUserId)) return c;
        if (params.mode === 'barangay') {
          return {
            ...c,
            barangay: toBrgy,
            zone: `${shortZone}, ${toBrgy}`,
            transferredFrom: fromBrgy,
            transferredAt: today,
            caseCloseNote: noteText || c.caseCloseNote,
          };
        }
        return {
          ...c,
          caseStatus: 'Moved Out' as const,
          caseClosedDate: today,
          caseCloseNote: noteText || `Moved out of municipality from ${fromBrgy}`,
        };
      });
      setChildrenList(nextChildren);
      writeStorage(STORAGE_KEYS.children, nextChildren);

      const nextGroups = parentGroups.map((g) => {
        if (!matchesParent(g.parentName, g.barangay)) return g;
        if (params.mode === 'barangay') {
          return {
            ...g,
            barangay: toBrgy,
            zone: shortZone,
            transferredFrom: fromBrgy,
            transferredAt: today,
          };
        }
        return {
          ...g,
          caseStatus: 'Moved Out' as const,
          caseClosedDate: today,
          caseCloseNote: noteText || `Moved out of municipality from ${fromBrgy}`,
        };
      });
      setParentGroups(nextGroups);
      writeStorage(STORAGE_KEYS.groups, nextGroups);

      await nutriApi.send('POST', '/families/transfer', {
        ...params,
        fromBarangay: fromBrgy,
        toBarangay: toBrgy,
        toZone: shortZone,
        actorName: currentUser?.name || 'Health Worker',
      });

      if (params.mode === 'barangay') {
        addAuditLog('Transferred Family Barangay', 'Case Management', `Moved ${params.parentName} to ${shortZone}, ${toBrgy}`);
        showToast(`${params.parentName} and family transferred to ${toBrgy}.`, 'success');
      } else {
        addAuditLog('Archived Moved-Out Family', 'Case Management', `Marked ${params.parentName} (${fromBrgy}) as Moved Out`);
        showToast(`${params.parentName} marked as Moved Out of Municipality.`, 'info');
      }
    },
    [users, childrenList, parentGroups, currentUser, addAuditLog, showToast]
  );

  const toggleModuleLessonComplete = useCallback((moduleId: string, lessonTitle: string) => {
    setLessonProgress((prev) => {
      const current = prev[moduleId] || [];
      const exists = current.includes(lessonTitle);
      const updated = exists ? current.filter((t) => t !== lessonTitle) : [...current, lessonTitle];
      const next = { ...prev, [moduleId]: updated };
      writeStorage(STORAGE_KEYS.lessonProgress, next);
      return next;
    });
  }, []);

  const markModuleCompleted = useCallback(
    (moduleId: string) => {
      const mod = modules.find((m) => m.id === moduleId);
      if (!mod) return;
      setLessonProgress((prev) => {
        const next = { ...prev, [moduleId]: mod.lessons.map((l) => l.title) };
        writeStorage(STORAGE_KEYS.lessonProgress, next);
        return next;
      });
      showToast(`Completed module: ${mod.title}`, 'success');
    },
    [modules, showToast]
  );

  const logTryAtHome = useCallback(
    async (entry: Omit<ActivityLog, 'id' | 'completedAt' | 'completionDate' | 'status'> & { id?: string }) => {
      const now = new Date();
      const record: ActivityLog = {
        ...entry,
        id: entry.id || `log-${Date.now()}`,
        completedAt: now.toISOString(),
        completionDate: now.toISOString().split('T')[0],
        status: 'Pending Review',
      };
      setActivityLogs((prev) => {
        const exists = prev.some((l) => l.activityId === record.activityId && l.parentUserId === record.parentUserId);
        const next = exists
          ? prev.map((l) => (l.activityId === record.activityId && l.parentUserId === record.parentUserId ? { ...l, ...record } : l))
          : [record, ...prev];
        writeStorage(STORAGE_KEYS.activityLogs, next);
        return next;
      });
      await nutriApi.send('POST', '/activity-logs', record, `act-${record.activityId}-${record.parentUserId}`);
      showToast('Try It at Home activity recorded!', 'success');
    },
    [showToast]
  );

  const evaluateActivityLog = useCallback(
    async (logId: string, feedback: string) => {
      let updated: ActivityLog | null = null;
      setActivityLogs((prev) => {
        const next = prev.map((l) => {
          if (l.id === logId) {
            updated = {
              ...l,
              status: 'Evaluated',
              bhwFeedback: feedback,
              evaluatedBy: currentUser?.name || 'Health Worker',
            };
            return updated;
          }
          return l;
        });
        writeStorage(STORAGE_KEYS.activityLogs, next);
        return next;
      });
      if (updated) {
        await nutriApi.send('POST', '/activity-logs', updated, `act-eval-${logId}`);
      }
      showToast('Feedback saved for parent.', 'success');
    },
    [currentUser, showToast]
  );

  const relayAnnouncement = useCallback(
    async (annId: string, relayNote: string) => {
      const relayer = currentUser?.name || 'Nurse Ana Reyes';
      const brgy = normalizeBarangayName(currentUser?.barangay);
      const today = new Date().toISOString().split('T')[0];
      setAnnouncements((prev) => {
        const next = prev.map((a) => {
          if (a.id !== annId) return a;
          const nextRelayedBarangays = {
            ...(a.relayedBarangays || {}),
            [brgy]: { relayedBy: relayer, relayedAt: today, relayNote },
          };
          const isSingleBrgy = (a.barangay || '').toLowerCase() !== 'all barangays';
          return {
            ...a,
            relayedBarangays: nextRelayedBarangays,
            status: isSingleBrgy ? ('relayed' as const) : a.status,
            relayedBy: relayer,
            relayedAt: today,
            relayNote,
          };
        });
        writeStorage(STORAGE_KEYS.announcements, next);
        return next;
      });
      await nutriApi.send(
        'PUT',
        `/announcements/${encodeURIComponent(annId)}/relay`,
        { barangay: brgy, relayedBy: relayer, relayedAt: today, relayNote },
        `relay-${annId}-${brgy}`
      );
      addAuditLog('Relayed Announcement', 'Announcements', `Relayed notice ${annId} for ${brgy}`);
      showToast(`Announcement relayed to ${brgy} families.`, 'success');
    },
    [currentUser, addAuditLog, showToast]
  );

  const createAnnouncement = useCallback(
    async (ann: Omit<Announcement, 'id' | 'createdAt' | 'status' | 'authorName'>) => {
      const isDirect = ann.deliveryMode === 'direct';
      const item: Announcement = {
        ...ann,
        deliveryMode: ann.deliveryMode || 'relay',
        id: `ann-${Date.now()}`,
        status: isDirect ? 'relayed' : 'pending',
        authorName: currentUser?.name || 'Dr. Jose Lim',
        createdAt: new Date().toISOString(),
      };
      setAnnouncements((prev) => {
        const next = [item, ...prev];
        writeStorage(STORAGE_KEYS.announcements, next);
        return next;
      });
      await nutriApi.send('POST', '/announcements', item, `ann-${item.id}`);
      addAuditLog('Posted Announcement', 'Announcements', `Posted "${item.title}" (${item.barangay})`);
      showToast(
        isDirect ? 'Announcement sent directly to Parents/Guardians.' : 'Announcement posted to Health Workers.',
        'success'
      );
    },
    [currentUser, addAuditLog, showToast]
  );

  const updateAnnouncement = useCallback(
    async (annId: string, updates: Partial<Omit<Announcement, 'id' | 'createdAt'>>) => {
      const existing = announcements.find((a) => a.id === annId);
      const mergedPayload = existing ? { ...existing, ...updates } : { id: annId, ...updates };
      setAnnouncements((prev) => {
        const next = prev.map((a) => (a.id === annId ? { ...a, ...updates } : a));
        writeStorage(STORAGE_KEYS.announcements, next);
        return next;
      });
      await nutriApi.send('PUT', `/announcements/${encodeURIComponent(annId)}`, mergedPayload, `ann-edit-${annId}`);
      addAuditLog('Updated Announcement', 'Announcements', `Updated "${updates.title || annId}"`);
      showToast('Announcement updated.', 'success');
    },
    [announcements, addAuditLog, showToast]
  );

  const saveUserAccount = useCallback(
    async (userData: Partial<User> & { password?: string }, isNew: boolean) => {
      const roleLabels: Record<UserRole, string> = {
        parent: 'Parent/Guardian',
        chw: 'Health Worker',
        mho: 'Administrator',
      };
      const role = (userData.role || 'chw') as UserRole;

      if (role === 'mho' && !currentUser?.isSuperAdmin) {
        showToast('Only the Super Admin can create or assign Administrator accounts.', 'error');
        return;
      }

      if (isNew) {
        const tempPass = userData.password || 'Temp1234!';
        const pwd = hashPassword(tempPass);
        const mustChange = role === 'chw' || role === 'mho';
        const newUser: User = {
          id: `usr-${Date.now()}`,
          name: userData.name || 'New User',
          email: (userData.email || '').toLowerCase(),
          role,
          displayRole: roleLabels[role],
          location: userData.location || 'Zone 1, Barangay Manguring',
          zone: userData.zone || 'Zone 1',
          barangay: userData.barangay ? normalizeBarangayName(userData.barangay) : 'Barangay Manguring',
          status: 'Active',
          lastLogin: 'Never',
          registeredDate: new Date().toISOString().split('T')[0],
          isSuperAdmin: false,
          mustChangePassword: mustChange,
          ...pwd,
        };
        setUsers((prev) => {
          const next = [...prev, newUser];
          writeStorage(STORAGE_KEYS.users, next);
          return next;
        });
        await nutriApi.send('POST', '/users', {
          ...newUser,
          password: tempPass,
          actorUserId: currentUser?.id,
        });
        addAuditLog('Created User Account', 'User Management', `Created ${newUser.name} (${roleLabels[role]})`);
        showToast(
          mustChange
            ? `${roleLabels[role]} created. Temporary password must be changed on first login.`
            : 'User account created.',
          'success'
        );
      } else if (userData.id) {
        const targetExisting = users.find((u) => u.id === userData.id);
        if (targetExisting?.role === 'mho' && !currentUser?.isSuperAdmin) {
          showToast('Only the Super Admin can modify Administrator accounts.', 'error');
          return;
        }
        const mergedUser = {
          ...(targetExisting || {}),
          ...userData,
          displayRole: roleLabels[role],
        };
        setUsers((prev) => {
          const next = prev.map((u) =>
            u.id === userData.id ? { ...u, ...mergedUser } : u
          );
          writeStorage(STORAGE_KEYS.users, next);
          return next;
        });
        if (currentUser && currentUser.id === userData.id) {
          const nextSess = { ...currentUser, ...mergedUser };
          delete nextSess.passwordHash;
          delete nextSess.passwordSalt;
          setCurrentUser(nextSess);
          writeStorage(STORAGE_KEYS.session, nextSess);
        }
        await nutriApi.send('PUT', `/users/${encodeURIComponent(userData.id)}`, {
          ...mergedUser,
          actorUserId: currentUser?.id,
        });
        addAuditLog('Updated User Account', 'User Management', `Updated ${userData.name || userData.id}`);
        showToast('User changes saved.', 'success');
      }
    },
    [currentUser, users, addAuditLog, showToast]
  );

  const toggleUserStatus = useCallback(
    async (userId: string) => {
      const target = users.find((u) => u.id === userId);
      if (target?.isSuperAdmin) {
        showToast('The Super Admin account cannot be deactivated.', 'error');
        return;
      }
      if (target?.role === 'mho' && !currentUser?.isSuperAdmin) {
        showToast('Only the Super Admin can manage Administrator accounts.', 'error');
        return;
      }
      let nextStatus: 'Active' | 'Inactive' = 'Active';
      let targetName = '';
      setUsers((prev) => {
        const next = prev.map((u) => {
          if (u.id === userId) {
            nextStatus = u.status === 'Active' ? 'Inactive' : 'Active';
            targetName = u.name;
            return { ...u, status: nextStatus };
          }
          return u;
        });
        writeStorage(STORAGE_KEYS.users, next);
        return next;
      });
      await nutriApi.send('PUT', `/users/${encodeURIComponent(userId)}`, {
        ...(target || {}),
        status: nextStatus,
        actorUserId: currentUser?.id,
      });
      addAuditLog('Account Status Changed', 'User Management', `${targetName} set to ${nextStatus}`);
      showToast(`${targetName} is now ${nextStatus}.`, 'info');
    },
    [currentUser, users, addAuditLog, showToast]
  );

  const resetUserPassword = useCallback(
    async (userId: string, newPassword = 'Temp1234!') => {
      const target = users.find((u) => u.id === userId);
      if (target?.role === 'mho' && !currentUser?.isSuperAdmin) {
        showToast('Only the Super Admin can reset Administrator passwords.', 'error');
        return;
      }
      const pwd = hashPassword(newPassword);
      const requireChange = target ? target.role !== 'parent' : true;
      setUsers((prev) => {
        const next = prev.map((u) =>
          u.id === userId ? { ...u, ...pwd, mustChangePassword: requireChange } : u
        );
        writeStorage(STORAGE_KEYS.users, next);
        return next;
      });
      await nutriApi.send('PUT', `/users/${encodeURIComponent(userId)}`, {
        ...(target || {}),
        password: newPassword,
        mustChangePassword: requireChange,
        actorUserId: currentUser?.id,
      });
      addAuditLog('Password Reset', 'User Management', `Reset password for user ${userId}`);
      showToast(`Temporary password reset to "${newPassword}".`, 'success');
    },
    [currentUser, users, addAuditLog, showToast]
  );

  const deleteUserAccount = useCallback(
    async (userId: string) => {
      const target = users.find((u) => u.id === userId);
      if (!target) return;
      if (
        target.isSuperAdmin ||
        target.id === 'usr-admin' ||
        target.email.toLowerCase() === 'mho@nutrilearn.ph'
      ) {
        showToast('The Super Admin account cannot be removed.', 'error');
        return;
      }
      if (currentUser && target.id === currentUser.id) {
        showToast('You cannot remove your own signed-in account.', 'error');
        return;
      }
      if (target.role === 'mho' && !currentUser?.isSuperAdmin) {
        showToast('Only the Super Admin can remove Administrator accounts.', 'error');
        return;
      }

      setUsers((prev) => {
        const next = prev.filter((u) => u.id !== userId);
        writeStorage(STORAGE_KEYS.users, next);
        return next;
      });
      if (target.role === 'parent') {
        const normTargetName = (target.name || '').trim().toLowerCase();
        setChildrenList((prev) => {
          const next = prev.filter((c) => {
            if (c.parentUserId) return c.parentUserId !== userId;
            return !(c.parentName.trim().toLowerCase() === normTargetName && sameBarangay(c.barangay, target.barangay));
          });
          writeStorage(STORAGE_KEYS.children, next);
          return next;
        });
        setParentGroups((prev) => {
          const next = prev.filter(
            (g) => !(g.parentName.trim().toLowerCase() === normTargetName && sameBarangay(g.barangay, target.barangay))
          );
          writeStorage(STORAGE_KEYS.groups, next);
          return next;
        });
      }
      await nutriApi.send(
        'DELETE',
        `/users/${encodeURIComponent(userId)}?actor_user_id=${encodeURIComponent(currentUser?.id || '')}&email=${encodeURIComponent(target.email || '')}`
      );
      addAuditLog('Removed User Account', 'User Management', `Removed ${target.name} (${target.email})`);
      showToast(`Removed account for ${target.name}.`, 'info');
    },
    [currentUser, users, addAuditLog, showToast]
  );

  const addBarangay = useCallback(
    async (name: string, municipality: string, zoneCount: number) => {
      const normName = normalizeBarangayName(name);
      if (!name.trim()) {
        return { ok: false, error: 'Barangay name is required.' };
      }
      if (barangays.some((b) => sameBarangay(b.name, normName))) {
        return { ok: false, error: 'This barangay already exists.' };
      }
      const clampedZones = Math.max(1, Math.min(20, Number(zoneCount) || 7));
      const newBrgy: Barangay = {
        id: `brgy-${Date.now()}`,
        name: normName,
        municipality: municipality.trim() || 'Calabanga, Camarines Sur',
        zoneCount: clampedZones,
        createdAt: new Date().toISOString().split('T')[0],
      };
      setBarangays((prev) => {
        const next = [...prev, newBrgy];
        writeStorage(STORAGE_KEYS.barangays, next);
        return next;
      });
      await nutriApi.send('POST', '/barangays', newBrgy, `brgy-new-${newBrgy.id}`);
      addAuditLog('Added Barangay', 'Barangay Management', `Added ${newBrgy.name} (${clampedZones} zones)`);
      showToast(`${newBrgy.name} added to municipality registry.`, 'success');
      return { ok: true };
    },
    [barangays, addAuditLog, showToast]
  );

  const updateBarangay = useCallback(
    async (id: string, name: string, municipality: string, zoneCount: number) => {
      const normName = normalizeBarangayName(name);
      if (!name.trim()) {
        return { ok: false, error: 'Barangay name is required.' };
      }
      if (barangays.some((b) => b.id !== id && sameBarangay(b.name, normName))) {
        return { ok: false, error: 'Another barangay with this name already exists.' };
      }
      const existing = barangays.find((b) => b.id === id);
      if (!existing) {
        return { ok: false, error: 'Barangay not found.' };
      }
      const oldName = existing.name;
      const clampedZones = Math.max(1, Math.min(20, Number(zoneCount) || 7));
      const nextMuni = municipality.trim() || 'Calabanga, Camarines Sur';

      setBarangays((prev) => {
        const next = prev.map((b) =>
          b.id === id ? { ...b, name: normName, municipality: nextMuni, zoneCount: clampedZones } : b
        );
        writeStorage(STORAGE_KEYS.barangays, next);
        return next;
      });

      if (!sameBarangay(oldName, normName)) {
        setUsers((prev) => {
          const next = prev.map((u) =>
            sameBarangay(u.barangay, oldName)
              ? { ...u, barangay: normName, location: u.zone ? `${u.zone}, ${normName}` : normName }
              : u
          );
          writeStorage(STORAGE_KEYS.users, next);
          return next;
        });
        setChildrenList((prev) => {
          const next = prev.map((c) =>
            sameBarangay(c.barangay, oldName)
              ? { ...c, barangay: normName, zone: `${c.zone.split(',')[0].trim()}, ${normName}` }
              : c
          );
          writeStorage(STORAGE_KEYS.children, next);
          return next;
        });
        setParentGroups((prev) => {
          const next = prev.map((g) =>
            sameBarangay(g.barangay, oldName) ? { ...g, barangay: normName } : g
          );
          writeStorage(STORAGE_KEYS.groups, next);
          return next;
        });
        setAnnouncements((prev) => {
          const next = prev.map((a) =>
            sameBarangay(a.barangay, oldName) ? { ...a, barangay: normName } : a
          );
          writeStorage(STORAGE_KEYS.announcements, next);
          return next;
        });
        setReports((prev) => {
          const next = prev.map((r) =>
            sameBarangay(r.barangay, oldName) ? { ...r, barangay: normName } : r
          );
          writeStorage(STORAGE_KEYS.reports, next);
          return next;
        });
      }

      await nutriApi.send(
        'PUT',
        `/barangays/${encodeURIComponent(id)}`,
        { name: normName, municipality: nextMuni, zoneCount: clampedZones },
        `brgy-upd-${id}`
      );
      addAuditLog('Updated Barangay', 'Barangay Management', `Updated ${normName} (${clampedZones} zones)`);
      showToast(`${normName} updated.`, 'success');
      return { ok: true };
    },
    [barangays, addAuditLog, showToast]
  );

  const deleteBarangay = useCallback(
    async (id: string) => {
      const target = barangays.find((b) => b.id === id);
      if (!target) return;
      if (target.id === 'brgy-1' || target.name.toLowerCase() === 'barangay manguring') {
        showToast('Primary pilot barangay (Barangay Manguring) cannot be removed.', 'error');
        return;
      }
      setBarangays((prev) => {
        const next = prev.filter((b) => b.id !== id);
        writeStorage(STORAGE_KEYS.barangays, next);
        return next;
      });
      await nutriApi.send('DELETE', `/barangays/${encodeURIComponent(id)}`);
      addAuditLog('Removed Barangay', 'Barangay Management', `Removed ${target.name}`);
      showToast(`Removed ${target.name}.`, 'info');
    },
    [barangays, addAuditLog, showToast]
  );

  const completePasswordChange = useCallback(
    async (newPassword: string) => {
      if (!currentUser) {
        return { ok: false, error: 'You must be signed in to update your password.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'New password must be at least 6 characters.' };
      }

      const pwd = hashPassword(newPassword);
      const updatedSession: User = {
        ...currentUser,
        mustChangePassword: false,
      };

      setUsers((prev) => {
        const next = prev.map((u) =>
          u.id === currentUser.id ? { ...u, ...pwd, mustChangePassword: false } : u
        );
        writeStorage(STORAGE_KEYS.users, next);
        return next;
      });
      setCurrentUser(updatedSession);
      writeStorage(STORAGE_KEYS.session, updatedSession);

      const res = await nutriApi.directPost<{ user: User }>('/auth/change-password', {
        userId: currentUser.id,
        email: currentUser.email,
        newPassword,
        updatedAt: new Date().toISOString(),
      });
      if (!res.ok && res.status === 0) {
        nutriApi.enqueue(
          'POST',
          '/auth/change-password',
          { userId: currentUser.id, email: currentUser.email, newPassword },
          `pwchg-${currentUser.id}`
        );
      }

      addAuditLog('Password Updated', 'Security', `${currentUser.name} completed first-login password change`);
      showToast('Password updated successfully!', 'success');
      return { ok: true, role: currentUser.role };
    },
    [currentUser, addAuditLog, showToast]
  );

  const saveModule = useCallback(
    async (mod: NutritionModule, isNew: boolean) => {
      setModules((prev) => {
        const next = isNew ? [...prev, mod] : prev.map((m) => (m.id === mod.id ? mod : m));
        writeStorage(STORAGE_KEYS.modules, next);
        return next;
      });
      if (isNew) {
        await nutriApi.send('POST', '/modules', mod);
        addAuditLog('Created Learning Module', 'Content', `Created ${mod.title}`);
      } else {
        await nutriApi.send('PUT', `/modules/${encodeURIComponent(mod.id)}`, mod);
        addAuditLog('Updated Learning Module', 'Content', `Updated ${mod.title}`);
      }
      showToast('Module saved.', 'success');
    },
    [addAuditLog, showToast]
  );

  const publishModule = useCallback(
    async (modId: string) => {
      const todayStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      setModules((prev) => {
        const next = prev.map((m) =>
          m.id === modId ? { ...m, status: 'published' as const, lastUpdated: todayStr } : m
        );
        writeStorage(STORAGE_KEYS.modules, next);
        return next;
      });
      await nutriApi.send('PUT', `/modules/${encodeURIComponent(modId)}`, { status: 'published', lastUpdated: todayStr });
      addAuditLog('Published Module', 'Content', `Published module ${modId}`);
      showToast('Module published and visible to enrolled users.', 'success');
    },
    [addAuditLog, showToast]
  );

  const submitFieldReport = useCallback(
    async (report: Omit<MonthlyReport, 'id' | 'reportId' | 'status'>) => {
      const code = `REP-${new Date().getFullYear()}-${String(reports.length + 101)}`;
      const item: MonthlyReport = {
        ...report,
        id: code,
        reportId: code,
        status: 'Pending Review',
      };
      setReports((prev) => {
        const next = [item, ...prev];
        writeStorage(STORAGE_KEYS.reports, next);
        return next;
      });
      await nutriApi.send('POST', '/reports', item, `rep-${code}`);
      addAuditLog('Submitted Field Report', 'Reporting', `Submitted ${code} (${report.reportPeriod})`);
      showToast('Field report submitted to Municipal Health Office.', 'success');
    },
    [reports.length, addAuditLog, showToast]
  );

  const approveReport = useCallback(
    async (reportId: string, status: MonthlyReport['status']) => {
      setReports((prev) => {
        const next = prev.map((r) => (r.id === reportId || r.reportId === reportId ? { ...r, status } : r));
        writeStorage(STORAGE_KEYS.reports, next);
        return next;
      });
      await nutriApi.send('PUT', `/reports/${encodeURIComponent(reportId)}`, { status });
      addAuditLog('Report Reviewed', 'Reporting', `Report ${reportId} marked ${status}`);
      showToast(`Report marked as ${status}.`, 'success');
    },
    [addAuditLog, showToast]
  );

  const createCorrectionRequest = useCallback(
    async (childId: string, message: string) => {
      const child = childrenList.find((c) => c.id === childId);
      if (!child) return;
      const item: CorrectionRequest = {
        id: `cr-${Date.now()}`,
        childId: child.id,
        childName: child.name,
        barangay: child.barangay,
        assignedTo: child.submittedBy || 'Nurse Ana Reyes',
        message,
        requestedBy: currentUser?.name || 'Dr. Jose Lim',
        requestedAt: new Date().toISOString(),
        status: 'Open',
      };
      setCorrectionRequests((prev) => {
        const next = [item, ...prev];
        writeStorage(STORAGE_KEYS.corrections, next);
        return next;
      });
      await nutriApi.send('POST', '/correction-requests', item, `cr-${item.id}`);
      addAuditLog('Requested Data Correction', 'Data Quality', `Flagged ${child.name}: ${message}`);
      showToast(`Correction request sent to ${item.assignedTo}.`, 'success');
    },
    [childrenList, currentUser, addAuditLog, showToast]
  );

  const resolveCorrectionRequest = useCallback(
    async (reqId: string) => {
      setCorrectionRequests((prev) => {
        const next = prev.map((r) => (r.id === reqId ? { ...r, status: 'Resolved' as const } : r));
        writeStorage(STORAGE_KEYS.corrections, next);
        return next;
      });
      await nutriApi.send('PUT', `/correction-requests/${encodeURIComponent(reqId)}`, { status: 'Resolved' });
      showToast('Data correction marked resolved.', 'success');
    },
    [showToast]
  );

  const installPwa = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const res = await installEvent.userChoice;
    if (res.outcome === 'accepted') {
      setInstallEvent(null);
      showToast('NutriLearn installed on your device!', 'success');
    }
  }, [installEvent, showToast]);

  return (
    <NutriContext.Provider
      value={{
        hydrated,
        currentUser,
        users,
        barangays,
        childrenList,
        parentGroups,
        modules,
        announcements,
        reports,
        activityLogs,
        correctionRequests,
        auditLogs,
        lessonProgress,
        isOnline,
        pendingSync,
        canInstallPwa: Boolean(installEvent),
        installPwa,
        toast,
        showToast,
        signIn,
        signOut,
        registerAccount,
        completePasswordChange,
        saveChildRecord,
        saveParentGroup,
        markChildRecovered,
        reactivateChildCase,
        transferFamily,
        toggleModuleLessonComplete,
        markModuleCompleted,
        logTryAtHome,
        evaluateActivityLog,
        relayAnnouncement,
        createAnnouncement,
        updateAnnouncement,
        saveUserAccount,
        toggleUserStatus,
        resetUserPassword,
        deleteUserAccount,
        addBarangay,
        updateBarangay,
        deleteBarangay,
        saveModule,
        publishModule,
        submitFieldReport,
        approveReport,
        createCorrectionRequest,
        resolveCorrectionRequest,
        addAuditLog,
        tryAtHomeItems: SEED_TRY_AT_HOME,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 78,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 80,
            background: toast.tone === 'error' ? '#9B2C2C' : toast.tone === 'info' ? '#1E3A5F' : '#1B5E3F',
            color: '#FFFFFF',
            padding: '10px 18px',
            borderRadius: 12,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
            maxWidth: '90vw',
            textAlign: 'center',
          }}
        >
          {toast.message}
        </div>
      )}
    </NutriContext.Provider>
  );
}

export function useNutri() {
  const ctx = useContext(NutriContext);
  if (!ctx) {
    throw new Error('useNutri must be used within NutriProvider');
  }
  return ctx;
}
