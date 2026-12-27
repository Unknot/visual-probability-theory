import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium, type Page } from 'playwright-core';

const ROOT = resolve(process.cwd());
const DIST_DIR = join(ROOT, 'dist');
const TOPICS_DIR = join(ROOT, 'content', 'topics');
const SCREENSHOT_DIR = join(ROOT, '.smoke-screenshots');
const SAVE_SCREENSHOTS = process.argv.includes('--screenshots');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function findChromiumExecutable(): string | undefined {
  if (process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)) {
    return process.env.CHROMIUM_PATH;
  }

  const pwCache = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(pwCache)) {
    const entries = readdirSync(pwCache).sort().reverse();
    for (const dir of entries) {
      if (!dir.startsWith('chromium-')) continue;
      for (const sub of ['chrome-linux', 'chrome-linux64']) {
        const candidate = join(pwCache, dir, sub, 'chrome');
        if (existsSync(candidate)) return candidate;
      }
    }
    for (const dir of entries) {
      if (!dir.startsWith('chromium_headless_shell-')) continue;
      for (const sub of ['chrome-linux', 'chrome-linux64']) {
        const candidate = join(pwCache, dir, sub, 'headless_shell');
        if (existsSync(candidate)) return candidate;
      }
    }
  }

  for (const sysPath of ['/usr/bin/chromium-browser', '/usr/bin/chromium', '/usr/bin/google-chrome']) {
    if (existsSync(sysPath)) return sysPath;
  }
  return undefined;
}

function getLiveTopics(): string[] {
  return readdirSync(TOPICS_DIR)
    .filter((name) => statSync(join(TOPICS_DIR, name)).isDirectory())
    .sort()
    .filter((slug) => {
      const metaPath = join(TOPICS_DIR, slug, 'meta.json');
      if (!existsSync(metaPath)) return false;
      const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as { status: string };
      return meta.status === 'live';
    });
}

