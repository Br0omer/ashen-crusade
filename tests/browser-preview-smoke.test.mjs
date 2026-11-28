import test from 'node:test';
import assert from 'node:assert/strict';
import { changedPrototypePages, previewUrl, assertBrowserHealthy, isRetryableHtmlStatus,
  formatReadyDiagnostics } from './browser-preview-smoke.mjs';

test('only changed prototypes with index pages are smoke-tested', () => {
  const names = changedPrototypePages([
    'prototypes/rifles-b1/js/render.js', 'prototypes/rifles-b1/index.html',
    'docs/increments/x.md', 'tests/arch062-contract.cjs',
    'prototypes/no-index/js/gameplay.js',
  ], p => p === 'prototypes/rifles-b1/index.html');
  assert.deepEqual(names, ['prototypes/rifles-b1/index.html']);
});

test('preview URLs are immutable SHA-pinned and reject path traversal', () => {
  const sha = 'a'.repeat(40);
  assert.equal(previewUrl(sha, 'prototypes/rifles-b1/index.html'),
    'https://raw.githack.com/Br0omer/ashen-crusade/' + sha + '/prototypes/rifles-b1/index.html');
  assert.throws(() => previewUrl('main', 'prototypes/rifles-b1/index.html'));
  assert.throws(() => previewUrl(sha, '../arch062/index.html'));
  assert.throws(() => previewUrl(sha, 'prototypes/../index.html'));
});

test('runtime exceptions and failed asset requests prevent browser smoke PASS', () => {
  assert.doesNotThrow(() => assertBrowserHealthy([]));
  assert.throws(() => assertBrowserHealthy(['Uncaught Error: render failed']), /render failed/);
  assert.throws(() => assertBrowserHealthy(['request failed: hero-approved.webp ERR_CORS']), /ERR_CORS/);
});

test('only transient first HTML response statuses are retryable', () => {
  for (const status of [404, 429, 500, 502, 503, 504])
    assert.equal(isRetryableHtmlStatus(status), true);
  for (const status of [200, 301, 302, 400, 401, 403, 418])
    assert.equal(isRetryableHtmlStatus(status), false);
});

test('ready-wait diagnostics report image, status, button, readyState, URL and events', () => {
  const url = 'https://raw.githack.com/Br0omer/ashen-crusade/' + 'a'.repeat(40) + '/prototypes/rifles-b1/index.html';
  const text = formatReadyDiagnostics({
    url,
    snapshot: {
      readyState: 'interactive',
      image: { complete: false, naturalWidth: 0, naturalHeight: 0, currentSrc: 'https://example.test/hero.webp' },
      status: { present: true, text: 'Загрузка героя…' },
      play: { present: true, disabled: true },
    },
    events: ['request failed: hero.webp net::ERR_FAILED', 'HTTP 503 https://example.test/hero.webp'],
  });
  for (const part of [url, 'document.readyState=interactive', 'complete=false', 'naturalWidth=0',
    'naturalHeight=0', 'currentSrc=https://example.test/hero.webp', 'status="Загрузка героя…"',
    'play(present, disabled=true)', 'browser events(2)', 'ERR_FAILED', 'HTTP 503'])
    assert.ok(text.includes(part), 'missing: ' + part);
});

test('ready-wait diagnostics tolerate missing elements, failed snapshots and bound output', () => {
  const missing = formatReadyDiagnostics({ url: 'u', events: [], snapshot: {
    readyState: 'loading', image: null, status: { present: false, text: '' }, play: { present: false, disabled: null } } });
  assert.match(missing, /image=missing/);
  assert.match(missing, /status=missing/);
  assert.match(missing, /play=missing/);
  assert.match(missing, /browser events: none/);
  assert.match(formatReadyDiagnostics({ url: 'u', snapshotError: 'Target closed' }), /snapshot unavailable: Target closed/);
  assert.match(formatReadyDiagnostics(), /snapshot unavailable/);
  const many = formatReadyDiagnostics({ url: 'u', snapshot: null,
    events: Array.from({ length: 20 }, (_, i) => 'e' + i + 'x'.repeat(500)) });
  assert.ok(many.includes('browser events(20)') && many.includes('e11') && !many.includes('e12'));
  assert.ok(many.length < 4200);
});
