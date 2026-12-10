import assert from 'node:assert/strict';
import test from 'node:test';
import {
  atsStatusLabel, attachmentKindFor, displayName, documentNameFromFile, documentTypeLabel, mentionsHours,
} from '../src/utils/messageMeta.ts';
import { alertTitle, alertTone, alertTypeOf, alertDetail, tidyAlerts } from '../src/utils/alertMeta.ts';

test('§5.4 names show in normal capitals, display only', () => {
  assert.equal(displayName('ABDULLAH AL-AZZAWI'), 'Abdullah Al-Azzawi');
  assert.equal(displayName('abir osman'), 'Abir Osman');
  assert.equal(displayName('McDonald Smith'), 'McDonald Smith'); // mixed case left alone
  assert.equal(displayName('jo@example.com'), 'jo@example.com');
});

test('§3.5 / §4.3 PDFs are documents, never "Photo"', () => {
  assert.equal(attachmentKindFor('timesheet.pdf'), 'document');
  assert.equal(attachmentKindFor('x', 'application/pdf'), 'document');
  assert.equal(attachmentKindFor('IMG_0412.jpg'), 'photo');
  assert.equal(attachmentKindFor(null, 'image/heic'), 'photo');
});

test('§3.7 / §4.4 messages with hours are recognised', () => {
  assert.ok(mentionsHours('Worked 40 hours this week'));
  assert.ok(mentionsHours('Mon 8hrs Tue 7.5 hrs'));
  assert.ok(mentionsHours('Hours: 38'));
  assert.ok(!mentionsHours('Call me at 3pm'));
});

test('§7 ATS status wording and document names', () => {
  assert.equal(atsStatusLabel('Documents Received'), 'Pre-Qualified');
  assert.equal(atsStatusLabel('screening_passed'), 'Passed Screening');
  assert.equal(documentTypeLabel('right_to_work'), 'Right to Work');
  assert.equal(documentTypeLabel('unclassified'), undefined);
  assert.equal(documentNameFromFile('received.jpg'), 'Document (being classified)');
  assert.equal(documentNameFromFile('unclassified-8f2a.jpg'), 'Document (being classified)');
});

test('§6 alerts: plain titles, diamond colours, no missed calls, duplicates merged', () => {
  assert.equal(alertTypeOf('documents_received'), 'documents-received');
  assert.equal(alertTone('documents-received'), 'mint');
  assert.equal(alertTone(alertTypeOf('credit_limit_declined')), 'red');
  assert.equal(alertTone(alertTypeOf('voicemail')), 'amber');
  assert.equal(alertTitle(alertTypeOf('jobadder_sync_failed'), 'FanoutWriteIncomplete'), 'JobAdder failed');
  assert.doesNotMatch(alertDetail('ats-sync-failed', 'FanoutWriteIncomplete at shard 3'), /Fanout/);

  const base = { title: 'Documents received', relatedContactId: 'c1', isRead: true };
  const tidy = tidyAlerts([
    { ...base, id: 'a', type: 'documents-received', timestamp: '2026-12-09T10:00:00Z' },
    { ...base, id: 'b', type: 'documents-received', timestamp: '2026-12-09T11:00:00Z', isRead: false },
    { ...base, id: 'c', type: 'missed-call', title: 'Missed call', timestamp: '2026-12-09T12:00:00Z' },
  ]);
  assert.equal(tidy.length, 1);
  assert.equal(tidy[0].id, 'b');
  assert.equal(tidy[0].isRead, false);
  assert.deepEqual(tidy[0].mergedIds, ['b', 'a']);
});
