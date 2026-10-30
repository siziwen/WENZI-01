// Build Markdown notes from the ziwei-doushu repo's own knowledge data, then
// POST them into the private knowledge base (127.0.0.1:8765 /api/note).
//
//   node _import/build_notes.cjs        # write _import/notes/*.md (dry run)
//   node _import/build_notes.cjs --post # also import into the knowledge base
//
// Content comes from the cloned repository (lib/nihai, lib/classics, lib/ziwei),
// NOT from scraping the running site. Personal archival use only.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = process.cwd();
const OUT = path.join(__dirname, 'notes');
const KB = process.env.KB_BASE_URL || 'http://127.0.0.1:8765';
const POST = process.argv.includes('--post');

// ── TS loader ────────────────────────────────────────────────────────────
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith('@/')) {
    const target = path.join(ROOT, request.slice(2));
    for (const ext of ['', '.ts', '.tsx', '/index.ts']) {
      if (fs.existsSync(target + ext) && fs.statSync(target + ext).isFile()) {
        return origResolve.call(this, target + ext, parent, ...rest);
      }
    }
    return origResolve.call(this, target, parent, ...rest);
  }
  if (request === 'server-only') return path.join(__dirname, 'server-only-stub.js');
  return origResolve.call(this, request, parent, ...rest);
};
require.extensions['.ts'] = function (mod, filename) {
  const src = fs.readFileSync(filename, 'utf8');
  const out = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  mod._compile(out, filename);
};
const req = (rel) => require(path.join(ROOT, rel));

