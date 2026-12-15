import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import test from 'node:test';
import { approvedWhatsAppTemplates } from '../src/utils/whatsappTemplates.ts';
const require = createRequire(import.meta.url);
const ts = require('typescript');
function compile(file, mocks) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { module, exports: module.exports, require: name => mocks[name] ?? require(name) });
  return module.exports;
}
test('picker exposes only mappings approved for the active provider, excluding generated KID and TOE', () => {
  const templates = {
    hello: { approved: true, provider: 'telnyx', template_id: '1', body: 'Hello', parameters: [] },
    reply: { approved: true, provider: 'telnyx', name: 'reply', body: '{{1}}', parameters: ['{message}'] },
    legacy: { approved: true, content_sid: 'HX123', body: 'Legacy' },
    pending: { approved: false, provider: 'telnyx', template_id: '2' },
    kid: { approved: true, provider: 'telnyx', template_id: '3' },
    broken: null,
  };
  const result = approvedWhatsAppTemplates({ messaging_provider: 'telnyx', templates });
  assert.deepEqual(result.map(row => row.key), ['hello', 'reply']);
  assert.equal(result[0].fixedWording, true);
  assert.equal(result[1].usesMessage, true);
  assert.equal(result[1].fixedWording, false);
  assert.deepEqual(approvedWhatsAppTemplates({ templates }).map(row => row.key), ['legacy']);
});
function serviceHarness() {
  const calls = [];
  const mappers = {
    parseConversationId: id => ({ contactId: id.split('__')[0] }),
    isPhoneConversationKey: id => id.startsWith('+'),
    MESSAGE_STATUS_PUBLIC: { queued: 'pending' },
    mapMobileMessage: (row, id) => ({ ...row, conversationId: id }),
  };
  const { messageService } = compile('../src/services/messageService.ts', {
    './config': { SERVICE_MODE: 'live' }, './mappers': mappers, './api': {
      ApiError: class extends Error {},
      jigsaw: async (...args) => { calls.push(args); return { uid: 'saved-1', status: 'queued', channel: 'whatsapp' }; },
    }, './mobileApi': {}, './contactService': {}, './mockMessages': {}, '../data/mockMessages': {},
    '../utils/whatsappTemplates': { approvedWhatsAppTemplates },
  });
  return { messageService, calls };
}
test('SMS thread sends an approved first message over WhatsApp to its exact number', async () => {
  const { messageService, calls } = serviceHarness();
  await messageService.sendToThread({ id: '+447911111111', number: '+447911111111', contactId: 'candidate-1', channel: 'sms' }, 'Hello', 'hello');
  const [route, method, payload] = calls[0];
  assert.equal(route, 'messages/'); assert.equal(method, 'POST');
  assert.equal(payload.channel, 'whatsapp'); assert.equal(payload.template, 'hello');
  assert.equal(payload.body, 'Hello'); assert.equal(payload.contact, 'candidate-1');
  assert.equal(payload.to_number, '+447911111111');
});
test('number-only and legacy SMS conversations also start with WhatsApp', async () => {
  const { messageService, calls } = serviceHarness();
  await messageService.sendToThread({ id: '+447911111111', number: '+447911111111' }, 'Hi', 'hello');
  await messageService.sendMessage({ conversationId: 'candidate-1__sms', body: 'Hi', template: 'hello' });
  assert.equal(calls[0][2].to_number, '+447911111111');
  assert.equal(calls[1][2].contact, 'candidate-1');
  for (const call of calls) { assert.equal(call[2].channel, 'whatsapp'); assert.equal(call[2].template, 'hello'); }
});
function storeHarness(messageService) {
  let state;
  const set = update => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; };
  const { useMessageStore } = compile('../src/store/messageStore.ts', {
    zustand: { create: init => { state = init(set, () => state); return { getState: () => state }; } },
    '../services/messageService': { messageService },
    '../services/mappers': { buildConversations: () => [], conversationId: () => '' },
  });
  return useMessageStore;
}
test('store forwards selected template, shows WhatsApp pending state in an SMS conversation, and retains failures', async () => {
  let pendingReject;
  const request = new Promise((_, reject) => { pendingReject = reject; });
  const store = storeHarness({ sendToThread: (thread, body, template) => {
    assert.equal(body, 'Hello'); assert.equal(template, 'hello'); return request;
  } });
  store.getState().conversations.push({ id: '+447911111111', contactId: 'candidate-1', number: '+447911111111', channel: 'sms', serverThread: true });
  const sending = store.getState().sendMessage('+447911111111', 'Hello', 'hello');
  let bubble = store.getState().messages['+447911111111'][0];
  assert.equal(bubble.channel, 'whatsapp'); assert.equal(bubble.isTemplate, true);
  assert.equal(store.getState().conversations[0].channel, 'whatsapp');
  pendingReject(new Error('Choose an approved template'));
  await assert.rejects(sending, /approved template/);
  bubble = store.getState().messages['+447911111111'][0];
  assert.equal(bubble.status, 'failed'); assert.equal(bubble.content, 'Hello');
});
test('composer clears a draft only after successful queueing, and preserves it on failure', async () => {
  const values = [];
  let cursor = 0, text = 'Hello';
  const hooks = {
    useState: initial => { const i = cursor++; if (!(i in values)) values[i] = initial; return [values[i], value => { values[i] = value; }]; },
    useRef: initial => ({ current: initial }),
  };
  const { MessageComposer } = compile('../src/components/messages/MessageComposer.tsx', {
    react: { default: hooks, ...hooks }, 'react-native': { StyleSheet: { create: x => x }, View: 'View', TextInput: 'TextInput' },
    'lucide-react-native': { ArrowRight: 'ArrowRight', FileText: 'FileText' },
    '../../theme': { colors: {}, spacing: {}, radius: {}, fontFamily: {} },
    '../ui/IconButton': { IconButton: 'IconButton' },
  });
  function render(onSend) {
    cursor = 0;
    return MessageComposer({ value: text, onChangeText: next => { text = next; }, onAttach() {}, onSend });
  }
  const button = tree => tree.props.children.find(child => child.props.accessibilityLabel === 'Send message');
  await button(render(async () => false)).props.onPress(); assert.equal(text, 'Hello');
  let resolve;
  const pending = button(render(() => new Promise(yes => { resolve = yes; }))).props.onPress();
  assert.equal(text, 'Hello'); resolve(true); await pending; assert.equal(text, '');
});
