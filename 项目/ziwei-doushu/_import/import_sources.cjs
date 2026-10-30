/**
 * 把 21 篇整理笔记背后的「源码原件」逐字收进私人知识库：
 *   资料/紫微斗数/源码原件/<扁平文件名>.md   （正文是一个围栏代码块，内容与原 .ts 完全一致）
 *   资料/紫微斗数/源码原件/00-原件清单.md   （哪篇笔记来自哪个文件）
 *
 * 只收知识数据模块；应用逻辑（algorithm/cities/school-…、dst、lunar…）不算知识内容，不收。
 * 用法：node _import\import_sources.cjs [--post]
 */
const fs = require('fs');
const path = require('path');

const REPO = 'E:\\DeepSeek Harness\\工作站\\repos\\ziwei-doushu';
const KB = process.env.KB_BASE_URL || 'http://127.0.0.1:8765';
const DIR = '资料/紫微斗数/源码原件';
const COMMIT = 'e478393ad6c865ad6270e978a3164d2f2cb5315b';
const POST = process.argv.includes('--post');

const FILES = [
  ['lib/nihai/tianji.ts', '天纪：6 模块 13 章、64 卦、风水六诀、24 集大纲、29 条金句、课程统计'],
  ['lib/nihai/renji.ts', '人纪：五部经典 15 章、针灸临床经验 120 条、透针 31、汉唐方剂 97、经典方剂 25'],
  ['lib/nihai/diji.ts', '地纪：3 模块、6 章、遗稿'],
  ['lib/nihai/index.ts', '天纪/人纪/地纪 导出与类型'],
  ['lib/classics/data/quanshu.ts', '《紫微斗数全书》原文数据（7 章）'],
  ['lib/classics/data/quanji.ts', '《紫微斗数全集》原文数据（5 章）'],
  ['lib/classics/data/gusuifu.ts', '《骨髓赋》原文数据（9 章）'],
  ['lib/classics/index.ts', '三本古籍的索引与查询函数'],
  ['lib/classics/types.ts', '古籍数据类型定义'],
  ['lib/ziwei/patterns.ts', '41 个格局：必须/加分/破格条件与古籍出处'],
  ['lib/ziwei/heming-knowledge.ts', '合盘：方法论、夫妻宫 14 主星与四化断语、评分标准'],
  ['lib/ziwei/famous.ts', '11 位名人命例'],
  ['lib/ziwei/shier-shen.ts', '十二神煞（将前/岁前/博士）'],
  ['lib/ziwei/constants.ts', '十干四化表、天魁/禄存/天马、五行局、纳音、十二宫、十二时辰'],
  ['lib/ziwei/sihua.ts', '四化计算函数（表在 constants.ts）'],
  ['lib/seo/knowledge.ts', '十四主星一句话与星性关键词（本站 /knowledge 的文案来源）'],
];

const now = new Date();
const created = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} 13:20`;

const notes = [];
let total = 0;

for (const [rel, desc] of FILES) {
  const p = path.join(REPO, rel);
  if (!fs.existsSync(p)) {
    console.warn(`跳过（不存在）: ${rel}`);
    continue;
  }
  const code = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  total += code.length;
  const base = rel.replace(/\//g, '__');
  const head = [
    `> **原文件**：\`${rel}\`（ziwei-doushu @ \`${COMMIT.slice(0, 7)}\`，${(Buffer.byteLength(code) / 1024).toFixed(1)} KB）`,
    `> **用途**：${desc}`,
    `> **说明**：下面是逐字原样贴入的完整文件（未做任何改动），改动只有外层加了 front matter 和围栏。代码许可为仓库根目录 MIT。`,
    '',
  ].join('\n');
  notes.push({
    name: base.replace(/\.ts$/, ''),
    title: `源码原件 · ${rel}`,
    tags: `紫微斗数,源码,ziwei-doushu,导入`,
    body: `${head}~~~ts\n${code.trimEnd()}\n~~~`,
  });
}

