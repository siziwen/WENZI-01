// Scrape the running ziwei-doushu site into Markdown notes, then POST them into
// the private knowledge base (127.0.0.1:8765, /api/note).
//
//   node _import/import_kb.cjs --dry     # write md files to _import/out, no POST
//   node _import/import_kb.cjs           # scrape + POST
//
// Notes are grouped: one note per 古籍 book, one per 主星 (13 topics merged),
// one per 天纪/人纪/地纪 module set, plus 合盘/术语/格局.
const fs = require('node:fs');
const path = require('node:path');

const BASE = 'http://127.0.0.1:3000';
const KB = 'http://127.0.0.1:8765';
const OUT = path.join(__dirname, 'out');
const DRY = process.argv.includes('--dry');

const STARS = [
  ['紫微', 'ziwei'], ['天机', 'tianji'], ['太阳', 'taiyang'], ['武曲', 'wuqu'],
  ['天同', 'tiantong'], ['廉贞', 'lianzhen'], ['天府', 'tianfu'], ['太阴', 'taiyin'],
  ['贪狼', 'tanlang'], ['巨门', 'jumen'], ['天相', 'tianxiang'], ['天梁', 'tianliang'],
  ['七杀', 'qisha'], ['破军', 'pojun'],
];
const TOPICS = [
  ['overview', '总论'], ['personality', '性格'], ['love', '感情'], ['career', '事业'],
  ['wealth', '财富'], ['health', '健康'], ['family', '家庭'], ['children', '子女'],
  ['move', '迁移'], ['friends', '人际'], ['home', '田宅'], ['spirit', '精神'],
  ['parents', '父母'],
];

function decode(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));
}

function htmlToMd(html) {
  let s = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '');
  s = s.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, t) => `\n# ${stripInline(t)}\n`);
  s = s.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, t) => `\n## ${stripInline(t)}\n`);
  s = s.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, t) => `\n### ${stripInline(t)}\n`);
  s = s.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, (_, t) => `\n#### ${stripInline(t)}\n`);
  s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `- ${stripInline(t)}\n`);
  s = s.replace(/<(p|div|section|article|blockquote|tr)[^>]*>/gi, '\n');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<[^>]+>/g, ' ');
  s = decode(s);
  s = s.split('\n').map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim()).join('\n');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

function stripInline(t) {
  return decode(t.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

async function get(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'kb-import/1.0' } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return await res.text();
}

function mainRegion(html) {
  // keep the <main>...</main> block when present, else whole body
  const m = html.match(/<main[^>]*>([\s\S]*)<\/main>/i);
  return m ? m[1] : html;
}

const notes = [];
function addNote({ title, dir, tags, body, source }) {
  notes.push({ title, dir, tags, body: body.trim(), source });
}

async function scrapeStar(star, slug) {
  const parts = [];
  for (const [topic, label] of TOPICS) {
    const url = `${BASE}/knowledge/${slug}/${topic}`;
    try {
      const html = await get(url);
      const md = htmlToMd(mainRegion(html));
      // drop the site chrome that survives: repeated star title + nav rows
      const body = md
        .split('\n')
        .filter((l) => !/^(\[|\]|←|→|\|)/.test(l))
        .join('\n')
        .trim();
      if (body.length < 40) continue;
      parts.push(`## ${label}\n\n${body}\n`);
    } catch (e) {
      console.error(`  skip ${url}: ${e.message}`);
    }
  }
  if (!parts.length) return;
  addNote({
    title: `紫微斗数 · 主星详解｜${star}`,
    dir: '资料/紫微斗数',
    tags: '紫微斗数,主星,倪海厦,古籍',
    source: `${BASE}/knowledge/${slug}`,
    body: `> 来源：ziwei-doushu 开源版知识库（14 主星 × 13 主题），抓取于 ${new Date().toISOString().slice(0, 16).replace('T', ' ')}\n\n${parts.join('\n')}`,
  });
  console.log(`  star ${star}: ${parts.length}/13 topics`);
}

async function scrapeBook(slug, title, chapterCount) {
  const parts = [];
  for (let i = 0; i < chapterCount; i++) {
    const url = `${BASE}/library/${slug}/${i}`;
    try {
      const html = await get(url);
      const md = htmlToMd(mainRegion(html));
      if (md.length < 40) continue;
      parts.push(md);
    } catch (e) {
      console.error(`  skip ${url}: ${e.message}`);
    }
  }
  if (!parts.length) return;
  addNote({
    title: `古籍 · ${title}（精选）`,
    dir: '资料/紫微斗数/古籍',
    tags: '紫微斗数,古籍,原文',
    source: `${BASE}/library/${slug}`,
    body: `> 来源：ziwei-doushu 古籍原典库「${title}」，抓取于 ${new Date().toISOString().slice(0, 16).replace('T', ' ')}\n\n${parts.join('\n\n---\n\n')}`,
  });
  console.log(`  book ${title}: ${parts.length} chapters`);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('scraping stars…');
  for (const [star, slug] of STARS) await scrapeStar(star, slug);
  console.log('scraping classics…');
  await scrapeBook('quanshu', '紫微斗数全书', 7);
  await scrapeBook('quanji', '紫微斗数全集', 5);
  await scrapeBook('gusuifu', '骨髓赋', 9);

  // mobile/desktop chrome cleanup: drop lines that are pure nav residue
  for (const n of notes) {
    n.body = n.body
      .split('\n')
      .filter((l) => !/^(首页|排盘|古籍原典库|紫微斗数知识库|合盘|术语|我的知识库|返回|上一篇|下一篇)\s*$/.test(l))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  let total = 0;
  for (const n of notes) total += n.body.length;
  console.log(`\n${notes.length} notes, ${(total / 1024).toFixed(0)} KB of text`);

  for (const [i, n] of notes.entries()) {
    const file = path.join(OUT, `${String(i + 1).padStart(2, '0')}-${n.title.replace(/[\\/:*?"<>|\s]+/g, '_')}.md`);
    fs.writeFileSync(file, n.body, 'utf8');
  }
  console.log(`dry run files -> ${OUT}`);

  if (DRY) return;

  let ok = 0;
  for (const n of notes) {
    const res = await fetch(`${KB}/api/note`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: n.title, content: n.body, tags: n.tags, dir: n.dir }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j.ok) {
      ok++;
      console.log(`  + ${n.title}  -> ${j.rel}`);
    } else {
      console.error(`  ! ${n.title}  -> ${res.status} ${JSON.stringify(j)}`);
    }
  }
  console.log(`\nimported ${ok}/${notes.length} notes into ${KB}`);
})();
