import { Call, Contact, Voicemail } from '../types';
import type { CallSearchResult } from './mobileApi';
import { mockCalls, mockVoicemails } from '../data/mockCalls';
import { ApiError, apiRequest } from './api';
import { mobileApi, newRequestKey } from './mobileApi';
import { SERVICE_MODE, mockDelay } from './config';
import { isAiScreeningCall } from '../utils/callKind';
import { ApiCall, ApiContact, ApiVoicemail, mapCall, mapContact, mapMobileCall, mapVoicemail } from './mappers';

/** Mobile call history (guide section 13): pages of 50, up to 200 calls. */
async function getMobileCalls(): Promise<CallHistory> {
  const calls: Call[] = [];
  const contacts: Record<string, Contact> = {};
  let offset: number | null = 0;
  for (let page = 0; offset !== null && page < 4; page += 1) {
    const data: { results: CallSearchResult[]; next: number | null } = await mobileApi.calls({ period: 'all', offset });
    for (const c of data.results ?? []) {
      calls.push(mapMobileCall(c));
      if (c.contact?.uid && !c.contact.is_staff) contacts[c.contact.uid] = mapContact(c.contact as ApiContact);
    }
    offset = typeof data.next === 'number' ? data.next : null;
  }
  calls.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return { calls, contacts };
}

export interface TransferSession {
  uid: string; call_uid: string; mode: 'blind' | 'consult'; status: string;
  target: string; can_complete: boolean; can_cancel: boolean; detail: string;
}
export interface StaffExtension { uid: string; name: string; extension: string; }

export interface CallHistory {
  calls: Call[];
  /** Contacts embedded in the call payloads, keyed by id. */
  contacts: Record<string, Contact>;
}

/** Accepts `{ <key>: [...] }`, DRF `{ results: [...] }` or a bare array. */
function listFrom<T>(payload: unknown, key: string): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object') {
    const data = payload as Record<string, unknown>;
    for (const k of [key, 'results', 'data']) {
      if (Array.isArray(data[k])) return data[k] as T[];
    }
  }
  return [];
}

const liveCallService = {
  async getCalls(): Promise<CallHistory> {
    try {
      return await getMobileCalls();
    } catch (error) {
      if (!(error instanceof ApiError && (error.status === 404 || error.status === 403))) throw error;
    }
    const [all, missed] = await Promise.all([
      apiRequest<unknown>('/voice/api/calls/'),
      apiRequest<unknown>('/voice/api/calls/?filter=missed').catch(() => null),
    ]);
    const missedIds = new Set(listFrom<ApiCall>(missed, 'calls').map((c) => c.uid));
    const contacts: Record<string, Contact> = {};
    // The server excludes AI screening calls; this is a second guard.
    const listed = listFrom<ApiCall>(all, 'calls').filter((apiCall) => !isAiScreeningCall(apiCall.source));
    const calls = listed.map((apiCall) => {
      // A staff number is never linked to a candidate or client record.
      if (apiCall.is_internal) return mapCall({ ...apiCall, contact: null, contact_uid: null }, missedIds.has(apiCall.uid));
      if (apiCall.contact?.uid) {
        contacts[apiCall.contact.uid] = mapContact(apiCall.contact);
      }
      return mapCall(apiCall, missedIds.has(apiCall.uid));
    });
    calls.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return { calls, contacts };
  },

  async getVoicemails(): Promise<Voicemail[]> {
    const data = await apiRequest<unknown>('/voice/api/voicemails/');
    return listFrom<ApiVoicemail>(data, 'voicemails')
      .map(mapVoicemail)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  },

  async markVoicemailRead(uid: string): Promise<void> {
    await apiRequest(`/voice/api/voicemails/${uid}/read/`, { method: 'POST' }).catch(
      () => undefined,
    );
  },

  async colleagues(): Promise<StaffExtension[]> {
    return (await apiRequest<{ colleagues: StaffExtension[] }>('/voice/api/colleagues/')).colleagues;
  },
  async beginTransfer(target: { extension_uid?: string; number?: string }, mode: 'blind' | 'consult', requestKey = newRequestKey()): Promise<TransferSession> {
    const active = await apiRequest<{ call: { uid: string } | null }>('/voice/api/active/');
    if (!active.call) throw new Error('Wait for this call to connect before transferring.');
    return apiRequest('/voice/api/transfers/', { method: 'POST', body: { ...target, mode, call_uid: active.call.uid, request_key: requestKey } });
  },
  transferState: (uid: string): Promise<TransferSession> => apiRequest(`/voice/api/transfers/${encodeURIComponent(uid)}/`),
  transferControl: (uid: string, action: 'complete' | 'cancel'): Promise<TransferSession> =>
    apiRequest(`/voice/api/transfers/${encodeURIComponent(uid)}/`, { method: 'POST', body: { action } }),
  async endActiveCall(): Promise<void> {
    const active = await apiRequest<{ call: { uid: string } | null }>('/voice/api/active/');
    if (active.call) await apiRequest('/voice/api/active/', { method: 'POST', body: { call_uid: active.call.uid } });
  },

  /** Legacy external transfer; new screens use the confirmed transfer session. */
  async transferToNumber(number: string): Promise<void> {
    await apiRequest('/voice/api/transfer/', { method: 'POST', body: { number } });
  },
};

const mockCallService: typeof liveCallService = {
  async getCalls() {
    await mockDelay();
    return { calls: mockCalls, contacts: {} };
  },
  async getVoicemails() {
    await mockDelay();
    return mockVoicemails;
  },
  async markVoicemailRead() {},
  async colleagues() { return []; },
  async beginTransfer() { throw new Error('Transfers require a live business call.'); },
  async transferState() { throw new Error('Transfers require a live business call.'); },
  async transferControl() { throw new Error('Transfers require a live business call.'); },
  async endActiveCall() {},
  async transferToNumber() {
    await mockDelay(300);
  },
};

export const callService = SERVICE_MODE === 'live' ? liveCallService : mockCallService;
