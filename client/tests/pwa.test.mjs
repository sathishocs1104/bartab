import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const script = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
function worker(fetch) {
  let handler;
  vm.runInNewContext(script, { self: { location: { origin: 'https://bareasy.example' }, addEventListener: (_, fn) => { handler = fn; } }, URL, Response, fetch });
  return (pathname, mode = 'navigate', method = 'GET') => {
    let result;
    handler({ request: { url: new URL(pathname, 'https://bareasy.example').href, mode, method }, respondWith: value => { result = value; } });
    return result;
  };
}
test('never intercepts API, sockets, writes or cross-origin requests', () => {
  const request = worker(() => { throw new Error('Must not intercept'); });
  for (const url of ['/api/session/bill', '/api/staff/login', '/socket.io/?transport=polling', 'https://other.example/']) assert.equal(request(url), undefined);
  assert.equal(request('/staff', 'navigate', 'POST'), undefined);
  assert.equal(request('/assets/app.js', 'cors'), undefined);
});
test('uses fresh navigation response and preserves server errors', async () => {
  const response = new Response('latest', { status: 500 });
  assert.equal(await worker(async () => response)('/staff'), response);
});
test('offline QR navigation returns generic retry page without saving QR data', async () => {
  const response = await worker(async () => { throw new Error('offline'); })('/r/private-token');
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.text();
  assert.match(body, /Connect to use your bar app/);
  assert.doesNotMatch(body, /private-token/);
});