// ── 格局：从 patterns.ts 的 AST 抽出所有 patterns.push({...}) ────────────
function extractPatterns() {
  const file = path.join(ROOT, 'lib/ziwei/patterns.ts');
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2020, true);
  // only real string content; dynamic expressions yield undefined (caller decides)
  const lit = (node) => {
    if (!node) return undefined;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isTemplateExpression(node)) {
      const head = node.head.text;
      const rest = node.templateSpans.map((s) => s.literal.text).join('');
      return (head + rest).trim() || undefined;
    }
    if (ts.isConditionalExpression(node)) {
      const a = lit(node.whenTrue);
      const b = lit(node.whenFalse);
      if (a && b && a !== b) return `${a} / ${b}`;
      return a || b;
    }
    if (ts.isParenthesizedExpression(node)) return lit(node.expression);
    return undefined;
  };
  const text = (node, fallback) => {
    const v = lit(node);
    if (v) return v;
    const raw = node ? node.getText(src).replace(/\$\{[^}]*\}/g, '').replace(/^['"]|['"]$/g, '').trim() : '';
    return raw && !/[?(){}`]/.test(raw) ? raw : fallback;
  };
  const listText = (node) => {
    if (!node || !ts.isArrayLiteralExpression(node)) return [];
    return node.elements.map((e) => lit(e)).filter(Boolean);
  };
  const results = [];
  const visit = (node) => {
    if (ts.isObjectLiteralExpression(node)) {
      const obj = {};
      for (const prop of node.properties) {
        if (!ts.isPropertyAssignment(prop)) continue;
        const key = prop.name.getText(src).replace(/^['"]|['"]$/g, '');
        const val = prop.initializer;
        if (['name', 'level', 'description', 'source'].includes(key)) obj[key] = text(val, key === 'name' ? '（动态格局）' : undefined);
        if (key === 'palaces') obj.palaces = listText(val);
        if (key === 'conditions' && ts.isObjectLiteralExpression(val)) {
          obj.conditions = {};
          for (const c of val.properties) {
            if (!ts.isPropertyAssignment(c)) continue;
            const ck = c.name.getText(src).replace(/^['"]|['"]$/g, '');
            obj.conditions[ck] = listText(c.initializer);
          }
        }
      }
      if (obj.name && obj.level && obj.description) results.push(obj);
    }
    ts.forEachChild(node, visit);
  };
  visit(src);
  return results;
}

// ── Markdown helpers ─────────────────────────────────────────────────────
const LEVEL_CN = { excellent: '上格', good: '吉格', neutral: '中格', caution: '警惕' };
const md = (s) => String(s ?? '').trim();
const bullets = (arr) => (arr || []).map((x) => `- ${md(x)}`).join('\n');

function moduleNotes(title, intro, modules) {
  const parts = [`> ${intro}`, ''];
  for (const m of modules) {
    parts.push(`## ${m.name}${m.subtitle ? `（${m.subtitle}）` : ''}`, '');
    if (m.description) parts.push(md(m.description), '');
    if (m.school) parts.push(`- **学派**：${m.school}`);
    if (m.lessons) parts.push(`- **对应课程**：${m.lessons}`);
    if (m.details && m.details.length) {
      parts.push('', '### 要点', '', bullets(m.details));
    }
    for (const ch of m.chapters || []) {
      parts.push('', `### ${ch.title}${ch.subtitle ? ` · ${ch.subtitle}` : ''}`, '');
      if (ch.description) parts.push(md(ch.description), '');
      if (ch.keyPoints && ch.keyPoints.length) parts.push(bullets(ch.keyPoints));
      if (ch.quotes && ch.quotes.length) {
        parts.push('', ...ch.quotes.map((q) => `> 倪师原话：「${q}」`));
      }
    }
    if (m.references && m.references.length) {
      parts.push('', `**参考**：${m.references.join('、')}`);
    }
    if (m.keywords && m.keywords.length) {
      parts.push('', `**关键词**：${m.keywords.join('、')}`);
    }
    parts.push('', '---', '');
  }
  return { title, body: parts.join('\n') };
}

function bookNote(book) {
  const parts = [
    `> 《${book.title}》${book.dynasty ? ` · ${book.dynasty}` : ''}${book.author ? ` · ${book.author}` : ''}`,
    '',
    md(book.intro),
    '',
  ];
  for (const ch of book.chapters || []) {
    parts.push(`## ${ch.title}${ch.subtitle ? `（${ch.subtitle}）` : ''}`, '');
    for (const p of ch.paragraphs || []) {
      const n = p.idx ? `**${String(p.idx).padStart(2, '0')}**　` : '';
      parts.push(`${n}${md(p.text)}`, '');
    }
  }
  return { title: `古籍 · ${book.title}（原文精选）`, body: parts.join('\n') };
}

// ── 组装 ─────────────────────────────────────────────────────────────────
const notes = [];

// 1. 十四主星速览
{
  const { STAR_BRIEF_SEO } = req('lib/seo/knowledge.ts');
  const { STAR_DESCRIPTIONS } = req('lib/ziwei/constants.ts');
  const parts = ['> 十四主星一句话定调 + 星性关键词，便于排盘后快速对照。', ''];
  for (const [star, brief] of Object.entries(STAR_BRIEF_SEO || {})) {
    parts.push(`## ${star}`, '', md(brief), '');
    const d = STAR_DESCRIPTIONS && STAR_DESCRIPTIONS[star];
    if (d) {
      if (d.keywords) parts.push(`- **关键词**：${md(d.keywords)}`);
      if (d.nature) parts.push(`- **星性**：${md(d.nature)}`);
      const rest = Object.entries(d).filter(([k]) => !['keywords', 'nature'].includes(k));
      for (const [k, v] of rest) {
        if (typeof v === 'string' && v.trim()) parts.push(`- **${k}**：${md(v)}`);
        else if (Array.isArray(v) && v.length) parts.push(`- **${k}**：${v.join('、')}`);
      }
    }
    parts.push('');
  }
  notes.push({ title: '紫微斗数 · 十四主星速览（星性关键词）', body: parts.join('\n') });
}

// 2-4. 倪海厦 天纪 / 人纪 / 地纪
{
  const { TIANJI_MODULES } = req('lib/nihai/tianji.ts');
  const { RENJI_MODULES } = req('lib/nihai/renji.ts');
  const { DIJI_MODULES } = req('lib/nihai/diji.ts');
  notes.push(moduleNotes(
    '倪海厦 · 天纪（术数体系 · 24 集课程）',
    '来源：ziwei-doushu 开源版 lib/nihai/tianji.ts。天纪 1994 年录制，共 24 集（约 48 小时），讲义分《天机道》《人间道》《地脉道》《64 卦易图》。核心学派：紫微斗数→三合派，风水→九星派，易经→象数派，推命→河洛数理派。仅供个人学习参考。',
    TIANJI_MODULES,
  ));
  notes.push(moduleNotes(
    '倪海厦 · 人纪（中医五部经典）',
    '来源：ziwei-doushu 开源版 lib/nihai/renji.ts。人纪为倪师中医授课体系：针灸大成、黄帝内经、神农本草经、伤寒论、金匮要略。仅供个人学习参考，不构成医疗建议。',
    RENJI_MODULES,
  ));
  notes.push(moduleNotes(
    '倪海厦 · 地纪（未竟之业 · 遗稿与堪舆）',
    '来源：ziwei-doushu 开源版 lib/nihai/diji.ts。地纪原计划 60 岁后著述，用风水地理解读各国地理志；倪师 2012 年辞世未及完成。现存内容来自天纪课程堪舆部分与后人整理。',
    DIJI_MODULES,
  ));
}

// 5-7. 三本古籍
{
  const { ziWeiQuanShu } = req('lib/classics/data/quanshu.ts');
  const { ziWeiQuanJi } = req('lib/classics/data/quanji.ts');
  const { guSuiFu } = req('lib/classics/data/gusuifu.ts');
  for (const b of [ziWeiQuanShu, ziWeiQuanJi, guSuiFu]) {
    if (!b) continue;
    const note = bookNote(b);
    note.title = note.title.replace('（原文精选）', '');
    notes.push(note);
  }
}

// 8. 格局总览
{
  const patterns = extractPatterns();
  for (const p of patterns) {
    // 模板里被解析掉的动态尾巴：`${jiStar.name}化忌入${inMing?'命':'迁'}`
    if (p.name && p.name.endsWith('入')) p.name += '命/迁';
  }
  const byLevel = { excellent: [], good: [], neutral: [], caution: [] };
  for (const p of patterns) (byLevel[p.level] || byLevel.neutral).push(p);
  const parts = [
    `> 来源：ziwei-doushu 开源版 lib/ziwei/patterns.ts，共 ${patterns.length} 个格局。`,
    '> 每个格局给出「必须 / 加分 / 破格」三层条件与古籍出处，可直接对照命盘识别。',
    '',
    '## 格局索引',
    '',
  ];
  for (const [lvl, arr] of Object.entries(byLevel)) {
    if (!arr.length) continue;
    parts.push(`### ${LEVEL_CN[lvl]}（${arr.length}）`, '', arr.map((p) => p.name).join('、'), '');
  }
  for (const [lvl, arr] of Object.entries(byLevel)) {
    if (!arr.length) continue;
    parts.push(`## ${LEVEL_CN[lvl]}`, '');
    for (const p of arr) {
      parts.push(`### ${p.name}`, '');
      if (p.description) parts.push(md(p.description), '');
      if (p.palaces && p.palaces.length) parts.push(`- **涉及宫位**：${p.palaces.join('、')}`);
      const c = p.conditions || {};
      if (c.required && c.required.length) parts.push('- **必须**：', ...c.required.map((x) => `  - ${md(x)}`).join('\n').split('\n'));
      if (c.bonus && c.bonus.length) parts.push('- **加分**：', ...c.bonus.map((x) => `  - ${md(x)}`).join('\n').split('\n'));
      if (c.breaking && c.breaking.length) parts.push('- **破格**：', ...c.breaking.map((x) => `  - ${md(x)}`).join('\n').split('\n'));
      if (p.source) parts.push(`- **出处**：${md(p.source)}`);
      parts.push('');
    }
  }
  notes.push({ title: `紫微斗数 · 格局总览（${patterns.length} 个格局）`, body: parts.join('\n') });
}

// 9. 合盘知识
{
  const h = req('lib/ziwei/heming-knowledge.ts');
  const parts = ['> 来源：ziwei-doushu 开源版 lib/ziwei/heming-knowledge.ts（基于倪海厦《天纪》体系 + 《紫微斗数全书》断语）。', ''];
  if (h.HEMING_METHODOLOGY) parts.push(md(h.HEMING_METHODOLOGY), '');
  if (h.STAR_IN_FUQI_GU) {
    parts.push('## 十四主星在夫妻宫', '');
    for (const [star, d] of Object.entries(h.STAR_IN_FUQI_GU)) {
      parts.push(`### ${star}`, '');
      if (d.summary) parts.push(`**${md(d.summary)}**`, '');
      if (d.good) parts.push(`- 吉象：${md(d.good)}`);
      if (d.bad) parts.push(`- 凶象：${md(d.bad)}`);
      if (d.spouse_traits) parts.push(`- 配偶特质：${md(d.spouse_traits)}`);
      if (d.timing) parts.push(`- 婚期：${md(d.timing)}`);
      if (d.ni_quote) parts.push(`> 倪师：「${md(d.ni_quote)}」`);
      parts.push('');
    }
  }
  if (h.SIHUA_IN_FUQI_GU) {
    parts.push('## 四化在夫妻宫', '');
    for (const [k, v] of Object.entries(h.SIHUA_IN_FUQI_GU)) {
      parts.push(`### ${k}`, '', typeof v === 'string' ? md(v) : bullets(Array.isArray(v) ? v : Object.values(v)), '');
    }
  }
  if (h.MARRIAGE_STARS_BRIEF) {
    parts.push('## 婚姻相关星曜速查', '');
    for (const [k, v] of Object.entries(h.MARRIAGE_STARS_BRIEF)) {
      parts.push(`- **${k}**：${typeof v === 'string' ? md(v) : JSON.stringify(v)}`);
    }
    parts.push('');
  }
  if (h.HEMING_SCORE_CRITERIA) {
    parts.push('## 合盘评分标准', '');
    for (const [k, v] of Object.entries(h.HEMING_SCORE_CRITERIA)) {
      parts.push(`- **${k}**：${typeof v === 'string' ? md(v) : JSON.stringify(v)}`);
    }
  }
  notes.push({ title: '紫微斗数 · 合盘知识（夫妻宫断语与方法论）', body: parts.join('\n') });
}

// 10. 十二神煞
{
  const s = req('lib/ziwei/shier-shen.ts');
  const parts = ['> 来源：ziwei-doushu 开源版 lib/ziwei/shier-shen.ts。将前十二神、岁前十二神、博士十二神。', ''];
  const blocks = [['将前十二神', s.JIANG_QIAN_SHEN], ['岁前十二神', s.SUI_QIAN_SHEN], ['博士十二神', s.BOSHI_SHEN]];
  for (const [label, arr] of blocks) {
    if (!arr) continue;
    parts.push(`## ${label}`, '', arr.map((x) => (typeof x === 'string' ? x : x.name || JSON.stringify(x))).join('、'), '');
  }
  if (s.SHIER_SHEN_EN) {
    parts.push('## 英文对照', '');
    for (const [k, v] of Object.entries(s.SHIER_SHEN_EN)) parts.push(`- ${k} — ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  }
  notes.push({ title: '紫微斗数 · 十二神煞（将前/岁前/博士）', body: parts.join('\n') });
}

// 11. 名人命例
{
  const f = req('lib/ziwei/famous.ts');
  const list = Array.isArray(f.FAMOUS_PERSONS) ? f.FAMOUS_PERSONS : Object.values(f.FAMOUS_PERSONS || {});
  if (list.length) {
    const parts = [`> 来源：ziwei-doushu 开源版 lib/ziwei/famous.ts，共 ${list.length} 位名人命例（仅出生信息与盘面要点，供对照学习）。`, ''];
    for (const p of list) {
      parts.push(`## ${p.name}${p.category ? ` · ${p.category}` : ''}`, '');
      if (p.description) parts.push(md(p.description));
      const birth = [p.year, p.month, p.day].filter((x) => x !== undefined).join('-');
      if (birth) parts.push(`- 出生：${birth}${p.hour !== undefined ? ` ${p.hour} 时` : ''}${p.gender ? ` · ${p.gender === 'male' ? '男' : '女'}` : ''}`);
      if (p.notable) parts.push(`- 盘面要点：${md(p.notable)}`);
      parts.push('');
    }
    notes.push({ title: `紫微斗数 · 名人命例（${list.length} 位）`, body: parts.join('\n') });
  }
}

// ── 输出 ─────────────────────────────────────────────────────────────────
fs.mkdirSync(OUT, { recursive: true });
let total = 0;
const FOOTER =
  '\n---\n\n_内容整理自本地克隆的 ziwei-doushu 开源仓库（王多鱼 AI 开源版 / mikamikasuki fork 的数据文件），仅供个人学习参考，请勿商用或再分发。_\n';

notes.forEach((n, i) => {
  n.body = n.body.replace(/\n{3,}/g, '\n\n').trim() + '\n' + FOOTER;
  total += n.body.length;
  const file = path.join(OUT, `${String(i + 1).padStart(2, '0')}-${n.title.replace(/[\\/:*?"<>|\s（）·]+/g, '_')}.md`);
  fs.writeFileSync(file, `# ${n.title}\n\n${n.body}`, 'utf8');
  console.log(`${String(i + 1).padStart(2, '0')}  ${String((n.body.length / 1024).toFixed(1)).padStart(6)} KB  ${n.title}`);
});
console.log(`\n${notes.length} notes, ${(total / 1024).toFixed(1)} KB text -> ${OUT}`);

(async () => {
  if (!POST) {
    console.log('dry run; pass --post to import into ' + KB);
    return;
  }
  let ok = 0;
  for (const n of notes) {
    const res = await fetch(`${KB}/api/note`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: n.title,
        content: n.body,
        tags: '紫微斗数,倪海厦,古籍,命理,导入',
        dir: n.title.startsWith('古籍') ? '资料/紫微斗数/古籍' : '资料/紫微斗数',
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j.ok) {
      ok++;
      console.log(`  + ${n.title}\n      -> ${j.rel}`);
    } else {
      console.error(`  ! ${n.title} -> ${res.status} ${JSON.stringify(j)}`);
    }
  }
  console.log(`\nimported ${ok}/${notes.length}`);
})();
