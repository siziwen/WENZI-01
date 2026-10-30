// Build the v2 "紫微斗数" note set from ziwei-doushu's own data modules and push
// it into the private knowledge base (127.0.0.1:8765).
//
//   node _import/build_notes_v2.cjs          # write _import/notes_v2/*.md (dry run)
//   node _import/build_notes_v2.cjs --post   # delete the old folder + upload the new set
//
// Content comes from the cloned repository (lib/nihai, lib/classics, lib/ziwei),
// never from scraping the running site. Personal archival use only.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = process.cwd();
const OUT = path.join(__dirname, 'notes_v2');
const KB = process.env.KB_BASE_URL || 'http://127.0.0.1:8765';
const DIR = '资料/紫微斗数';
const POST = process.argv.includes('--post');

// ── TS loader (same trick as build_notes.cjs) ────────────────────────────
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

// ── helpers ──────────────────────────────────────────────────────────────
const clean = (s) => String(s ?? '').replace(/\r/g, '').trim();
const cell = (s) => clean(s).replace(/\|/g, '\\|').replace(/\n+/g, ' ');
const bullets = (arr, indent = '') => (arr || []).map((x) => `${indent}- ${clean(x)}`).join('\n');
const table = (headers, rows) => {
  const head = `| ${headers.map(cell).join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((r) => `| ${r.map(cell).join(' | ')} |`).join('\n');
  return [head, sep, body].join('\n');
};
const section = (title, ...blocks) => [`## ${title}`, '', ...blocks.flatMap((b) => [b, ''])].join('\n');

function moduleNotes(intro, modules) {
  const parts = [`> ${intro}`, ''];
  for (const m of modules) {
    parts.push(`## ${m.name}${m.subtitle ? `（${m.subtitle}）` : ''}`, '');
    if (m.description) parts.push(clean(m.description), '');
    if (m.school) parts.push(`- **学派**：${clean(m.school)}`);
    if (m.lessons) parts.push(`- **对应课程**：${clean(m.lessons)}`);
    if (m.status) parts.push(`- **状态**：${clean(m.status)}`);
    if (m.details && m.details.length) parts.push('', '**要点**', '', bullets(m.details));
    for (const ch of m.chapters || []) {
      parts.push('', `### ${ch.title}${ch.subtitle ? ` · ${ch.subtitle}` : ''}`, '');
      if (ch.description) parts.push(clean(ch.description), '');
      if (ch.keyPoints && ch.keyPoints.length) parts.push(bullets(ch.keyPoints));
      if (ch.quotes && ch.quotes.length) parts.push('', ...ch.quotes.map((q) => `> 倪师原话：「${clean(q)}」`));
    }
    if (m.references && m.references.length) parts.push('', `**参考**：${m.references.map(clean).join('、')}`);
    if (m.keywords && m.keywords.length) parts.push('', `**关键词**：${m.keywords.map(clean).join('、')}`);
    parts.push('', '---', '');
  }
  return parts.join('\n');
}

function bookNote(book, label) {
  const chars = (book.chapters || []).reduce(
    (s, c) => s + (c.paragraphs || []).reduce((a, p) => a + (p.text || '').length, 0),
    0,
  );
  const parts = [
    `> 《${book.title}》${book.dynasty ? ` · ${clean(book.dynasty)}` : ''}${book.author ? ` · ${clean(book.author)}` : ''}`,
    '',
    clean(book.intro),
    '',
    `- **收录范围**：仓库版共 ${(book.chapters || []).length} 章、约 ${chars} 字（${label}），非全书全文。`,
    '',
  ];
  for (const ch of book.chapters || []) {
    parts.push(`## ${ch.title}${ch.subtitle ? `（${ch.subtitle}）` : ''}`, '');
    for (const p of ch.paragraphs || []) {
      const n = p.idx ? `**${String(p.idx).padStart(2, '0')}**　` : '';
      parts.push(`${n}${clean(p.text)}`, '');
    }
  }
  return parts.join('\n');
}

// ── 格局：AST 抽取 patterns.push({...}) ──────────────────────────────────
function extractPatterns() {
  const file = path.join(ROOT, 'lib/ziwei/patterns.ts');
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2020, true);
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
  const listText = (node) => (node && ts.isArrayLiteralExpression(node) ? node.elements.map((e) => lit(e)).filter(Boolean) : []);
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

// ── 数据模块 ─────────────────────────────────────────────────────────────
const constants = req('lib/ziwei/constants.ts');
const sihua = req('lib/ziwei/sihua.ts');
const shierShen = req('lib/ziwei/shier-shen.ts');
const famousMod = req('lib/ziwei/famous.ts');
const heming = req('lib/ziwei/heming-knowledge.ts');
const seo = req('lib/seo/knowledge.ts');
const schoolConfig = req('lib/ziwei/school-config.ts');
const tianji = req('lib/nihai/tianji.ts');
const renji = req('lib/nihai/renji.ts');
const diji = req('lib/nihai/diji.ts');
const { ziWeiQuanShu } = req('lib/classics/data/quanshu.ts');
const { ziWeiQuanJi } = req('lib/classics/data/quanji.ts');
const { guSuiFu } = req('lib/classics/data/gusuifu.ts');

const STEMS = constants.STEMS;
const BRANCHES = constants.BRANCHES;
const branchName = (i) => BRANCHES[((i % 12) + 12) % 12];
const STEM_LABEL = { 0: '甲', 1: '乙', 2: '丙', 3: '丁', 4: '戊', 5: '己', 6: '庚', 7: '辛', 8: '壬', 9: '癸' };
const LEVEL_CN = { excellent: '上格', good: '吉格', neutral: '中格', caution: '警惕' };

const notes = [];
const add = (name, title, tags, body) => notes.push({ name, title, tags, body });

// 00 索引
{
  const rows = [
    ['00 总览与索引', '这一篇：内容清单、学习路径、来源与边界'],
    ['01 天纪 · 课程总览', '六大模块、13 章要点、24 集课程与 48 小时讲义结构'],
    ['02 天纪 · 64 卦详解', '六十四卦的卦象、卦义、倪师解读与占断'],
    ['03 天纪 · 风水六诀', '八煞黄泉、九星等堪舆要诀'],
    ['04 天纪 · 24 集课程大纲', '每集上下半场主题与看点'],
    ['05 天纪 · 金句 29 条', '按主题归类的倪师原话'],
    ['06 人纪 · 五部经典总览', '针灸大成、黄帝内经、神农本草经、伤寒论、金匮要略'],
    ['07 人纪 · 针灸临床经验 120 条', '按病症分类的取穴经验'],
    ['08 人纪 · 透针组合 31 式', '透针配伍、主治与配穴'],
    ['09 人纪 · 汉唐方剂 97 首', '方名、主治、组成与立方思路'],
    ['10 人纪 · 经典方剂 25 首', '伤寒论 / 金匮方 + 倪师用法'],
    ['11 地纪 · 未竟之业', '国家地理志、堪舆理论、遗稿'],
    ['12 紫微斗数 · 十四主星速览', '主星一句话定调 + 星性关键词'],
    ['13 紫微斗数 · 安星与四化总表', '十干四化、天魁禄存天马、五行局、纳音、十二宫、时辰'],
    ['14 紫微斗数 · 格局总览 41 格', '必须 / 加分 / 破格条件与古籍出处'],
    ['15 紫微斗数 · 合盘知识', '夫妻宫 14 主星断语、四化、合盘方法论与评分'],
    ['16 紫微斗数 · 十二神煞', '将前、岁前、博士三组十二神'],
    ['17 紫微斗数 · 名人命例 11 位', '出生信息与盘面要点（对照学习）'],
    ['古籍/紫微斗数全书', '原文精选 7 章'],
    ['古籍/紫微斗数全集', '原文精选 5 章'],
    ['古籍/骨髓赋', '全篇 9 章'],
  ];
  const body = [
    '> 这套笔记是把 ziwei-doushu 开源仓库里自带的知识数据（倪海厦天纪/人纪/地纪、三本古籍、十四主星、41 个格局、合盘、神煞、名人命例）整理成可检索的 Markdown。不来自抓取网站。',
    '',
    '## 内容清单',
    '',
    table(['篇目', '内容'], rows),
    '',
    '## 怎么用',
    '',
    '- **想快速查星性**：12 十四主星速览。',
    '- **排完盘要认格局**：14 格局总览（每个格局给了必须 / 加分 / 破格三层条件）。',
    '- **想知道为什么这么断**：01–05 天纪（方法论、64 卦、风水、金句），15 合盘。',
    '- **中医方向**：06–10 人纪（针灸经验、透针、汉唐方剂、经典方剂）。',
    '- **读原文**：古籍目录下三本（收录范围注明在每篇开头）。',
    '',
    '## 检索提示',
    '',
    '知识库是字面检索（多词同时包含），查「紫微斗数」「格局」「针灸」「桂枝汤」「风水」这类实词命中率最高；整句长问句容易 0 命中。',
    '',
    '## 来源与边界',
    '',
    '- 数据源：本地克隆的 ziwei-doushu 开源版（`lib/nihai/*`、`lib/classics/data/*`、`lib/ziwei/*`、`lib/seo/knowledge.ts`）。',
    '- 该仓库自带的古籍与章节都是**节选**，不是全书；每篇开头标注了实际收录章数与字数。',
    '- 网站服务条款禁止爬取/自动化采集，因此本套笔记不包含站点渲染内容，仅取自仓库源码数据。',
    '- 仅供个人学习参考，不构成医疗建议，请勿商用或再分发。',
  ].join('\n');
  add('00-总览与索引', '紫微斗数 · 总览与索引', '紫微斗数,倪海厦,索引,导入', body);
}

// 01 天纪总览
{
  const s = tianji.TIANJI_STATS || {};
  const body = [
    moduleNotes(
      '来源：ziwei-doushu 开源版 lib/nihai/tianji.ts。天纪 1994 年录制，共 24 集（约 48 小时），讲义分《天机道》《人间道》《地脉道》《64 卦易图》。核心学派：紫微斗数→三合派，风水→九星派，易经→象数派，推命→河洛数理派。仅供个人学习参考。',
      tianji.TIANJI_MODULES,
    ),
    '',
    section(
      '天纪数据概览',
      table(['项目', '数量'], [
        ['模块', `${s.totalModules ?? '—'}（已上线 ${s.activeModules ?? '—'}）`],
        ['章节', s.totalChapters ?? '—'],
        ['64 卦', s.totalHexagrams ?? '—'],
        ['风水条目', s.totalFengShui ?? '—'],
        ['课程集数', `${s.videoEpisodes ?? '—'}（高清 ${s.hdEpisodes ?? '—'}）`],
        ['总时长', `${s.videoHours ?? '—'} 小时`],
        ['金句', s.totalQuotes ?? '—'],
        ['录制年份', s.recordYear ?? '—'],
        ['讲义', (s.lectureBooks || []).join('、')],
        ['学派', (s.schools || []).join('、')],
      ]),
    ),
  ].join('\n');
  add('01-倪海厦·天纪（课程总览）', '倪海厦 · 天纪（术数体系 · 课程总览）', '紫微斗数,倪海厦,天纪,导入', body);
}

// 02 64 卦
{
  const rows = (tianji.HEXAGRAMS || []).map((h) => [h.number, h.name, h.composition, `${h.upper}/${h.lower}`, h.meaning]);
  const parts = [
    '> 来源：ziwei-doushu 开源版 lib/nihai/tianji.ts 的 HEXAGRAMS（64 卦）。倪师在《64 卦易图》里逐卦讲象、讲用。',
    '',
    section('六十四卦速查表', table(['#', '卦名', '卦象', '上/下卦', '卦义'], rows)),
  ];
  for (const h of tianji.HEXAGRAMS || []) {
    parts.push('', `### ${h.number}. ${h.name}（${h.composition}）`, '');
    parts.push(`- **卦义**：${clean(h.meaning)}`);
    if (h.niInterpretation) parts.push(`- **倪师解读**：${clean(h.niInterpretation)}`);
    if (h.divination) parts.push(`- **占断**：${clean(h.divination)}`);
  }
  add('02-倪海厦·天纪·64卦详解', '倪海厦 · 天纪 · 64 卦详解', '倪海厦,天纪,易经,六十四卦,导入', parts.join('\n'));
}

// 03 风水六诀
{
  const parts = [
    '> 来源：ziwei-doushu 开源版 lib/nihai/tianji.ts 的 FENGSHUI_ENTRIES。天纪讲义《地脉道》里的堪舆要诀。',
    '',
    table(
      ['条目', '类别', '一句话'],
      (tianji.FENGSHUI_ENTRIES || []).map((f) => [f.title, f.category, (f.description || '').slice(0, 60)]),
    ),
  ];
  for (const f of tianji.FENGSHUI_ENTRIES || []) {
    parts.push('', `## ${f.title}`, '');
    if (f.description) parts.push(clean(f.description), '');
    if (f.keyPoints && f.keyPoints.length) parts.push(bullets(f.keyPoints));
  }
  add('03-倪海厦·天纪·风水六诀', '倪海厦 · 天纪 · 风水六诀（堪舆要诀）', '倪海厦,天纪,风水,堪舆,导入', parts.join('\n'));
}

// 04 24 集课程大纲
{
  const rows = (tianji.TIANJI_EPISODES || []).map((e) => [
    e.dvd,
    e.firstHalf,
    e.secondHalf,
    (e.highlights || []).join('、'),
  ]);
  add(
    '04-倪海厦·天纪·24集课程大纲',
    '倪海厦 · 天纪 · 24 集课程大纲',
    '倪海厦,天纪,课程,导入',
    ['> 来源：ziwei-doushu 开源版 lib/nihai/tianji.ts 的 TIANJI_EPISODES（24 集 × 上下半场）。', ''].join('\n') +
      table(['集', '上半场', '下半场', '看点'], rows),
  );
}

// 05 金句
{
  const byTopic = new Map();
  for (const q of tianji.TIANJI_QUOTES || []) {
    const k = q.topic || '其他';
    if (!byTopic.has(k)) byTopic.set(k, []);
    byTopic.get(k).push(q.text);
  }
  const parts = ['> 来源：ziwei-doushu 开源版 lib/nihai/tianji.ts 的 TIANJI_QUOTES，按主题归类。', ''];
  for (const [topic, list] of byTopic) {
    parts.push(`## ${topic}`, '');
    parts.push(...list.map((t) => `> 「${clean(t)}」`), '');
  }
  add('05-倪海厦·天纪·金句29条', '倪海厦 · 天纪 · 金句 29 条', '倪海厦,天纪,金句,导入', parts.join('\n'));
}

// 06 人纪总览
{
  const s = renji.RENJI_STATS || {};
  const body = [
    moduleNotes(
      '来源：ziwei-doushu 开源版 lib/nihai/renji.ts。人纪为倪师中医授课体系（2004–2005，150+ 集）：针灸大成、黄帝内经、神农本草经、伤寒论、金匮要略。仅供个人学习参考，不构成医疗建议。',
      renji.RENJI_MODULES,
    ),
    '',
    section(
      '人纪数据概览',
      table(['项目', '数量'], [
        ['模块', s.totalModules ?? '—'],
        ['章节', s.totalChapters ?? '—'],
        ['课时', s.totalLessons ?? '—'],
        ['完成年份', s.completionYear ?? '—'],
        ['学习顺序', (s.learningOrder || []).join(' → ')],
        ['针灸临床经验', renji.ACU_EXPERIENCES.length],
        ['透针组合', renji.TRANS_NEEDLING.length],
        ['汉唐方剂', renji.HANTANG_FORMULAS.length],
        ['经典方剂', renji.CLASSIC_FORMULAS.length],
      ]),
    ),
  ].join('\n');
  add('06-倪海厦·人纪（五部经典总览）', '倪海厦 · 人纪（中医五部经典总览）', '倪海厦,人纪,中医,导入', body);
}

// 07 针灸经验
{
  const cats = new Map();
  for (const a of renji.ACU_EXPERIENCES || []) {
    const k = a.category || '其他';
    if (!cats.has(k)) cats.set(k, []);
    cats.get(k).push(a);
  }
  const parts = [
    '> 来源：ziwei-doushu 开源版 lib/nihai/renji.ts 的 ACU_EXPERIENCES，共 ' + (renji.ACU_EXPERIENCES || []).length + ' 条，按病症分类。仅供学习参考，不构成医疗建议。',
    '',
    table(['分类', '条数'], [...cats].map(([k, v]) => [k, v.length])),
  ];
  for (const [cat, list] of cats) {
    parts.push('', `## ${cat}`, '', table(['#', '病症', '取穴'], list.map((a) => [a.id, a.condition, a.acupoints])));
  }
  add('07-倪海厦·人纪·针灸临床经验120条', '倪海厦 · 人纪 · 针灸临床经验 120 条', '倪海厦,人纪,针灸,取穴,导入', parts.join('\n'));
}

// 08 透针
{
  const rows = (renji.TRANS_NEEDLING || []).map((t) => [t.id, t.combo, t.indication, t.supporting, t.source]);
  add(
    '08-倪海厦·人纪·透针组合31式',
    '倪海厦 · 人纪 · 透针组合 31 式',
    '倪海厦,人纪,透针,针灸,导入',
    ['> 来源：ziwei-doushu 开源版 lib/nihai/renji.ts 的 TRANS_NEEDLING。透针是一针贯穿两穴的配伍手法。仅供学习参考。', ''].join('\n') +
      table(['#', '透针', '主治', '配穴', '出处'], rows),
  );
}

// 09 汉唐方剂
{
  const rows = (renji.HANTANG_FORMULAS || []).map((f) => [f.id, f.name, f.indication, f.ingredients || '—', f.theory]);
  add(
    '09-倪海厦·人纪·汉唐方剂97首',
    '倪海厦 · 人纪 · 汉唐方剂 97 首',
    '倪海厦,人纪,方剂,中药,汉唐,导入',
    [
      '> 来源：ziwei-doushu 开源版 lib/nihai/renji.ts 的 HANTANG_FORMULAS。汉唐方是倪师自制的方剂编号体系（汉唐 1–100）。仅供学习参考，请勿自行服药。',
      '',
    ].join('\n') + table(['#', '方名', '主治', '组成', '立方思路'], rows),
  );
}

// 10 经典方剂
{
  const rows = (renji.CLASSIC_FORMULAS || []).map((f) => [f.name, f.source, f.composition, f.indication, f.niUsage]);
  add(
    '10-倪海厦·人纪·经典方剂25首',
    '倪海厦 · 人纪 · 经典方剂 25 首（伤寒 / 金匮）',
    '倪海厦,人纪,方剂,伤寒论,金匮要略,导入',
    ['> 来源：ziwei-doushu 开源版 lib/nihai/renji.ts 的 CLASSIC_FORMULAS。仅供学习参考，不构成医疗建议。', ''].join('\n') +
      table(['方名', '出处', '组成', '主治', '倪师用法'], rows),
  );
}

// 11 地纪
{
  const body = moduleNotes(
    '来源：ziwei-doushu 开源版 lib/nihai/diji.ts。地纪原计划 60 岁后著述，用风水地理解读各国地理志；倪师 2012 年辞世未及完成。现存内容来自天纪课程堪舆部分与后人整理。',
    diji.DIJI_MODULES,
  );
  add('11-倪海厦·地纪（未竟之业）', '倪海厦 · 地纪（未竟之业 · 遗稿与堪舆）', '倪海厦,地纪,风水,导入', body);
}

// 12 十四主星
{
  const { STAR_BRIEF_SEO } = seo;
  const { STAR_DESCRIPTIONS } = constants;
  const rows = [];
  for (const [star, brief] of Object.entries(STAR_BRIEF_SEO || {})) {
    const d = (STAR_DESCRIPTIONS && STAR_DESCRIPTIONS[star]) || {};
    rows.push([star, brief, d.keywords || '—', d.nature || '—']);
  }
  const parts = [
    '> 来源：ziwei-doushu 开源版 lib/seo/knowledge.ts 的 STAR_BRIEF_SEO 与 lib/ziwei/constants.ts 的 STAR_DESCRIPTIONS。',
    '',
    section('速查表', table(['主星', '一句话', '关键词', '星性'], rows)),
  ];
  for (const [star] of Object.entries(STAR_BRIEF_SEO || {})) {
    const d = (STAR_DESCRIPTIONS && STAR_DESCRIPTIONS[star]) || {};
    parts.push('', `## ${star}`, '');
    const rest = Object.entries(d).filter(([k, v]) => !['keywords', 'nature'].includes(k) && (typeof v === 'string' ? v.trim() : Array.isArray(v) && v.length));
    for (const [k, v] of rest) {
      parts.push(`- **${k}**：${Array.isArray(v) ? v.join('、') : clean(v)}`);
    }
  }
  add('12-紫微斗数·十四主星速览', '紫微斗数 · 十四主星速览（星性关键词）', '紫微斗数,主星,星性,导入', parts.join('\n'));
}

// 13 安星与四化总表
{
  const sihuaRows = STEMS.map((stem, i) => {
    const [lu, quan, ke, ji] = constants.SI_HUA_TABLE[i] || [];
    return [stem, lu, quan, ke, ji];
  });
  const starRows = STEMS.map((stem, i) => [
    stem,
    (constants.TIANKUI_TABLE[i] || []).map(branchName).join(' / '),
    branchName(constants.LUCUN_TABLE[i]),
    branchName(constants.TIANMA_TABLE[i]),
  ]);
  add(
    '13-紫微斗数·安星与四化总表',
    '紫微斗数 · 安星与四化总表（排盘必备）',
    '紫微斗数,四化,安星,排盘,导入',
    [
      '> 来源：ziwei-doushu 开源版 lib/ziwei/constants.ts（SI_HUA_TABLE / TIANKUI / LUCUN / TIANMA / JU_NAMES / NAYIN / PALACE_NAMES_ORDER / SHICHEN）。这些表就是排盘程序实际使用的数据。',
      '',
      section('十干四化', table(['年干', '化禄', '化权', '化科', '化忌'], sihuaRows)),
      section('十干安星：天魁 / 禄存 / 天马', table(['年干', '天魁', '禄存', '天马'], starRows)),
      section(
        '五行局',
        table(
          ['纳音五行', '局'],
          Object.entries(constants.ELEMENT_TO_JU || {}).map(([el, ju]) => [el, constants.JU_NAMES[ju] || ju]),
        ),
      ),
      section('十二宫顺序', table(['#', '宫位'], (constants.PALACE_NAMES_ORDER || []).map((n, i) => [i + 1, n]))),
      section(
        '十二时辰',
        table(['地支', '时辰', '时段'], (constants.SHICHEN || []).map((s) => [BRANCHES[s.branch], s.name, s.range])),
      ),
      section(
        '六十甲子纳音',
        table(
          ['#', '纳音'],
          (constants.NAYIN_ELEMENTS || []).map((el, i) => [
            i + 1,
            `${STEMS[i % 10]}${BRANCHES[i % 12]}：${el}`,
          ]),
        ),
      ),
      section(
        '大限 / 流年四化的取法（程序实现）',
        bullets([
          '大限四化按大限宫位干支的天干取 `getDaXianSiHua`。',
          '流年四化按流年天干取 `getLiuNianSiHua`；流月先按节气定月令再取干（`getEffectiveLiuYueMonth`）。',
          '流日、流时各有 `getLiuRiSiHua` / `getLiuShiSiHua`。',
          '自化（宫干四化落在本宫）用 `detectSelfSihua` / `buildAllSelfSihua` 判断，是倪师体系里看出「破格」的关键手法。',
        ]),
      ),
    ].join('\n'),
  );
}

// 14 格局
{
  const patterns = extractPatterns();
  for (const p of patterns) if (p.name && p.name.endsWith('入')) p.name += '命/迁';
  const byLevel = { excellent: [], good: [], neutral: [], caution: [] };
  for (const p of patterns) (byLevel[p.level] || byLevel.neutral).push(p);
  const parts = [
    `> 来源：ziwei-doushu 开源版 lib/ziwei/patterns.ts，共 ${patterns.length} 个格局。每个格局给出「必须 / 加分 / 破格」三层条件与古籍出处。`,
    '',
    section(
      '格局索引',
      table(
        ['层级', '数量', '格局'],
        Object.entries(byLevel)
          .filter(([, arr]) => arr.length)
          .map(([lvl, arr]) => [LEVEL_CN[lvl], arr.length, arr.map((p) => p.name).join('、')]),
      ),
    ),
  ];
  for (const [lvl, arr] of Object.entries(byLevel)) {
    if (!arr.length) continue;
    parts.push('', `## ${LEVEL_CN[lvl]}（${arr.length}）`);
    for (const p of arr) {
      parts.push('', `### ${p.name}`, '');
      if (p.description) parts.push(clean(p.description), '');
      const c = p.conditions || {};
      if (c.required && c.required.length) parts.push('**必须**', '', bullets(c.required), '');
      if (c.bonus && c.bonus.length) parts.push('**加分**', '', bullets(c.bonus), '');
      if (c.breaking && c.breaking.length) parts.push('**破格**', '', bullets(c.breaking), '');
      if (p.palaces && p.palaces.length) parts.push(`- **涉及宫位**：${p.palaces.join('、')}`);
      if (p.source) parts.push(`- **出处**：${clean(p.source)}`);
    }
  }
  add('14-紫微斗数·格局总览41格', `紫微斗数 · 格局总览（${patterns.length} 个格局）`, '紫微斗数,格局,断命,导入', parts.join('\n'));
}

// 15 合盘
{
  const h = heming;
  const parts = ['> 来源：ziwei-doushu 开源版 lib/ziwei/heming-knowledge.ts（基于倪海厦《天纪》体系 + 《紫微斗数全书》断语）。', ''];
  if (h.HEMING_METHODOLOGY) parts.push(clean(h.HEMING_METHODOLOGY), '');
  if (h.STAR_IN_FUQI_GU) {
    parts.push('## 十四主星在夫妻宫', '');
    for (const [star, d] of Object.entries(h.STAR_IN_FUQI_GU)) {
      parts.push(`### ${star}`, '');
      if (d.summary) parts.push(`**${clean(d.summary)}**`, '');
      if (d.good) parts.push(`- 吉象：${clean(d.good)}`);
      if (d.bad) parts.push(`- 凶象：${clean(d.bad)}`);
      if (d.spouse_traits) parts.push(`- 配偶特质：${clean(d.spouse_traits)}`);
      if (d.timing) parts.push(`- 婚期：${clean(d.timing)}`);
      if (d.ni_quote) parts.push(`> 倪师：「${clean(d.ni_quote)}」`);
      parts.push('');
    }
  }
  if (h.SIHUA_IN_FUQI_GU) {
    parts.push('## 四化在夫妻宫', '');
    for (const [k, v] of Object.entries(h.SIHUA_IN_FUQI_GU)) {
      parts.push(`### ${k}`, '', typeof v === 'string' ? clean(v) : bullets(Array.isArray(v) ? v : Object.values(v)), '');
    }
  }
  if (h.MARRIAGE_STARS_BRIEF) {
    parts.push('## 婚姻相关星曜速查', '');
    for (const [k, v] of Object.entries(h.MARRIAGE_STARS_BRIEF)) {
      parts.push(`- **${k}**：${typeof v === 'string' ? clean(v) : JSON.stringify(v)}`);
    }
    parts.push('');
  }
  if (h.HEMING_SCORE_CRITERIA) {
    parts.push('## 合盘评分标准', '');
    for (const [k, v] of Object.entries(h.HEMING_SCORE_CRITERIA)) {
      parts.push(`- **${k}**：${typeof v === 'string' ? clean(v) : JSON.stringify(v)}`);
    }
  }
  add('15-紫微斗数·合盘知识', '紫微斗数 · 合盘知识（夫妻宫断语与方法论）', '紫微斗数,合盘,夫妻宫,导入', parts.join('\n'));
}

// 16 神煞
{
  const name = (x) => (typeof x === 'string' ? x : x.name || JSON.stringify(x));
  const blocks = [
    ['将前十二神', shierShen.JIANG_QIAN_SHEN],
    ['岁前十二神', shierShen.SUI_QIAN_SHEN],
    ['博士十二神', shierShen.BOSHI_SHEN],
  ];
  const parts = ['> 来源：ziwei-doushu 开源版 lib/ziwei/shier-shen.ts。', ''];
  for (const [label, arr] of blocks) {
    if (!arr) continue;
    parts.push(`## ${label}`, '', table(['#', '神煞'], arr.map((x, i) => [i + 1, name(x)])), '');
  }
  if (shierShen.SHIER_SHEN_EN) {
    parts.push(
      '## 英文对照',
      '',
      table(['中文', 'English'], Object.entries(shierShen.SHIER_SHEN_EN).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])),
    );
  }
  add('16-紫微斗数·十二神煞', '紫微斗数 · 十二神煞（将前 / 岁前 / 博士）', '紫微斗数,神煞,导入', parts.join('\n'));
}