const manifest = `> **这份清单**回答「某篇整理笔记是从哪个文件来的」。原文件已逐字收在本目录（\`资料/紫微斗数/源码原件/\`），另有天纪原话层在 \`资料/紫微斗数/天纪原话/\`。

## 整理笔记 ← 源文件

| 整理笔记（\`资料/紫微斗数/\`） | 源文件（仓库 \`lib/\`） |
| --- | --- |
| 01 天纪课程总览 / 04 24集大纲 / 05 金句29条 | \`nihai/tianji.ts\`（TIANJI_MODULES、TIANJI_EPISODES、TIANJI_QUOTES、TIANJI_STATS） |
| 02 64卦详解 | \`nihai/tianji.ts\`（HEXAGRAMS） |
| 03 风水六诀 | \`nihai/tianji.ts\`（FENGSHUI_ENTRIES） |
| 06 人纪总览 | \`nihai/renji.ts\`（五部经典章节） |
| 07 针灸临床120条 / 08 透针31 | \`nihai/renji.ts\`（ACU_EXPERIENCES、TRANS_NEEDLING） |
| 09 汉唐方剂97 / 10 经典方剂25 | \`nihai/renji.ts\`（HANTANG_FORMULAS、CLASSIC_FORMULAS） |
| 11 地纪 | \`nihai/diji.ts\` |
| 12 十四主星速览 | \`seo/knowledge.ts\` + \`ziwei/constants.ts\` |
| 13 安星与四化总表 | \`ziwei/constants.ts\`（SI_HUA_TABLE 等）、\`ziwei/sihua.ts\` |
| 14 格局总览41格 | \`ziwei/patterns.ts\` |
| 15 合盘知识 | \`ziwei/heming-knowledge.ts\` |
| 16 十二神煞 | \`ziwei/shier-shen.ts\` |
| 17 名人命例11位 | \`ziwei/famous.ts\` |
| 古籍/全书·全集·骨髓赋 | \`classics/data/quanshu.ts\`、\`quanji.ts\`、\`gusuifu.ts\` |
| 天纪原话 16 讲 | \`docs/tianji-ziwei/*.md\`（不在 lib 里） |

## 没收的

应用逻辑不属于知识内容，没有收：\`ziwei/algorithm.ts\`（排盘算法）、\`cities.ts\`、\`school-*.ts\`（流派配置）、\`dst-cn.ts\`、\`true-solar-time.ts\`、\`lunar-solar.ts\`、\`share.ts\` 等。需要时随时从本地克隆 \`${'E:\\DeepSeek Harness\\工作站\\repos\\ziwei-doushu'}\` 取。

## 边界

- 仓库代码：MIT（可自由使用，保留版权声明即可）。
- \`docs/tianji-ziwei/\`（天纪原话）：CC BY-NC-SA 4.0，**非商业性使用**；原课程著作权归倪海厦先生及继承人，本站只做个人学习用的短引文整理，收到权利方异议应立即下架。
- 三本古籍是明清公版书，但仓库里的文本是节选（全书 7 章、全集 5 章、骨髓赋 9 章），不是全本。

---

_生成脚本：\`_import/import_sources.cjs\`；原话脚本：\`_import/import_tianji_raw.cjs\`。_`;

notes.unshift({
  name: '00-原件清单',
  title: '紫微斗数 · 原文件清单（整理笔记 ← 源文件）',
  tags: '紫微斗数,源码,索引,导入,ziwei-doushu',
  body: manifest,
});

const OUT = path.join(__dirname, 'notes_sources');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const n of notes) {
  const front = ['---', `title: ${n.title}`, `tags: [${n.tags}]`, `created: ${created}`, 'source: 手动录入', '---', ''].join('\n');
  fs.writeFileSync(path.join(OUT, `${n.name}.md`), `${front}${n.body}\n`, 'utf8');
  console.log(`${String((n.body.length / 1024).toFixed(1)).padStart(8)} KB  ${n.name}`);
}
console.log(`\n${notes.length} files, ${(total / 1024).toFixed(1)} KB code -> ${OUT}`);

async function upload(n) {
  const front = ['---', `title: ${n.title}`, `tags: [${n.tags}]`, `created: ${created}`, 'source: 手动录入', '---', ''].join('\n');
  const fd = new FormData();
  fd.append('paths', JSON.stringify([`紫微斗数/源码原件/${n.name}.md`]));
  fd.append('files', new Blob([`${front}${n.body}\n`], { type: 'text/markdown' }), `${n.name}.md`);
  const res = await fetch(`${KB}/api/upload?dir=${encodeURIComponent('资料')}`, { method: 'POST', body: fd });
  const j = await res.json().catch(() => ({}));
  const saved = (j.saved || [])[0];
  if (res.ok && saved && saved.ok !== false) return saved.rel || saved.name;
  throw new Error(`${res.status} ${JSON.stringify(j)}`);
}

(async () => {
  if (!POST) return console.log('dry run; pass --post to write into ' + DIR);
  let ok = 0;
  for (const n of notes) {
    try {
      console.log(`  + ${await upload(n)}`);
      ok++;
    } catch (e) {
      console.error(`  ! ${n.name} -> ${e.message}`);
    }
  }
  const re = await fetch(`${KB}/api/reindex`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    .then((r) => r.json())
    .catch(() => ({}));
  console.log(`\nuploaded ${ok}/${notes.length}; reindex: ${JSON.stringify(re)}`);
})();
