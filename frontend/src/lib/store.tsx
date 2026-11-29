'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ActivityLog,
  Announcement,
  AuditLog,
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
  SEED_CHILDREN,
  SEED_MODULES,
  SEED_PARENT_GROUPS,
  SEED_REPORTS,
  SEED_TRY_AT_HOME,
  SEED_USERS,
} from './seedData';
import { hashPassword, verifyPassword } from './security';
import { nutriApi } from './apiClient';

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
    zone: string;
    email: string;
    password: string;
    relationship?: string;
    children?: Array<{ fullName: string; age: number; ageUnit: 'Months' | 'Years'; gender: 'Male' | 'Female'; birthDate?: string }>;
  }) => Promise<{ ok: boolean; error?: string; role?: UserRole }>;
  completePasswordChange: (newPassword: string) => Promise<{ ok: boolean; error?: string; role?: UserRole }>;
  saveChildRecord: (child: Child, isNew: boolean) => Promise<void>;
  saveParentGroup: (group: ParentGroupFamily) => void;
  toggleModuleLessonComplete: (moduleId: string, lessonTitle: string) => void;
  markModuleCompleted: (moduleId: string) => void;
  logTryAtHome: (entry: Omit<ActivityLog, 'id' | 'completedAt' | 'completionDate' | 'status'> & { id?: string }) => Promise<void>;
  evaluateActivityLog: (logId: string, feedback: string) => Promise<void>;
  relayAnnouncement: (annId: string, relayNote: string) => Promise<void>;
  createAnnouncement: (ann: Omit<Announcement, 'id' | 'createdAt' | 'status' | 'authorName'>) => Promise<void>;
  saveUserAccount: (user: Partial<User> & { password?: string }, isNew: boolean) => Promise<void>;
  toggleUserStatus: (userId: string) => Promise<void>;
  resetUserPassword: (userId: string, newPassword?: string) => Promise<void>;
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
  return {
    id: String(raw.id || `ch-${Date.now()}`),
    name,
    first_name: String(raw.first_name || name.split(' ')[0] || 'Child'),
    last_name: String(raw.last_name || name.split(' ').slice(1).join(' ') || ''),
    birthDate: raw.birthDate ? String(raw.birthDate) : undefined,
    ageMonths: Number(raw.ageMonths ?? raw.age_months ?? 12),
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
    status: (raw.status as Child['status']) || 'Normal',
    hfaStatus: String(raw.hfaStatus || raw.hfa_status || 'Normal'),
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
    growthRecords: Array.isArray(raw.growthRecords) ? raw.growthRecords : [],
    dewormingRecords: Array.isArray(raw.dewormingRecords) ? raw.dewormingRecords : [],
    followUps: Array.isArray(raw.followUps) ? raw.followUps : [],
    assignedModules: Array.isArray(raw.assignedModules) ? raw.assignedModules : ['mod-malnutrition', 'mod-feeding'],
    completedModules: Array.isArray(raw.completedModules) ? raw.completedModules : [],
  };
}