// 17 名人命例
{
  const list = Array.isArray(famousMod.FAMOUS_PERSONS) ? famousMod.FAMOUS_PERSONS : Object.values(famousMod.FAMOUS_PERSONS || {});
  const rows = list.map((p) => [
    p.name,
    p.nameEn || '—',
    p.category || '—',
    [p.year, p.month, p.day].filter((x) => x !== undefined).join('-') + (p.hour !== undefined ? ` ${p.hour} 时` : ''),
    p.gender === 'male' ? '男' : p.gender === 'female' ? '女' : '—',
    p.description || '—',
  ]);
  const parts = [
    `> 来源：ziwei-doushu 开源版 lib/ziwei/famous.ts，共 ${list.length} 位。仅出生信息与盘面要点，供对照学习，不作命运断言。`,
    '',
    section('速查表', table(['姓名', '英文', '领域', '生辰', '性别', '简介'], rows)),
  ];
  for (const p of list) {
    parts.push('', `## ${p.name}${p.category ? ` · ${p.category}` : ''}`, '');
    if (p.notable) parts.push(`- **盘面要点**：${clean(p.notable)}`);
    if (p.notableEn) parts.push(`- **英文要点**：${clean(p.notableEn)}`);
    if (p.description) parts.push(`- **简介**：${clean(p.description)}`);
  }
  add(`17-紫微斗数·名人命例${list.length}位`, `紫微斗数 · 名人命例（${list.length} 位）`, '紫微斗数,名人,命例,导入', parts.join('\n'));
}

