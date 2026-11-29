const QUEUE_KEY = 'nutrilearn_sync_queue_v2';
const MAX_QUEUE = 500;

export interface SyncQueueItem {
  id: string;
  method: string;
  path: string;
  body?: unknown;
  dedupeKey?: string | null;
  queuedAt: string;
}

function getApiBase(): string {
  if (typeof window === 'undefined') return '/api';
  const configured = process.env.NEXT_PUBLIC_API_BASE;
  if (configured) return configured.replace(/\/$/, '');
  if (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:') {
    return 'http://localhost:8085/api';
  }
  return '/api';
}

class NutriApiClient {
  isAvailable = false;
  isSyncing = false;
  private listeners = new Set<() => void>();

  get baseUrl() {
    return getApiBase();
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  getQueue(): SyncQueueItem[] {
    if (typeof window === 'undefined') return [];
    try {
      return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    } catch {
      return [];
    }
  }

  private saveQueue(queue: SyncQueueItem[]) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-MAX_QUEUE)));
    } catch {
      // ignore storage quota errors
    }
    this.notify();
  }

  pendingCount(): number {
    return this.getQueue().length;
  }

  async checkHealth(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(t);
      if (res.ok) {
        this.isAvailable = true;
        this.notify();
        await this.flushQueue();
        return true;
      }
    } catch {
      this.isAvailable = false;
      this.notify();
    }
    return false;
  }

  enqueue(method: string, path: string, body?: unknown, dedupeKey?: string | null) {
    let queue = this.getQueue();
    if (dedupeKey) {
      queue = queue.filter((item) => item.dedupeKey !== dedupeKey);
    }
    queue.push({
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      method,
      path,
      body,
      dedupeKey: dedupeKey || null,
      queuedAt: new Date().toISOString(),
    });
    this.saveQueue(queue);
  }

  async send<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    dedupeKey?: string | null
  ): Promise<T | null> {
    if (typeof window === 'undefined') return null;
    if (!navigator.onLine) {
      this.enqueue(method, path, body, dedupeKey);
      return null;
    }

    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (res.ok) {
        this.isAvailable = true;
        this.notify();
        return (await res.json().catch(() => null)) as T | null;
      }
      if (res.status >= 500) {
        this.enqueue(method, path, body, dedupeKey);
      }
      return null;
    } catch {
      this.isAvailable = false;
      this.enqueue(method, path, body, dedupeKey);
      return null;
    }
  }

  async directPost<T = unknown>(path: string, body: unknown): Promise<{ ok: boolean; status: number; data?: T; detail?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, status: res.status, detail: data?.detail || 'Request failed' };
      }
      this.isAvailable = true;
      return { ok: true, status: res.status, data: data as T };
    } catch {
      return { ok: false, status: 0, detail: 'Network unavailable' };
    }
  }

  async getJson<T = unknown>(path: string): Promise<T | null> {
    if (typeof window === 'undefined' || !navigator.onLine) return null;
    try {
      const res = await fetch(`${this.baseUrl}${path}`, { cache: 'no-store' });
      if (res.ok) {
        this.isAvailable = true;
        return (await res.json()) as T;
      }
    } catch {
      // fallback to local store
    }
    return null;
  }

  async flushQueue(): Promise<number> {
    if (this.isSyncing || typeof window === 'undefined' || !navigator.onLine) return 0;
    let queue = this.getQueue();
    if (!queue.length) return 0;

    this.isSyncing = true;
    this.notify();
    let sent = 0;

    while (queue.length > 0) {
      const item = queue[0];
      try {
        const res = await fetch(`${this.baseUrl}${item.path}`, {
          method: item.method,
          headers: { 'Content-Type': 'application/json' },
          body: item.body === undefined ? undefined : JSON.stringify(item.body),
        });
        if (res.status >= 500) break;
        if (res.ok) sent++;
      } catch {
        this.isAvailable = false;
        break;
      }
      queue.shift();
      this.saveQueue(queue);
      queue = this.getQueue();
    }

    this.isSyncing = false;
    this.notify();
    return sent;
  }
}

export const nutriApi = new NutriApiClient();
