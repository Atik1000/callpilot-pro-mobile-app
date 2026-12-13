import { AppAlert } from '../types';
import type { AlertsPage } from './mobileApi';
import { mockAlerts } from '../data/mockAlerts';
import { ApiError, jigsaw } from './api';
import { mobileApi } from './mobileApi';
import { SERVICE_MODE, mockDelay } from './config';
import { ApiAlert, mapAlert, mapMobileAlert } from './mappers';
import { tidyAlerts } from '../utils/alertMeta';

const liveAlertService = {
  async getAlerts(): Promise<AppAlert[]> {
    // Mobile alerts (guide section 12): offset pages of 50, up to 200.
    try {
      const all: AppAlert[] = [];
      let offset: number | null = 0;
      for (let page = 0; offset !== null && page < 4; page += 1) {
        const data: AlertsPage = await mobileApi.alerts(offset);
        all.push(...(data.results ?? []).map(mapMobileAlert));
        offset = typeof data.next === 'number' ? data.next : null;
      }
      return tidyAlerts(all);
    } catch (error) {
      if (!(error instanceof ApiError && (error.status === 404 || error.status === 403))) throw error;
    }
    // Read alerts are kept: the screen filters All vs Unread like the web.
    const data = await jigsaw<{ results: ApiAlert[] }>('alerts/?limit=200');
    // No missed calls (they are on the Calls list); duplicates merged.
    return tidyAlerts((data.results ?? []).map(mapAlert));
  },

  /** Approve an AI suggestion ("Send"). */
  async approveAlert(id: string): Promise<void> {
    await jigsaw('alerts/', 'PATCH', { uid: id, decision: 'approve' });
  },

  /** Dismiss / mark read. */
  async dismissAlert(id: string): Promise<void> {
    await jigsaw('alerts/', 'PATCH', { uid: id, read: true });
  },

  /** Mobile alert opened: server marks it read and returns it. */
  async openAlert(id: string): Promise<void> {
    await mobileApi.openAlert(id);
  },

  /** One request for "Mark all read" (mobile API). */
  async markAllRead(): Promise<void> {
    await mobileApi.markAllAlertsRead();
  },
};

const mockAlertService: typeof liveAlertService = {
  async getAlerts() {
    await mockDelay();
    return tidyAlerts(mockAlerts);
  },
  async approveAlert() {
    await mockDelay(250);
  },
  async dismissAlert() {
    await mockDelay(250);
  },
  async openAlert() {},
  async markAllRead() {},
};

export const alertService = SERVICE_MODE === 'live' ? liveAlertService : mockAlertService;