// 古籍
add(
  '古籍/紫微斗数全书',
  '古籍 · 紫微斗数全书（原文精选）',
  '紫微斗数,古籍,全书,导入',
  bookNote(ziWeiQuanShu, '陈抟祖师传统、后世增补的通行本，仓库只收了重点章节'),
);
add(
  '古籍/紫微斗数全集',
  '古籍 · 紫微斗数全集（原文精选）',
  '紫微斗数,古籍,全集,导入',
  bookNote(ziWeiQuanJi, '与全书互为补充，收 5 卷'),
);
add('古籍/骨髓赋', '古籍 · 骨髓赋（全篇）', '紫微斗数,古籍,骨髓赋,赋文,导入', bookNote(guSuiFu, '赋文短，仓库收得较全'));

// ── 输出 ─────────────────────────────────────────────────────────────────
const FOOTER =
  '\n---\n\n_内容整理自本地克隆的 ziwei-doushu 开源仓库数据文件，仅供个人学习参考，请勿商用或再分发。_\n';
const today = new Date();
const created = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')} 12:00`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let total = 0;
for (const n of notes) {
  n.body = n.body.replace(/\n{3,}/g, '\n\n').trim() + '\n' + FOOTER;
  total += n.body.length;
  const front = ['---', `title: ${n.title}`, `tags: [${n.tags}]`, `created: ${created}`, 'source: 手动录入', '---', ''].join('\n');
  const file = path.join(OUT, `${n.name.replace(/[/\\]/g, '__')}.md`);
  fs.writeFileSync(file, `${front}# ${n.title}\n\n${n.body}`, 'utf8');
  console.log(`${String((n.body.length / 1024).toFixed(1)).padStart(7)} KB  ${n.name}`);
}
console.log(`\n${notes.length} notes, ${(total / 1024).toFixed(1)} KB text -> ${OUT}`);

