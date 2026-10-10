import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseEventsJsonl } from '../src/events.ts';
import { replayAll, replayEvent } from '../src/replay.ts';
import { signBody, signatureHeader, verifySignature } from '../src/hmac.ts';

test('signs a body with sha256 prefix', () => {
  const body = JSON.stringify({ event: 'push' });
  const header = signatureHeader('secret', body);
  assert.match(header, /^sha256=[a-f0-9]{64}$/);
  assert.equal(header, `sha256=${signBody('secret', body)}`);
});

test('verifies a matching signature', () => {
  const body = JSON.stringify({ nginx: { status: 502 } });
  const header = signatureHeader('topsecret', body);
  assert.equal(verifySignature('topsecret', body, header), true);
  assert.equal(verifySignature('wrong', body, header), false);
  assert.equal(verifySignature('topsecret', `${body} `, header), false);
});

test('rejects malformed signature headers', () => {
  const body = JSON.stringify({ ok: true });
  assert.equal(verifySignature('secret', body, 'deadbeef'), false);
  assert.equal(verifySignature('secret', body, 'sha256=not-hex'), false);
});

test('parses valid jsonl events and skips blank lines', () => {
  const text = [
    JSON.stringify({ id: 'evt-1', url: 'http://127.0.0.1:8787/hooks/nginx', body: { status: 200 } }),
    '',
    JSON.stringify({ url: 'http://127.0.0.1:8787/hooks/nginx', body: { status: 404 }, headers: { 'x-test': '1' } }),
  ].join('\n');
  const result = parseEventsJsonl(text);
  assert.equal(result.errors.length, 0);
  assert.equal(result.events.length, 2);
  assert.equal(result.events[0].id, 'evt-1');
  assert.equal(result.events[1].id, 'line-3');
  assert.deepEqual(result.events[1].headers, { 'x-test': '1' });
});

test('reports invalid event lines', () => {
  const text = [
    JSON.stringify({ url: 'http://127.0.0.1:8787/hooks/nginx', body: {} }),
    JSON.stringify({ body: {} }),
    'not json',
    JSON.stringify({ url: 'http://127.0.0.1:8787/hooks/nginx' }),
  ].join('\n');
  const result = parseEventsJsonl(text);
  assert.equal(result.events.length, 1);
  assert.equal(result.errors.length, 3);
  assert.match(result.errors[0], /url/);
  assert.match(result.errors[1], /invalid JSON/);
  assert.match(result.errors[2], /body/);
});

test('dry run does not call fetch', async () => {
  let called = false;
  const result = await replayEvent(
    { id: 'evt-1', url: 'http://127.0.0.1:8787/hooks/nginx', body: { status: 200 } },
    {
      secret: 'secret',
      dryRun: true,
      fetchImpl: async () => {
        called = true;
        return new Response('ok');
      },
    },
  );
  assert.equal(called, false);
  assert.deepEqual(result, { id: 'evt-1', ok: true, status: null });
});

test('sends signature header and records status', async () => {
  const calls: Array<{ url: string; init: any }> = [];
  const result = await replayEvent(
    { id: 'evt-2', url: 'http://127.0.0.1:8787/hooks/nginx', body: { status: 503 }, headers: { 'x-test': '1' } },
    {
      secret: 'secret',
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init });
        return new Response('ok', { status: 202 });
      },
    },
  );
  assert.equal(result.ok, true);
  assert.equal(result.status, 202);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:8787/hooks/nginx');
  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(headers['x-test'], '1');
  assert.match(headers['x-hook-signature'], /^sha256=[a-f0-9]{64}$/);
  assert.equal(calls[0].init.body, JSON.stringify({ status: 503 }));
});

test('replayAll keeps order and delay', async () => {
  const order: string[] = [];
  const results = await replayAll(
    [
      { id: 'a', url: 'http://127.0.0.1:8787/a', body: { n: 1 } },
      { id: 'b', url: 'http://127.0.0.1:8787/b', body: { n: 2 } },
    ],
    {
      secret: 'secret',
      delayMs: 1,
      fetchImpl: async (url) => {
        order.push(String(url));
        return new Response('ok');
      },
    },
  );
  assert.deepEqual(order, ['http://127.0.0.1:8787/a', 'http://127.0.0.1:8787/b']);
  assert.equal(results.every((item) => item.ok), true);
});
