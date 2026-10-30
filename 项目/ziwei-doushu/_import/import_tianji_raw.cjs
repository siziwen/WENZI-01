/**
 * 把仓库 docs/tianji-ziwei/ 下的「倪海厦《天纪》紫微斗数原话」原文件
 * （16 个讲次 + README + LICENSE）原样整理进私人知识库：
 *   资料/紫微斗数/天纪原话/<讲次>.md
 *   资料/紫微斗数/天纪原话/00-索引·收录范围与许可.md
 *
 * 内容逐字保留（含 B 站时间戳链接），只额外加 YAML front matter 与出处说明头。
 * 用法：node _import\import_tianji_raw.cjs [--post]
 */
const fs = require('fs');
const path = require('path');

const SRC = 'E:\\DeepSeek Harness\\工作站\\repos\\ziwei-doushu\\docs\\tianji-ziwei';
const KB = process.env.KB_BASE_URL || 'http://127.0.0.1:8765';
const DIR = '资料/紫微斗数/天纪原话';
const COMMIT = 'e478393ad6c865ad6270e978a3164d2f2cb5315b';
const POST = process.argv.includes('--post');

const now = new Date();
const created = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} 13:00`;

const readme = fs.readFileSync(path.join(SRC, 'README.md'), 'utf8');
const license = fs.readFileSync(path.join(SRC, 'LICENSE.md'), 'utf8');

/** 从 README 的分讲目录表解析：讲次 / 内容 / 条数 */
const rows = [];
for (const line of readme.split(/\r?\n/)) {
  const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|$/);
  if (m && m[1] !== '讲次') rows.push({ lecture: m[1], topic: m[2], count: Number(m[3]), file: m[4] });
}

const notes = [];

/** 讲次笔记：原文逐字保留 */
for (const r of rows) {
  const p = path.join(SRC, r.file);
  if (!fs.existsSync(p)) {
    console.warn(`跳过（文件不存在）: ${r.file}`);
    continue;
  }
  const raw = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n').trim();
  const title = `倪海厦·天纪 ${r.lecture}｜${r.topic}（原话 ${r.count} 条）`;
  const head = [
    `> **原文件**：\`docs/tianji-ziwei/${r.file}\`（ziwei-doushu @ \`${COMMIT.slice(0, 7)}\`，2026-10-30 收进知识库）`,
    `> **内容**：倪海厦《天纪》${r.lecture} 讲紫微斗数部分的**原话短引文**，共 ${r.count} 条，每条带 B 站时间戳，可点回原视频那一秒核对。`,
    `> **许可**：CC BY-NC-SA 4.0（目录级许可，见「00 索引」）；原课程著作权归倪海厦先生及权利继承人，本库仅个人学习研究用，不商用、不外传。`,
    '',
    '',
  ].join('\n');
  notes.push({ name: r.file.replace(/\.md$/, ''), title, tags: `紫微斗数,倪海厦,天纪,原话,${r.lecture}`, body: head + raw });
}

/** 索引笔记：收录范围 + 分讲目录 + 许可 */
const table = [
  '| 讲次 | 内容 | 条数 |',
  '| --- | --- | --- |',
  ...rows.map((r) => `| ${r.lecture} | ${r.topic} | ${r.count} |`),
].join('\n');

const indexBody = `> **原文件来源**：\`ziwei-doushu\` 仓库 \`docs/tianji-ziwei/\`（commit \`${COMMIT.slice(0, 7)}\`），本目录共 18 个文件、约 700 KB，本次全部原样收进知识库。原始语料来自姊妹仓库 [nihai-tianji-corpus](https://github.com/Renhuai123/nihai-tianji-corpus)（天纪全量语料，提交 \`462faa4\`），内容以语料库为准。

## 这是什么

倪海厦先生《天纪》课程里**紫微斗数部分**的原话短引文，共 **1848 条**，按讲次整理，每条带出处时间，点时间链接可跳回 B 站原视频的那一秒自行核对。

这是「原文件」层，不是整理稿：本站点导入的 21 篇整理笔记（\`资料/紫微斗数/00-…\` 至 \`17-…\`）是二次归纳；想核对倪师原话、找出处，直接搜这一层。

## 收录范围（原文件自己的说明）

- 紫微斗数 **14 讲**：2上 至 15上，全部收录，共 1808 条。
- **补充 1**：19上 第 2–4 段（紫微在堪舆中的运用、斗君、流月流日），29 条。
- **补充 2**：24下 里讲紫微的片段，11 条。
- 不收录：1上 的斗数片段（语料里无对应条目）、完整逐字稿（只有短引文）、视频截图与任何视听内容（出处均指向 B 站原页面）。

## 分讲目录

${table}

## 怎么检索

- 搜**原话里的短语**最容易命中，例如「以果决行」「命是天定的」「红鸾天喜」「斗君」「化忌冲命」；
- 多词是 AND，用 2~3 个词；
- 每条格式：\`[时:分:秒](B站链接) 「原话」 <sub>主题标签</sub>\`，主题标签是分类路径（如 \`方法论 › 因果观:谈果不谈因\`），也可以拿来搜。

## 许可与边界

${license.split('\n').filter(Boolean).slice(1).join('\n')}

---

_原文件逐字保留，仅加 front matter 与上面这段出处说明；未改动任何一条引文与链接。_`;

notes.unshift({
  name: '00-索引·收录范围与许可',
  title: '倪海厦·天纪紫微斗数原话 · 索引与收录范围',
  tags: '紫微斗数,倪海厦,天纪,原话,索引,导入',
  body: indexBody,
});

// ── 本地预览 + 上传 ──────────────────────────────────────────────────────
const OUT = path.join(__dirname, 'notes_tianji_raw');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let total = 0;
for (const n of notes) {
  total += n.body.length;
  const front = ['---', `title: ${n.title}`, `tags: [${n.tags}]`, `created: ${created}`, 'source: 手动录入', '---', ''].join('\n');
  fs.writeFileSync(path.join(OUT, `${n.name}.md`), `${front}${n.body}\n`, 'utf8');
  console.log(`${String((n.body.length / 1024).toFixed(1)).padStart(8)} KB  ${n.name}`);
}
console.log(`\n${notes.length} files, ${(total / 1024).toFixed(1)} KB text -> ${OUT}`);

async function upload(n) {
  const front = ['---', `title: ${n.title}`, `tags: [${n.tags}]`, `created: ${created}`, 'source: 手动录入', '---', ''].join('\n');
  const fd = new FormData();
  fd.append('paths', JSON.stringify([`紫微斗数/天纪原话/${n.name}.md`]));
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