// ── 上传 ─────────────────────────────────────────────────────────────────
async function post(name, title, tags, body) {
  const front = ['---', `title: ${title}`, `tags: [${tags}]`, `created: ${created}`, 'source: 手动录入', '---', ''].join('\n');
  const content = `${front}# ${title}\n\n${body}`;
  const fd = new FormData();
  fd.append('paths', JSON.stringify([`紫微斗数/${name}.md`]));
  fd.append('files', new Blob([content], { type: 'text/markdown' }), `${name}.md`);
  const res = await fetch(`${KB}/api/upload?dir=${encodeURIComponent('资料')}`, { method: 'POST', body: fd });
  const j = await res.json().catch(() => ({}));
  const saved = (j.saved || [])[0];
  if (res.ok && saved && saved.ok !== false) return saved.rel || saved.name;
  throw new Error(`${res.status} ${JSON.stringify(j)}`);
}

(async () => {
  if (!POST) {
    console.log('dry run; pass --post to replace ' + DIR + ' in ' + KB);
    return;
  }
  // 旧版 11 篇整体移到回收站（delete 只移不删，可恢复）
  const del = await fetch(`${KB}/api/delete`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rel: DIR }),
  }).then((r) => r.json()).catch((e) => ({ ok: false, error: String(e) }));
  console.log(`delete ${DIR}: ${JSON.stringify(del)}`);

  let ok = 0;
  for (const n of notes) {
    try {
      const rel = await post(n.name, n.title, n.tags, n.body);
      ok++;
      console.log(`  + ${rel}`);
    } catch (e) {
      console.error(`  ! ${n.name} -> ${e.message}`);
    }
  }
  const re = await fetch(`${KB}/api/reindex`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    .then((r) => r.json())
    .catch(() => ({}));
  console.log(`\nuploaded ${ok}/${notes.length}; reindex: ${JSON.stringify(re)}`);
})();
