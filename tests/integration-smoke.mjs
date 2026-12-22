import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server.js';

const app = createApp();
const server = http.createServer(app);

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

try {
  // 1. Health endpoint
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthBody = await healthRes.json();
  assert.deepEqual(healthBody, { status: 'ok' });
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(healthRes.headers.get('x-powered-by'), null);

  // 2. Built SPA index page
  const indexRes = await fetch(`${baseUrl}/`);
  assert.equal(indexRes.status, 200);
  const html = await indexRes.text();
  assert.match(html, /EduFísica/);
  assert.match(html, /fonts\.googleapis\.com.*Lexend/);

  // 3. Unknown API route returns 404 JSON
  const notFoundRes = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(notFoundRes.status, 404);

  // 4. Sensitive file access blocked
  const forbiddenRes = await fetch(`${baseUrl}/package.json`);
  assert.equal(forbiddenRes.status, 403);

  console.log('Integration smoke tests passed successfully.');
} finally {
  server.close();
}
