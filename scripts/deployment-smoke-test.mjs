import { strict as assert } from 'node:assert';

const baseUrl = (process.argv[2] || process.env.SMOKE_BASE_URL || '').replace(/\/$/, '');
if (!baseUrl) throw new Error('Usage: node scripts/deployment-smoke-test.mjs <base-url>');

const checks = [
  { path: '/', name: 'app shell' },
  { path: '/login', name: 'login route' },
  { path: '/robots.txt', name: 'robots.txt' },
  { path: '/sitemap.xml', name: 'sitemap.xml' },
  { path: '/app-version.json', name: 'version manifest' },
];

for (const check of checks) {
  const response = await fetch(`${baseUrl}${check.path}`, { redirect: 'follow' });
  assert.equal(response.ok, true, `${check.name} returned ${response.status}`);
  const body = await response.text();
  assert.ok(body.length > 0, `${check.name} returned an empty response`);

  if (check.path === '/') {
    assert.match(body, /<title>[^<]*PuraTrip/i, 'app shell is missing the PuraTrip title');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff', 'missing nosniff header');
    assert.ok(response.headers.get('content-security-policy'), 'missing Content-Security-Policy header');
  }
  if (check.path === '/robots.txt') assert.match(body, /Sitemap:/i, 'robots.txt has no sitemap');
  if (check.path === '/sitemap.xml') assert.match(body, /<urlset/i, 'sitemap is not XML urlset content');
  if (check.path === '/app-version.json') assert.match(body, /"version"\s*:/i, 'version manifest has no version');

  console.log(`PASS ${check.name}: ${response.status}`);
}

console.log(`Smoke tests passed for ${baseUrl}`);