export function NutriProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>(SEED_USERS);
  const [childrenList, setChildrenList] = useState<Child[]>(SEED_CHILDREN);
  const [parentGroups, setParentGroups] = useState<ParentGroupFamily[]>(SEED_PARENT_GROUPS);
  const [modules, setModules] = useState<NutritionModule[]>(SEED_MODULES);
  const [announcements, setAnnouncements] = useState<Announcement[]>(SEED_ANNOUNCEMENTS);
  const [reports, setReports] = useState<MonthlyReport[]>(SEED_REPORTS);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(SEED_ACTIVITY_LOGS);
  const [correctionRequests, setCorrectionRequests] = useState<CorrectionRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [lessonProgress, setLessonProgress] = useState<Record<string, string[]>>({
    'mod-malnutrition': [
      'Stunting vs Wasting: Understanding Growth Failure',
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

    const storedUsers = readStorage<User[]>(STORAGE_KEYS.users, SEED_USERS).map((u) =>
      u.id === 'usr-admin' || u.email.toLowerCase() === 'mho@nutrilearn.ph'
        ? { ...u, isSuperAdmin: true, mustChangePassword: false }
        : u
    );
    setUsers(storedUsers);
    setChildrenList(readStorage<Child[]>(STORAGE_KEYS.children, SEED_CHILDREN));
    setParentGroups(readStorage<ParentGroupFamily[]>(STORAGE_KEYS.groups, SEED_PARENT_GROUPS));
    setModules(readStorage<NutritionModule[]>(STORAGE_KEYS.modules, SEED_MODULES));
    setAnnouncements(readStorage<Announcement[]>(STORAGE_KEYS.announcements, SEED_ANNOUNCEMENTS));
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
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    const onOnline = async () => {
      setIsOnline(true);
      const flushed = await nutriApi.flushQueue();
      if (flushed > 0) {
        showToast(`Synced ${flushed} offline record(s) to server.`, 'success');
      }
      setPendingSync(nutriApi.pendingCount());
    };
    const onOffline = () => {
      setIsOnline(false);
      setPendingSync(nutriApi.pendingCount());
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const unsub = nutriApi.subscribe(() => {
      setPendingSync(nutriApi.pendingCount());
    });

    // Background hydrate from FastAPI if online
    (async () => {
      const healthy = await nutriApi.checkHealth();
      if (!healthy) return;
      const [srvUsers, srvChildren, srvAnns, srvReports, srvCorrections, srvAudit, srvModules, srvActivityLogs] =
        await Promise.all([
          nutriApi.getJson<User[]>('/users'),
          nutriApi.getJson<Record<string, unknown>[]>('/children'),
          nutriApi.getJson<Announcement[]>('/announcements'),
          nutriApi.getJson<MonthlyReport[]>('/reports'),
          nutriApi.getJson<CorrectionRequest[]>('/correction-requests'),
          nutriApi.getJson<AuditLog[]>('/audit-logs'),
          nutriApi.getJson<NutritionModule[]>('/modules'),
          nutriApi.getJson<ActivityLog[]>('/activity-logs'),
        ]);
      if (Array.isArray(srvUsers) && srvUsers.length > 0) {
        setUsers((prev) => {
          const merged = srvUsers.map((srvU) => {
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
          for (const lu of prev) {
            const luEmail = lu.email.toLowerCase();
            if (!merged.some((mu) => mu.id === lu.id || (luEmail && mu.email.toLowerCase() === luEmail))) {
              merged.push(lu);
            }
          }
          writeStorage(STORAGE_KEYS.users, merged);
          return merged;
        });
      }
      if (Array.isArray(srvChildren) && srvChildren.length > 0) {
        const normalized = srvChildren.map(normalizeServerChild);
        setChildrenList(normalized);
        writeStorage(STORAGE_KEYS.children, normalized);
      }
      if (Array.isArray(srvAnns) && srvAnns.length > 0) {
        setAnnouncements(srvAnns);
        writeStorage(STORAGE_KEYS.announcements, srvAnns);
      }
      if (Array.isArray(srvReports) && srvReports.length > 0) {
        setReports(srvReports);
        writeStorage(STORAGE_KEYS.reports, srvReports);
      }
      if (Array.isArray(srvCorrections)) {
        setCorrectionRequests(srvCorrections);
        writeStorage(STORAGE_KEYS.corrections, srvCorrections);
      }
      if (Array.isArray(srvAudit)) {
        setAuditLogs(srvAudit);
        writeStorage(STORAGE_KEYS.auditLogs, srvAudit);
      }
      if (Array.isArray(srvModules) && srvModules.length > 0) {
        setModules(srvModules);
        writeStorage(STORAGE_KEYS.modules, srvModules);
      }
      if (Array.isArray(srvActivityLogs) && srvActivityLogs.length > 0) {
        setActivityLogs(srvActivityLogs);
        writeStorage(STORAGE_KEYS.activityLogs, srvActivityLogs);
      }
    })();

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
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
      zone: string;
      email: string;
      password: string;
      relationship?: string;
      children?: Array<{ fullName: string; age: number; ageUnit: 'Months' | 'Years'; gender: 'Male' | 'Female'; birthDate?: string }>;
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

      const pwdMeta = hashPassword(payload.password);
      const userId = `usr-${Date.now()}`;
      const newUser: User = {
        id: userId,
        name: payload.fullName.trim(),
        email,
        role: 'parent',
        displayRole: 'Parent/Guardian',
        relationship: payload.relationship,
        location: payload.zone,
        zone: payload.zone.split(',')[0].trim(),
        barangay: 'Barangay Manguring',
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
          const ageMonths = c.ageUnit === 'Years' ? c.age * 12 : c.age;
          return {
            id: `ch-${Date.now()}-${idx}`,
            name: c.fullName.trim(),
            birthDate: c.birthDate || '',
            ageMonths,
            ageUnit: c.ageUnit,
            sex: c.gender,
            parentUserId: userId,
            parentName: newUser.name,
            parentPhone: email,
            barangay: 'Barangay Manguring',
            zone: payload.zone,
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
      }

      const registerBody = {
        ...payload,
        role: 'parent',
        registeredDate: newUser.registeredDate,
      };
      const res = await nutriApi.directPost<{ user: User; children: Child[] }>('/auth/register', registerBody);
      if (!res.ok && res.status === 0) {
        nutriApi.enqueue('POST', '/auth/register', registerBody, `reg-${email}`);
      }

      const cleanSession = { ...newUser };
      delete cleanSession.passwordHash;
      delete cleanSession.passwordSalt;
      setCurrentUser(cleanSession);
      writeStorage(STORAGE_KEYS.session, cleanSession);
      showToast('Parent account created! Welcome to NutriLearn.', 'success');
      return { ok: true, role: 'parent' as UserRole };
    },
    [users, childrenList, showToast]
  );

  const saveChildRecord = useCallback(
    async (child: Child, isNew: boolean) => {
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
      const today = new Date().toISOString().split('T')[0];
      setAnnouncements((prev) => {
        const next = prev.map((a) =>
          a.id === annId
            ? { ...a, status: 'relayed' as const, relayedBy: relayer, relayedAt: today, relayNote }
            : a
        );
        writeStorage(STORAGE_KEYS.announcements, next);
        return next;
      });
      await nutriApi.send(
        'PUT',
        `/announcements/${encodeURIComponent(annId)}/relay`,
        { relayedBy: relayer, relayedAt: today, relayNote },
        `relay-${annId}`
      );
      addAuditLog('Relayed Announcement', 'Announcements', `Relayed notice ${annId} to families`);
      showToast('Announcement relayed to parents and guardians.', 'success');
    },
    [currentUser, addAuditLog, showToast]
  );

  const createAnnouncement = useCallback(
    async (ann: Omit<Announcement, 'id' | 'createdAt' | 'status' | 'authorName'>) => {
      const item: Announcement = {
        ...ann,
        id: `ann-${Date.now()}`,
        status: 'pending',
        authorName: currentUser?.name || 'Dr. Jose Lim',
        createdAt: new Date().toISOString(),
      };
      setAnnouncements((prev) => {
        const next = [item, ...prev];
        writeStorage(STORAGE_KEYS.announcements, next);
        return next;
      });
      await nutriApi.send('POST', '/announcements', item, `ann-${item.id}`);
      addAuditLog('Posted Announcement', 'Announcements', `Posted "${item.title}"`);
      showToast('Announcement posted to Health Workers.', 'success');
    },
    [currentUser, addAuditLog, showToast]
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
          barangay: 'Barangay Manguring',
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
        setUsers((prev) => {
          const next = prev.map((u) =>
            u.id === userData.id
              ? { ...u, ...userData, displayRole: roleLabels[role] }
              : u
          );
          writeStorage(STORAGE_KEYS.users, next);
          return next;
        });
        await nutriApi.send('PUT', `/users/${encodeURIComponent(userData.id)}`, {
          ...userData,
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
        password: newPassword,
        mustChangePassword: requireChange,
        actorUserId: currentUser?.id,
      });
      addAuditLog('Password Reset', 'User Management', `Reset password for user ${userId}`);
      showToast(`Temporary password reset to "${newPassword}".`, 'success');
    },
    [currentUser, users, addAuditLog, showToast]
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
        toggleModuleLessonComplete,
        markModuleCompleted,
        logTryAtHome,
        evaluateActivityLog,
        relayAnnouncement,
        createAnnouncement,
        saveUserAccount,
        toggleUserStatus,
        resetUserPassword,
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
