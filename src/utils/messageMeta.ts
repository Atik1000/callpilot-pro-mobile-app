/**
 * Small, pure helpers for message rows and bubbles (Fix list §3 and §4).
 */

const DOCUMENT_EXT = /\.(pdf|docx?|xlsx?|csv|txt|rtf|odt|pages)$/i;
const IMAGE_EXT = /\.(jpe?g|png|heic|heif|gif|webp)$/i;

/** PDFs and office files are documents, never "Photo". */
export function attachmentKindFor(filename?: string | null, contentType?: string | null): 'photo' | 'document' {
  const type = (contentType ?? '').toLowerCase();
  if (type.startsWith('image/')) return 'photo';
  if (type) return 'document';
  const name = (filename ?? '').split('?')[0];
  if (IMAGE_EXT.test(name)) return 'photo';
  if (DOCUMENT_EXT.test(name)) return 'document';
  return 'photo';
}

export function isPdf(filename?: string | null, contentType?: string | null): boolean {
  return /pdf/i.test(contentType ?? '') || /\.pdf$/i.test((filename ?? '').split('?')[0]);
}

/** Classified document type from the server, in plain words ("Right to Work"). */
const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  right_to_work: 'Right to Work',
  rtw: 'Right to Work',
  passport: 'Passport',
  licence: 'Licence',
  license: 'Licence',
  driving_licence: 'Driving Licence',
  certificate: 'Certificate',
  cv: 'CV',
  resume: 'CV',
  proof_of_address: 'Proof of Address',
  timesheet: 'Timesheet',
  bank_details: 'Bank Details',
  id: 'ID',
};

export function documentTypeLabel(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!key || key === 'unclassified' || key === 'unknown' || key === 'other') return undefined;
  return DOCUMENT_TYPE_LABELS[key] ?? toTitleCase(raw.replace(/[_-]+/g, ' '));
}

/**
 * True when a message reports hours worked, e.g. "40 hours this week",
 * "Mon 8hrs Tue 7.5 hrs", "hours: 38". The server is the source of truth
 * (it sends them to Timesheets); this only decides the label when it is silent.
 */
export function mentionsHours(text?: string | null): boolean {
  if (!text) return false;
  return /\b\d{1,2}(?:[.,]\d{1,2})?\s*(?:hours?|hrs?|h)\b/i.test(text) || /\bhours?\s*[:=-]\s*\d{1,3}/i.test(text);
}

/** "ABDULLAH AL-AZZAWI" -> "Abdullah Al-Azzawi"; "abir osman" -> "Abir Osman". */
export function toTitleCase(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[\s\-'’(])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
    // Mc/Mac and O' prefixes read naturally: "Mcdonald" -> "McDonald".
    .replace(/\bMc(\p{L})/gu, (_m, ch: string) => `Mc${ch.toUpperCase()}`);
}

/** Display a contact name in normal capitals only when it is all one case. */
export function displayName(name: string): string {
  if (!name || name.includes('@')) return name;
  const letters = name.replace(/[^\p{L}]/gu, '');
  if (!letters) return name;
  const allUpper = letters === letters.toUpperCase();
  const allLower = letters === letters.toLowerCase();
  return allUpper || allLower ? toTitleCase(name) : name.trim();
}

/**
 * ATS status wording (Fix list §7.1): screening answered = "Passed Screening";
 * documents received = "Pre-Qualified" (the recruiter then verifies).
 */
export function atsStatusLabel(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const s = raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (/^(documents? received|docs received|pre ?qualified)$/.test(s)) return 'Pre-Qualified';
  if (/^(screening (passed|complete|completed)|passed screening|screened)$/.test(s)) return 'Passed Screening';
  return displayName(raw.replace(/[_]+/g, ' ').trim());
}

/** A readable name for an unclassified upload ("received.jpg" -> "Document awaiting classification"). */
export function documentNameFromFile(filename?: string | null): string {
  const base = (filename ?? '').split(/[\\/]/).pop()?.replace(/\.[a-z0-9]+$/i, '') ?? '';
  if (!base || /^(received|unclassified|document|file|image|img|photo|scan)([-_ ].*)?$/i.test(base) || /^[a-f0-9-]{16,}$/i.test(base)) {
    return 'Document (being classified)';
  }
  return toTitleCase(base.replace(/[-_]+/g, ' '));
}
