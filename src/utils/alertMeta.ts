/**
 * Alerts (Fix list §6): plain-English titles, one coloured diamond per type,
 * no missed calls, duplicates merged.
 */

export type AlertTone = 'mint' | 'blue' | 'amber' | 'red';

export type AlertType =
  | 'documents-received'
  | 'hours-captured'
  | 'credit-approved'
  | 'new-enquiry'
  | 'pre-qualified'
  | 'call-back-due'
  | 'voicemail'
  | 'certificate-expiring'
  | 'ats-sync-failed'
  | 'credit-declined'
  | 'missed-call'
  | 'ai-suggestion'
  | 'other';

interface TypeInfo {
  title: string;
  tone: AlertTone;
  test: RegExp;
}

/** Order matters: the first match wins. */
const TYPES: [AlertType, TypeInfo][] = [
  ['missed-call', { title: 'Missed call', tone: 'red', test: /missed[\s_-]*call|call[\s_-]*missed/i }],
  ['credit-declined', { title: 'Credit limit declined', tone: 'red', test: /credit.*(declin|reject|refus)/i }],
  ['credit-approved', { title: 'Credit limit approved', tone: 'mint', test: /credit.*(approv|accept|grant)/i }],
  ['ats-sync-failed', { title: 'JobAdder failed', tone: 'red', test: /(jobadder|ats|crm|sync|write|fanout).*(fail|error|incomplete)|(fail|error).*(jobadder|ats|crm|sync)/i }],
  ['hours-captured', { title: 'Hours captured', tone: 'mint', test: /hours?[\s_-]*(captured|logged|received)|timesheet/i }],
  ['documents-received', { title: 'Documents received', tone: 'mint', test: /document|docs?[\s_-]*received|upload/i }],
  ['pre-qualified', { title: 'Pre-Qualified', tone: 'blue', test: /pre[\s_-]*qualif/i }],
  ['new-enquiry', { title: 'New enquiry', tone: 'blue', test: /enquir|inquir|lead|new[\s_-]*(client|order)|client[\s_-]*order/i }],
  ['call-back-due', { title: 'Call back due', tone: 'blue', test: /call[\s_-]*back/i }],
  ['voicemail', { title: 'Voicemail', tone: 'amber', test: /voicemail|voice[\s_-]*mail/i }],
  ['certificate-expiring', { title: 'Certificate expiring', tone: 'amber', test: /expir|certificate|licen[cs]e/i }],
  ['ai-suggestion', { title: 'Action to approve', tone: 'blue', test: /voice|decision|suggest|command/i }],
];

export function alertTypeOf(kind: string, title = ''): AlertType {
  const text = `${kind} ${title}`;
  for (const [type, info] of TYPES) if (info.test.test(text)) return type;
  return 'other';
}

export function alertTone(type: AlertType): AlertTone {
  return TYPES.find(([t]) => t === type)?.[1].tone ?? 'blue';
}

/**
 * Looks like an internal/system message: CamelCase identifiers
 * ("FanoutWriteIncomplete"), snake_case codes, stack traces, JSON, HTTP codes.
 */
export function looksLikeSystemText(text?: string | null): boolean {
  if (!text) return false;
  return (
    /\b[A-Z][a-z]+(?:[A-Z][a-z]+){2,}\b/.test(text) ||
    /\b[a-z]+(?:_[a-z]+){2,}\b/.test(text) ||
    /(Traceback|Exception|Error:|\bat \w+\.\w+|\{\s*"|\b[45]\d\d\b.*(error|status))/i.test(text)
  );
}

/** The bold title for the row: plain English for known types. */
export function alertTitle(type: AlertType, rawTitle: string): string {
  const known = TYPES.find(([t]) => t === type)?.[1].title;
  if (known && type !== 'ai-suggestion') return known;
  if (!rawTitle || looksLikeSystemText(rawTitle)) return known ?? 'Update';
  return rawTitle.trim();
}

/** Safe detail text: system messages are replaced with plain English. */
export function alertDetail(type: AlertType, rawBody: string): string {
  if (!rawBody?.trim()) return '';
  if (!looksLikeSystemText(rawBody)) return rawBody.trim();
  if (type === 'ats-sync-failed') return 'This update could not be saved to your CRM / ATS. CallPilot will try again.';
  return 'Open to see the details.';
}

export interface MergeableAlert {
  id: string;
  type: AlertType;
  title: string;
  name?: string;
  relatedContactId?: string;
  timestamp: string;
  isRead?: boolean;
  /** Ids of the duplicates folded into this row. */
  mergedIds?: string[];
}

/**
 * Drops missed calls (they are on the Calls list) and merges duplicates —
 * same type and same person on the same day — keeping the newest.
 * A merged row is unread if any of its duplicates is unread.
 */
export function tidyAlerts<T extends MergeableAlert>(alerts: T[]): T[] {
  const sorted = [...alerts]
    .filter((a) => a.type !== 'missed-call')
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const byKey = new Map<string, T>();
  for (const alert of sorted) {
    const who = alert.relatedContactId ?? alert.name ?? '';
    const day = alert.timestamp.slice(0, 10);
    const key = `${alert.type}|${alert.type === 'other' || alert.type === 'ai-suggestion' ? alert.title : ''}|${who}|${day}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...alert, mergedIds: [alert.id] });
      continue;
    }
    existing.mergedIds = [...(existing.mergedIds ?? [existing.id]), alert.id];
    if (!alert.isRead) existing.isRead = false;
  }
  return [...byKey.values()];
}