function startStaticServer(): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0];
      const safePath = normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);
      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = join(DIST_DIR, 'index.html');
      }
      try {
        const data = readFileSync(filePath);
        res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] ?? 'application/octet-stream' });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind static server port.'));
        return;
      }
      resolvePromise({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

async function checkActiveView(
  page: Page,
  activeViewSelector: string,
  label: string,
  failures: string[],
  checkCanvases: boolean,
): Promise<void> {
  const result = await page.evaluate(
    ({ sel, doCanvas }) => {
      const katexErrors = document.querySelectorAll('.katex-error').length;
      const overflow = document.documentElement.scrollWidth > window.innerWidth + 2;
      const scrollWidth = document.documentElement.scrollWidth;
      const innerWidth = window.innerWidth;
      const badCanvases: string[] = [];
      let canvasCount = 0;

      if (doCanvas) {
        const root = document.querySelector(sel);
        if (root) {
          const canvases = Array.from(root.querySelectorAll('canvas'));
          canvasCount = canvases.length;
          for (const c of canvases) {
            const rect = c.getBoundingClientRect();
            if (c.width === 0 || c.height === 0 || rect.width === 0 || rect.height === 0) {
              badCanvases.push(c.id || '(unnamed canvas)');
            }
          }
        }
      }

      return { katexErrors, overflow, scrollWidth, innerWidth, badCanvases, canvasCount };
    },
    { sel: activeViewSelector, doCanvas: checkCanvases },
  );

  if (result.katexErrors > 0) {
    failures.push(`${label}: found ${result.katexErrors} .katex-error element(s)`);
  }
  if (result.overflow) {
    failures.push(`${label}: horizontal overflow (${result.scrollWidth}px > ${result.innerWidth}px)`);
  }
  if (checkCanvases && result.canvasCount === 0) {
    failures.push(`${label}: expected at least 1 canvas inside ${activeViewSelector}`);
  }
  if (result.badCanvases.length > 0) {
    failures.push(`${label}: zero-sized canvas(es): ${result.badCanvases.join(', ')}`);
  }
}

async function setTheme(page: Page, target: 'light' | 'dark'): Promise<void> {
  const current = await page.evaluate(() => document.documentElement.getAttribute('data-theme') ?? 'light');
  if (current !== target) {
    await page.click('#theme-toggle');
    await page.waitForTimeout(120);
  }
  const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme') ?? 'light');
  if (after !== target) {
    throw new Error(`Theme toggle failed: expected "${target}", got "${after}"`);
  }
}

async function main(): Promise<void> {
  if (!existsSync(DIST_DIR)) {
    console.error('Missing dist/ directory. Run `npm run build` before `npm run test:smoke`.');
    process.exit(1);
  }

  const executablePath = findChromiumExecutable();
  if (!executablePath) {
    console.error('No Chromium executable found. Set CHROMIUM_PATH or run `npx playwright-core install chromium`.');
    process.exit(1);
  }

  if (SAVE_SCREENSHOTS) {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  const liveTopics = getLiveTopics();
  const routes: Array<{ name: string; hash: string; view: string; isLesson: boolean; hasCanvas: boolean }> = [
    { name: 'roadmap', hash: '#/', view: '#view-roadmap', isLesson: false, hasCanvas: false },
    { name: 'graph', hash: '#/graph', view: '#view-graph', isLesson: false, hasCanvas: true },
    ...liveTopics.map((slug) => ({
      name: slug,
      hash: `#/topic/${slug}`,
      view: '#view-lesson',
      isLesson: true,
      hasCanvas: true,
    })),
  ];

  const xdgTmp = mkdtempSync(join(tmpdir(), 'vp-xdg-'));
  const server = await startStaticServer();
  const failures: string[] = [];
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  console.log(`Smoke testing ${routes.length} routes using ${executablePath}...`);

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
    env: {
      ...process.env,
      XDG_DATA_HOME: join(xdgTmp, 'data'),
      XDG_CONFIG_HOME: join(xdgTmp, 'config'),
    },
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(server.url, { waitUntil: 'networkidle' });

    for (const r of routes) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`${server.url}/${r.hash}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(`${r.view}:not(.is-inactive)`);
      if (r.isLesson) {
        await page.waitForSelector('#view-lesson canvas', { timeout: 10_000 });
      }
      await page.waitForTimeout(r.name === 'graph' ? 800 : 250);

      // Desktop Light
      await setTheme(page, 'light');
      await checkActiveView(page, r.view, `${r.name} [desktop light]`, failures, r.hasCanvas);
      if (SAVE_SCREENSHOTS) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(80);
        await page.screenshot({
          path: join(SCREENSHOT_DIR, `${r.name}-desktop-light.png`),
          fullPage: r.isLesson,
        });
      }

      // Desktop Dark
      await setTheme(page, 'dark');
      await checkActiveView(page, r.view, `${r.name} [desktop dark]`, failures, r.hasCanvas);
      if (SAVE_SCREENSHOTS) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(80);
        await page.screenshot({
          path: join(SCREENSHOT_DIR, `${r.name}-desktop-dark.png`),
          fullPage: r.isLesson,
        });
      }

      // Lesson interactive smoke checks
      if (r.isLesson) {
        await setTheme(page, 'light');
        const pill = page.locator('#view-lesson .viz-presets .pill').first();
        if (await pill.count()) {
          await pill.click();
          await page.waitForTimeout(100);
        }
        const quizOpt = page.locator('#view-lesson .quiz-card .quiz-opt').first();
        if (await quizOpt.count()) {
          await quizOpt.click();
          const fbVisible = await page.locator('#view-lesson .quiz-feedback.is-visible').first().textContent();
          if (!fbVisible || !fbVisible.trim()) {
            failures.push(`${r.name}: quiz feedback did not populate after click`);
          }
          const quizKatexErr = await page.locator('#view-lesson .quiz-feedback .katex-error').count();
          if (quizKatexErr > 0) {
            failures.push(`${r.name}: quiz feedback contains ${quizKatexErr} .katex-error element(s)`);
          }
        }
        const hlEl = page.locator('#view-lesson .math-display [data-hl]').first();
        if (await hlEl.count()) {
          await page.mouse.move(0, 0);
          await hlEl.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await page.waitForTimeout(80);
          await hlEl.hover();
          await page.waitForTimeout(80);
          const tipCheck = await page.evaluate(() => {
            const tip = document.getElementById('vp-math-tip');
            return {
              visible: Boolean(tip?.classList.contains('is-visible')),
              textLen: tip?.textContent?.trim().length ?? 0,
              katexErr: tip ? tip.querySelectorAll('.katex-error').length : 0,
              overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
            };
          });
          if (!tipCheck.visible || tipCheck.textLen === 0) {
            failures.push(`${r.name}: hovering [data-hl] did not show #vp-math-tip`);
          }
          if (tipCheck.katexErr > 0) {
            failures.push(`${r.name}: #vp-math-tip contains ${tipCheck.katexErr} .katex-error element(s)`);
          }
          if (tipCheck.overflow) {
            failures.push(`${r.name}: horizontal overflow while showing #vp-math-tip`);
          }
          await page.mouse.move(0, 0);
          await page.waitForTimeout(40);
        }
        const drawer = page.locator('#view-lesson .code-drawer').first();
        if (await drawer.count()) {
          await drawer.locator('> summary').click();
          const pyTab = drawer.locator('[role="tab"]', { hasText: 'Python' }).first();
          if (await pyTab.count()) {
            await pyTab.click();
            const pyTabId = await pyTab.getAttribute('id');
            if (pyTabId) {
              const isHidden = await page
                .locator(`#view-lesson [role="tabpanel"][aria-labelledby="${pyTabId}"]`)
                .getAttribute('hidden');
              if (isHidden !== null) {
                failures.push(`${r.name}: Python tabpanel remained hidden after clicking tab`);
              }
            }
          }
        }
      }

      // Mobile 360px Light
      await setTheme(page, 'light');
      await page.setViewportSize({ width: 360, height: 740 });
      await page.waitForTimeout(200);
      await checkActiveView(page, r.view, `${r.name} [mobile light]`, failures, r.hasCanvas);

      console.log(`  ✓ ${r.name} (desktop light/dark + mobile light)`);
    }

    await context.close();
  } finally {
    await browser.close();
    await server.close();
    rmSync(xdgTmp, { recursive: true, force: true });
  }

  for (const e of pageErrors) failures.push(`pageerror: ${e}`);
  for (const e of consoleErrors) failures.push(`console.error: ${e}`);

  if (failures.length > 0) {
    console.error(`Smoke test failed with ${failures.length} issue(s):`);
    for (const f of failures) console.error(`  ✗ ${f}`);
    process.exit(1);
  }

  console.log(
    `✓ Smoke test passed: ${routes.length} routes, 0 pageerrors, 0 console errors, 0 .katex-error, all canvases sized, no horizontal overflow.`,
  );
  if (SAVE_SCREENSHOTS) {
    console.log(`  Screenshots saved to ${SCREENSHOT_DIR}`);
  }
}

void main();
