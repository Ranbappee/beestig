import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMcpClient } from '../api/_lib/auth.js';
import { signSession, verifySession } from '../api/_lib/accounts.js';

process.env.SESSION_SECRET = 'test-geheim-van-minstens-zestien-tekens';

test('een geldige sessie geeft de user-id terug', () => {
  const cookie = signSession('user-123');
  assert.equal(verifySession(cookie), 'user-123');
});

test('geknoeide, verlopen of vreemde sessies worden geweigerd', () => {
  const cookie = signSession('user-123');
  const [id, exp, sig] = cookie.split('.');
  assert.equal(verifySession(`user-999.${exp}.${sig}`), null, 'andere id');
  assert.equal(verifySession(`${id}.${Number(exp) + 100}.${sig}`), null, 'langer geldig gemaakt');
  assert.equal(verifySession(`${id}.${exp}.${sig[0] === 'x' ? 'y' : 'x'}${sig.slice(1)}`), null, 'handtekening');
  assert.equal(verifySession(cookie, Date.now() + 31 * 24 * 3600 * 1000), null, 'verlopen');
  assert.equal(verifySession('onzin'), null);
  assert.equal(verifySession(null), null);
});

test('een sessie van een ander geheim werkt niet', () => {
  const cookie = signSession('user-123');
  process.env.SESSION_SECRET = 'een-heel-ander-geheim-van-zestien';
  assert.equal(verifySession(cookie), null);
  process.env.SESSION_SECRET = 'test-geheim-van-minstens-zestien-tekens';
});

test('zonder (sterk genoeg) geheim zijn sessies uit', () => {
  const cookie = signSession('user-123');
  process.env.SESSION_SECRET = 'kort';
  assert.equal(verifySession(cookie), null);
  process.env.SESSION_SECRET = 'test-geheim-van-minstens-zestien-tekens';
});

test('MCP: alleen met het juiste, lange token', () => {
  const req = (auth) => new Request('http://x/api/mcp', { method: 'POST', headers: auth ? { authorization: auth } : {} });
  process.env.MCP_TOKEN = 'mcp-token-dat-lang-genoeg-is-123';
  assert.equal(isMcpClient(req('Bearer mcp-token-dat-lang-genoeg-is-123')), true);
  assert.equal(isMcpClient(req('Bearer fout')), false);
  assert.equal(isMcpClient(req()), false);
  process.env.MCP_TOKEN = 'kort';
  assert.equal(isMcpClient(req('Bearer kort')), false, 'te kort token = uit');
  delete process.env.MCP_TOKEN;
});
