const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');
function harness() {
  const requests = [];
  const imports = {
    './api': { ApiError: class extends Error {}, apiRequest: async (url, options = {}) => {
      requests.push({ url, body: options.body });
      if (url === '/voice/api/active/' && !options.method) return { call: { uid: 'owned-call' } };
      return { uid: 'transfer', status: 'ringing' };
    } },
    './mobileApi': { mobileApi: {}, newRequestKey: () => 'request-key' },
    './config': { SERVICE_MODE: 'live' }, '../data/mockCalls': {}, '../utils/callKind': {}, './mappers': {},
  };
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/services/callService.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: name => { assert.ok(name in imports, name); return imports[name]; } });
  return { service: module.exports.callService, requests };
}
test('mobile blind transfer uses the permanent colleague extension and returns ringing rather than ending locally', async () => {
  const h = harness(); const result = await h.service.beginTransfer({ extension_uid: 'nicola-extension' }, 'blind');
  assert.equal(result.status, 'ringing');
  assert.equal(h.requests[1].url, '/voice/api/transfers/');
  assert.equal(h.requests[1].body.extension_uid, 'nicola-extension');
  assert.equal(h.requests[1].body.mode, 'blind');
  assert.equal(h.requests[1].body.call_uid, 'owned-call');
});
test('mobile attended transfer and return-to-caller use the shared session controls', async () => {
  const h = harness(); await h.service.beginTransfer({ extension_uid: 'nicola-extension' }, 'consult');
  await h.service.transferControl('transfer', 'cancel');
  assert.equal(h.requests[1].body.mode, 'consult'); assert.equal(h.requests[2].body.action, 'cancel');
});
test('mobile End targets the currently owned server call across devices', async () => {
  const h = harness(); await h.service.endActiveCall();
  assert.equal(h.requests[1].url, '/voice/api/active/'); assert.equal(h.requests[1].body.call_uid, 'owned-call');
});

test('a transferred handset saves outcomes against the call record rather than its native invitation', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/store/callStore.ts'), 'utf8');
  const tree = ts.createSourceFile('store.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let declaration;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'finalizeCall') declaration = node.getText(tree); ts.forEachChild(node, visit); };
  visit(tree); assert.ok(declaration);
  const state = { calls: [], activeMobileCallUuid: 'native-invitation', activeServerCallUid: 'actual-voice-call', activeCall: { phoneNumber: '+447911123456', displayName: 'Caller', startedAt: Date.now() - 2000 } };
  const module = { exports: {} };
  const code = ts.transpileModule(`const ${declaration}; module.exports = finalizeCall;`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module, get: () => state, set: values => Object.assign(state, values), Date, Math, setTimeout() {}, mobileCallService: { finished() {} }, feedback: { callEnded() {} } });
  module.exports('incoming');
  assert.equal(state.lastEndedCall.serverUid, 'actual-voice-call');
  assert.equal(state.activeServerCallUid, null); assert.equal(state.activeMobileCallUuid, null);
});
