// Real Chromium smoke of the exact published commit over raw.githack HTTPS.
// Runs only in the unprivileged PR CI job; never in the trusted reviewer job.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function changedPrototypePages(paths, hasFile = existsSync) {
  if (!Array.isArray(paths)) throw new TypeError('Expected changed paths');
  const names = [...new Set(paths.map(p => /^prototypes\/([a-z0-9-]+)\//.exec(p)?.[1]).filter(Boolean))];
  return names.filter(name => hasFile('prototypes/' + name + '/index.html'))
    .map(name => 'prototypes/' + name + '/index.html');
}

export function previewUrl(sha, page, repo = 'Br0omer/ashen-crusade') {
  if (!/^[a-f0-9]{40}$/i.test(sha) ||
      !/^prototypes\/[a-z0-9-]+\/index\.html$/.test(page) ||
      !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo))
    throw new Error('Unsafe preview URL inputs');
  return 'https://raw.githack.com/' + repo + '/' + sha + '/' + page;
}

export function assertBrowserHealthy(errors) {
  if (!Array.isArray(errors)) throw new TypeError('Browser error list is required');
  if (errors.length) throw new Error('Page/network errors: ' + errors.slice(0, 12).join('; '));
}

export function isRetryableHtmlStatus(status) {
  return status === 404 || status === 429 || status === 500 ||
    status === 502 || status === 503 || status === 504;
}

// Pure formatter for the ready-wait failure. It only describes the state; it
// never decides whether the smoke passes.
export function formatReadyDiagnostics({ url, snapshot, snapshotError, events } = {}) {
  const cut = (value, max) => String(value ?? '').replace(/\s+/g, ' ').slice(0, max);
  const parts = ['url=' + cut(url, 300)];
  if (snapshotError) {
    parts.push('snapshot unavailable: ' + cut(snapshotError, 200));
  } else if (!snapshot || typeof snapshot !== 'object') {
    parts.push('snapshot unavailable');
  } else {
    const image = snapshot.image;
    parts.push('document.readyState=' + cut(snapshot.readyState, 40));
    parts.push(image && typeof image === 'object'
      ? 'image(complete=' + image.complete + ', naturalWidth=' + image.naturalWidth +
        ', naturalHeight=' + image.naturalHeight + ', currentSrc=' + cut(image.currentSrc, 300) + ')'
      : 'image=missing');
    parts.push(snapshot.status && typeof snapshot.status === 'object' && snapshot.status.present
      ? 'status="' + cut(snapshot.status.text, 200) + '"'
      : 'status=missing');
    parts.push(snapshot.play && typeof snapshot.play === 'object' && snapshot.play.present
      ? 'play(present, disabled=' + snapshot.play.disabled + ')'
      : 'play=missing');
  }
  const list = Array.isArray(events) ? events : [];
  parts.push(list.length
    ? 'browser events(' + list.length + '): ' + list.slice(0, 12).map(e => cut(e, 300)).join('; ')
    : 'browser events: none');
  return parts.join(' | ');
}

async function openPreviewHtml(page, url, errors) {
  // Only transient first-document/CDN errors can be retried. Do not retry
  // JS exceptions, CORS, failed images, or a successful HTML that cannot boot.
  for (let attempt = 1; attempt <= 3; attempt++) {
    let status = null, networkError = null;
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      status = response?.status() ?? null;
    } catch (error) {
      if (!/timeout|net::ERR_|navigation failed/i.test(error.message)) throw error;
      networkError = error;
    }
    if (status === 200) return;
    if (!networkError && !isRetryableHtmlStatus(status))
      throw new Error('HTML status ' + status);
    if (attempt === 3)
      throw new Error('HTML unavailable after 3 attempts: ' +
        (networkError?.message || ('status ' + status)));
    // Prior navigation errors are not errors in the successfully loaded game.
    errors.length = 0;
    await new Promise(resolve => setTimeout(resolve, 3500));
  }
}

