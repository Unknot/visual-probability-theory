import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const TOPICS_DIR = join(ROOT, 'content', 'topics');

interface Snippet {
  topic: string;
  drawerIndex: number;
  tabId: string;
  lang: 'R' | 'Python';
  code: string;
}

function unescapeHtml(s: string): string {
  return s
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');
}

function extractSnippets(): Snippet[] {
  const snippets: Snippet[] = [];
  const topicDirs = readdirSync(TOPICS_DIR)
    .filter((name) => statSync(join(TOPICS_DIR, name)).isDirectory())
    .sort();

  for (const slug of topicDirs) {
    const metaPath = join(TOPICS_DIR, slug, 'meta.json');
    const lessonPath = join(TOPICS_DIR, slug, 'lesson.md');
    if (!existsSync(metaPath) || !existsSync(lessonPath)) continue;
    const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as { status: string };
    if (meta.status !== 'live') continue;

    const md = readFileSync(lessonPath, 'utf8');
    const drawerRe = /<details class="code-drawer"[\s\S]*?<\/details>/g;
    let drawerMatch: RegExpExecArray | null;
    let drawerIndex = 0;

    while ((drawerMatch = drawerRe.exec(md)) !== null) {
      drawerIndex++;
      const block = drawerMatch[0];
      const tabs = new Map<string, string>();
      const tabRe = /<button[^>]*role="tab"[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g;
      let tabMatch: RegExpExecArray | null;
      while ((tabMatch = tabRe.exec(block)) !== null) {
        tabs.set(tabMatch[1], tabMatch[2].replace(/<[^>]+>/g, '').trim());
      }

      const panelRe = /<div[^>]*role="tabpanel"[^>]*aria-labelledby="([^"]+)"[^>]*>([\s\S]*?)<\/div>\s*(?=<div[^>]*role="tabpanel"|<\/details>)/g;
      let panelMatch: RegExpExecArray | null;
      while ((panelMatch = panelRe.exec(block)) !== null) {
        const tabId = panelMatch[1];
        const label = tabs.get(tabId);
        if (label !== 'R' && label !== 'Python') continue;
        const codeMatch = panelMatch[2].match(/<pre><code>([\s\S]*?)<\/code><\/pre>/);
        if (!codeMatch) continue;
        snippets.push({
          topic: slug,
          drawerIndex,
          tabId,
          lang: label,
          code: unescapeHtml(codeMatch[1]),
        });
      }
    }
  }
  return snippets;
}

function detectPythonRunner(): { cmd: string; args: string[] } {
  const probe = spawnSync('python3', ['-c', 'import numpy, matplotlib'], {
    stdio: 'ignore',
    timeout: 10_000,
  });
  if (probe.status === 0) {
    return { cmd: 'python3', args: [] };
  }
  return { cmd: 'uv', args: ['run', '--with', 'numpy', '--with', 'matplotlib', 'python3'] };
}

const snippets = extractSnippets();
if (snippets.length === 0) {
  console.error('No code-twin snippets found in live lessons.');
  process.exit(1);
}

const pyRunner = detectPythonRunner();
console.log(
  `Running ${snippets.length} code-twin snippet(s) (Python runner: ${pyRunner.cmd}${pyRunner.args.length ? ' ' + pyRunner.args.join(' ') : ''})...`,
);

let failed = 0;
for (const s of snippets) {
  const workDir = mkdtempSync(join(tmpdir(), 'vp-twin-'));
  const start = Date.now();
  try {
    if (s.lang === 'R') {
      const scriptPath = join(workDir, 'twin.R');
      writeFileSync(scriptPath, `pdf(NULL)\n${s.code}\n`, 'utf8');
      execFileSync('Rscript', [scriptPath], {
        cwd: workDir,
        timeout: 30_000,
        stdio: 'pipe',
      });
    } else {
      const scriptPath = join(workDir, 'twin.py');
      writeFileSync(scriptPath, `${s.code}\n`, 'utf8');
      execFileSync(pyRunner.cmd, [...pyRunner.args, scriptPath], {
        cwd: workDir,
        timeout: 60_000,
        stdio: 'pipe',
        env: { ...process.env, MPLBACKEND: 'Agg' },
      });
    }
    const ms = Date.now() - start;
    console.log(`  ✓ ${s.topic} [drawer #${s.drawerIndex} · ${s.lang}] (${ms} ms)`);
  } catch (err) {
    failed++;
    const e = err as { stderr?: Buffer; stdout?: Buffer; message: string };
    const detail = (e.stderr?.toString() || e.stdout?.toString() || e.message).trim().slice(0, 400);
    console.error(`  ✗ ${s.topic} [drawer #${s.drawerIndex} · ${s.lang}]: ${detail}`);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

if (failed > 0) {
  console.error(`Code-twin verification failed: ${failed}/${snippets.length} snippet(s) failed.`);
  process.exit(1);
}
console.log(`✓ All ${snippets.length} code-twin snippet(s) executed cleanly.`);
