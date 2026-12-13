import { create } from 'zustand';
import { AppAlert } from '../types';
import { alertService } from '../services/alertService';

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface AlertState {
  status: LoadStatus;
  alerts: AppAlert[];

  load: () => Promise<void>;
  actionAlert: (id: string) => void;
  dismissAlert: (id: string) => void;
  /** Marks read (and its merged duplicates) but keeps it in the list. */
  markAlertRead: (id: string) => void;
  /** One "Mark all read" at the top of Alerts. */
  markAllRead: () => void;
}

export const useAlertStore = create<AlertState>((set, get) => ({
  status: 'idle',
  alerts: [],

  load: async () => {
    if (get().status === 'loading') return;
    set({ status: get().status === 'ready' ? 'ready' : 'loading' });
    try {
      const alerts = await alertService.getAlerts();
      set({ alerts, status: 'ready' });
    } catch {
      if (get().status !== 'ready') set({ status: 'error' });
    }
  },

  actionAlert: (id) => {
    set((s) => ({
      alerts: s.alerts.map((a) => (a.id === id ? { ...a, status: 'actioned' } : a)),
    }));
    void alertService.approveAlert(id).catch(() => undefined);
  },

  dismissAlert: (id) => {
    set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) }));
    void alertService.dismissAlert(id).catch(() => undefined);
  },

  markAlertRead: (id) => {
    const alert = get().alerts.find((a) => a.id === id);
    if (!alert || alert.isRead) return;
    set((s) => ({
      alerts: s.alerts.map((a) => (a.id === id ? { ...a, isRead: true } : a)),
    }));
    for (const uid of alert.mergedIds ?? [id]) {
      void (alert.mobile ? alertService.openAlert(uid) : alertService.dismissAlert(uid)).catch(() => undefined);
    }
  },

  markAllRead: () => {
    const unread = get().alerts.filter((a) => !a.isRead && !a.requiresConfirmation);
    if (!unread.length) return;
    set((s) => ({
      alerts: s.alerts.map((a) => (a.requiresConfirmation ? a : { ...a, isRead: true })),
    }));
    if (unread.some((a) => a.mobile)) {
      void alertService.markAllRead().catch(() => undefined);
      return;
    }
    for (const a of unread) {
      for (const uid of a.mergedIds ?? [a.id]) void alertService.dismissAlert(uid).catch(() => undefined);
    }
  },
}));