async function smoke(url) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    // `events` is diagnostic only: it feeds the ready-wait failure message and
    // never affects assertBrowserHealthy(errors) or any pass criterion.
    const events = [];
    const deferredNoticeErrors = [];
    page.on('pageerror', err => {
      const text = err.message.slice(0, 400);
      errors.push(text); events.push('pageerror: ' + text);
    });
    page.on('requestfailed', request => {
      const text = 'request failed: ' + request.url().slice(0, 150) + ' ' + (request.failure()?.errorText || '');
      // The provider's notice may cancel its own ad request when we submit
      // the consent form. Defer only that abort until we know it was a notice.
      if (/^https:\/\/srv\.carbonads\.net\/ads\//.test(request.url()) &&
          request.failure()?.errorText === 'net::ERR_ABORTED') {
        deferredNoticeErrors.push(text); return;
      }
      errors.push(text); events.push(text);
    });
    page.on('console', msg => {
      if (msg.type() === 'error') events.push('console error: ' + msg.text().slice(0, 300));
    });
    page.on('response', response => {
      if (response.status() >= 400) events.push('HTTP ' + response.status() + ' ' + response.url().slice(0, 150));
    });
    await openPreviewHtml(page, url, errors);
    // raw.githack presents a one-time consent form before serving HTML to a
    // fresh browser. Follow only the form that posts back to this exact SHA URL.
    if (await page.title() === 'External Content Notice | rawgit.hack') {
      const proceed = page.getByRole('button', { name: 'Open the page', exact: true });
      const form = await proceed.locator('xpath=ancestor::form').evaluate(element => ({
        action: element.action, method: element.method.toLowerCase(),
      }));
      if (form.action !== url || form.method !== 'post')
        throw new Error('Unexpected preview notice form: ' + JSON.stringify(form));
      await proceed.click({ timeout: 10000 });
      await page.waitForLoadState('domcontentloaded');
      if (page.url() !== url) throw new Error('Preview notice redirected to ' + page.url());
    } else errors.push(...deferredNoticeErrors);
    const documentInfo = await page.evaluate(() => ({
      hasPlayButton: !!document.getElementById('play'),
      title: document.title,
      excerpt: document.body?.innerText?.slice(0, 400) || '',
    }));
    if (!documentInfo.hasPlayButton)
      throw new Error('Preview HTML missing #play: ' + JSON.stringify(documentInfo));
    try {
      await page.waitForFunction(() => {
        const status = document.getElementById('asset-status');
        const button = document.getElementById('play');
        return button && !button.disabled && status && status.textContent.includes('загружен');
      }, null, { timeout: 30000 });
    } catch (waitError) {
      let snapshot = null, snapshotError = null;
      try {
        snapshot = await page.evaluate(() => {
          const img = document.getElementById('hero-preview');
          const status = document.getElementById('asset-status');
          const play = document.getElementById('play');
          return {
            readyState: document.readyState,
            image: img ? { complete: img.complete, naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight, currentSrc: img.currentSrc } : null,
            status: { present: !!status, text: status?.textContent || '' },
            play: { present: !!play, disabled: play ? play.disabled : null },
          };
        });
      } catch (snapshotFailure) { snapshotError = snapshotFailure.message; }
      const failure = new Error(waitError.message.split('\n')[0] + ' | Ready diagnostics: ' +
        formatReadyDiagnostics({ url, snapshot, snapshotError, events }));
      failure.diagnosticsIncluded = true;
      throw failure;
    }
    const ready = await page.evaluate(() => {
      const img = document.getElementById('hero-preview');
      const status = document.getElementById('asset-status');
      return {
        image: !!img && img.complete && img.naturalWidth > 0,
        status: status?.textContent || '',
        startEnabled: !document.getElementById('play')?.disabled,
      };
    });
    if (!ready.image || !ready.startEnabled) throw new Error('Hero canvas not ready: ' + JSON.stringify(ready));
    await page.click('#play', { timeout: 10000 });
    // Observe the UI contract, not lexical globals (the game may later use ES modules).
    await page.waitForFunction(() => {
      const overlay = document.getElementById('start');
      const canvas = document.getElementById('c');
      return overlay && getComputedStyle(overlay).display === 'none' &&
        canvas && canvas.width > 0 && canvas.height > 0;
    }, null, { timeout: 10000 });
    // Allow two actual animation frames to surface errors in the game's render loop.
    await page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assertBrowserHealthy(errors);
    console.log('PASS Browser smoke: hero loaded, preview displayed, start enabled, game running: ' + url);
  } catch (error) {
    throw new Error('Browser smoke failed: ' + error.message +
      (errors.length && !error.diagnosticsIncluded ? ' | Browser events: ' + errors.slice(0, 12).join('; ') : ''));
  } finally {
    await browser.close();
  }
}

async function main() {
  const sha = process.env.PR_HEAD_SHA, base = process.env.PR_BASE_SHA;
  if (!/^[0-9a-f]{40}$/i.test(sha || '') || !/^[0-9a-f]{40}$/i.test(base || ''))
    throw new Error('PR_HEAD_SHA and PR_BASE_SHA must be full immutable SHAs');
  const changes = execFileSync('git', ['diff', '--name-only', base + '...' + sha], { encoding: 'utf8' })
    .split(/\r?\n/).filter(Boolean);
  const pages = changedPrototypePages(changes);
  if (!pages.length) { console.log('SKIP: no changed browser prototype'); return; }
  for (const path of pages) await smoke(previewUrl(sha, path));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
