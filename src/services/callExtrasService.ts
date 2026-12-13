import { normalizePhone } from '../utils/formatPhone';
import { ApiError } from './api';
import { SERVICE_MODE, mockDelay } from './config';
import { mobileApi, newRequestKey, type CallContext, type CallOutcome, type LiveText, type SavedOutcome } from './mobileApi';

/**
 * Call-screen extras from the mobile API (guide section 13): context while
 * ringing, live text, notes and the post-call outcome.
 */
const live = {
  /** Server call uid for a just-ended call found by number (outbound calls). */
  async findRecentCallUid(phoneNumber: string, endedAt: number): Promise<string | null> {
    const want = normalizePhone(phoneNumber);
    const data = await mobileApi.calls({ period: 'today' });
    const match = (data.results ?? [])
      .filter((c) => normalizePhone(c.number) === want)
      .filter((c) => Math.abs(Date.parse(c.started_at) - endedAt) < 6 * 60 * 60 * 1000)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
    return match?.uid ?? null;
  },
  context: (uid: string): Promise<CallContext> => mobileApi.callContext(uid),
  liveText: (uid: string): Promise<LiveText> => mobileApi.liveText(uid),
  async addNote(uid: string, text: string): Promise<void> {
    await mobileApi.addNote(uid, text.slice(0, 5000), newRequestKey());
  },
  saveOutcome: (uid: string, body: { outcome: CallOutcome; note?: string; callback_at?: string }): Promise<SavedOutcome> =>
    mobileApi.saveOutcome(uid, body),
};

const mock: typeof live = {
  async findRecentCallUid() {
    return 'mock-call';
  },
  async context(uid) {
    await mockDelay(200);
    return {
      uid, number: '', line: '', status: 'in_progress', direction: 'inbound', started_at: new Date().toISOString(),
      ended_at: null, duration_seconds: 0, answer_path: 'app', contact_uid: null, contact_name: null, contact: null,
      match_state: 'unknown', last_contact_at: null, last_three_activities: [], open_jobs: [],
    };
  },
  async liveText(uid) {
    return { call_uid: uid, state: 'unavailable', segments: [], partial: '', trigger_previews: [], privacy_paused: false, assist_questions: [] };
  },
  async addNote() {},
  async saveOutcome(_uid, body) {
    await mockDelay(300);
    return { uid: 'mock-outcome', status: 'saved', outcome: body.outcome, note: body.note ?? '', contact_uid: '', callback_at: body.callback_at ?? null };
  },
};

export const callExtrasService = SERVICE_MODE === 'live' ? live : mock;

/** Plain-English text for outcome save errors. */
export function outcomeErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return 'A different outcome is already saved for this call.';
    if (error.status === 403) return 'You do not have access to this call.';
    if (error.status === 400) return error.message || 'Please check the details and try again.';
  }
  return 'The outcome could not be saved. Please try again.';
}
