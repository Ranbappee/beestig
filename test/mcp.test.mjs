import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage, PROTOCOL_VERSIONS, TOOLS } from '../api/_lib/mcp.js';

const ctx = { site: 'http://localhost:3000' };
const call = (method, params, id = 1) => handleMessage({ jsonrpc: '2.0', id, method, params }, ctx);

test('initialize: kiest de gevraagde versie als we die kennen, anders de nieuwste', async () => {
  const known = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(known.result.protocolVersion, '2025-06-18');
  assert.deepEqual(known.result.capabilities, { tools: { listChanged: false } });
  assert.equal(known.result.serverInfo.name, 'beestig');
  const unknown = await call('initialize', { protocolVersion: '1999-01-01' });
  assert.equal(unknown.result.protocolVersion, PROTOCOL_VERSIONS[0]);
});

test('notificaties krijgen geen antwoord, ping wel', async () => {
  assert.equal(await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, ctx), null);
  assert.deepEqual((await call('ping')).result, {});
});

test('ongeldige berichten en onbekende methodes geven JSON-RPC-fouten', async () => {
  assert.equal((await handleMessage({ id: 3, method: 'ping' }, ctx)).error.code, -32600);
  assert.equal((await call('bestaat/niet')).error.code, -32601);
  assert.equal((await call('tools/call', { name: 'geen_tool' })).error.code, -32602);
});

test('tools/list: unieke namen, objectschema’s zonder extra velden, geen handlers naar buiten', async () => {
  const { tools } = (await call('tools/list')).result;
  assert.equal(tools.length, TOOLS.length);
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length);
  for (const tool of tools) {
    assert.match(tool.name, /^[a-z_]+$/);
    assert.equal(tool.inputSchema.type, 'object');
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.ok(tool.description.length > 20, tool.name);
    assert.equal('handler' in tool, false);
    for (const required of tool.inputSchema.required) assert.ok(required in tool.inputSchema.properties, `${tool.name}.${required}`);
  }
});

test('nieuwsbrief versturen kan niet zonder confirm=true', async () => {
  const res = await call('tools/call', { name: 'send_newsletter', arguments: { post_id: 'x', confirm: false } });
  assert.equal(res.result.isError, true);
  assert.match(res.result.content[0].text, /confirm/);
});
