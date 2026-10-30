// 把 nihai-tianji-corpus 的 data/entries.jsonl（4886 条判语）整理成「只留原文」的知识库笔记：
//   每册一篇 → 资料/天纪全量/<NN-册名>.md
//   每条 = 时间戳（B 站回放链接）+ 「倪师原话」 + <sub>大类 › 子类</sub>
//   不写总结、不写导语、不写 note 里的「已按裁决改正：…」考据痕迹。
// 用法：node import_tianji_full.cjs [--post]
const fs = require('fs');
const path = require('path');

const CORPUS = 'E:\\DeepSeek Harness\\工作站\\repos\\nihai-tianji-corpus';
const KB = 'http://127.0.0.1:8765';
const POST = process.argv.includes('--post');

const BOOKS = {
  '01-stars': '十四主星',
  '02-palaces': '十二宫',
  '03-patterns': '格局',
  '04-sihua': '四化',
  '05-illness': '疾厄',
  '07-methodology': '方法论',
  '08-yili': '易理总纲',
  '09-hexagrams': '六十四卦',
  '10-divination': '占断',
  '11-fengshui': '堪舆',
  '12-tieban': '铁板神数',
};

function secs(t) {
  const [h, m, s] = t.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

function build() {
  const lines = fs.readFileSync(path.join(CORPUS, 'data', 'entries.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean);
  const byBook = new Map();
  for (const line of lines) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (!e.quote || !e.bvid) continue;
    if (!byBook.has(e.book)) byBook.set(e.book, []);
    byBook.get(e.book).push(e);
  }
  const files = [];
  const MAX_BYTES = 150 * 1024;   // 单篇上限，超过就在大类边界处切下一卷（阅读面板单篇更易读）
  for (const [book, entries] of [...byBook.entries()].sort()) {
    const name = BOOKS[book];
    if (!name) continue;
    const nn = book.slice(0, 2);
    // entries.jsonl 本身就是按「册 → 大类 → 子类」的阅读顺序写的（每个 h2 连续成段），
    // 保持原顺序即可；不要按 p 号重排，否则会把同一卦/同一星拆散。
    const blocks = [];
    let cur = null;
    for (const e of entries) {
      const key = e.h2 || '';
      if (!cur || cur.h2 !== key) { cur = { h2: key, lines: [] }; blocks.push(cur); }
      if (e.h3 && e.h3 !== cur.lastH3) { cur.lines.push('', '### ' + e.h3); cur.lastH3 = e.h3; }
      const url = `https://www.bilibili.com/video/${e.bvid}?p=${e.part}&t=${secs(e.t_hms)}`;
      cur.lines.push(`- [${e.t_hms}](${url}) 「${e.quote.trim()}」` + (key ? `　<sub>${key}</sub>` : ''));
    }

    // 装箱
    const vols = [];
    let vol = [], volBytes = 0;
    for (const b of blocks) {
      const bBytes = Buffer.byteLength(('## ' + b.h2 + '\n\n' + b.lines.join('\n') + '\n'), 'utf8');
      if (vol.length && volBytes + bBytes > MAX_BYTES) { vols.push(vol); vol = []; volBytes = 0; }
      vol.push(b); volBytes += bBytes;
    }
    if (vol.length) vols.push(vol);
    // 收尾：最后一卷太瘦（<30KB）就并进前一卷，避免出现「只有 1 条」的残卷
    if (vols.length > 1) {
      const lastBytes = vols[vols.length - 1].reduce(
        (s, b) => s + Buffer.byteLength(('## ' + b.h2 + '\n\n' + b.lines.join('\n') + '\n'), 'utf8'), 0);
      if (lastBytes < 30 * 1024) {
        const last = vols.pop();
        vols[vols.length - 1].push(...last);
      }
    }

    vols.forEach((vb, i) => {
      const n = vb.reduce((s, b) => s + b.lines.filter(l => l.startsWith('- ')).length, 0);
      const suffix = vols.length > 1 ? `-${i + 1}` : '';
      const out = [];
      for (const b of vb) out.push('', '## ' + b.h2, ...b.lines);
      const title = `倪海厦·天纪 · ${name}${vols.length > 1 ? `（${i + 1}/${vols.length}）` : ''}（原话 ${n} 条）`;
      const body = [
        '---',
        `title: ${title}`,
        `tags: [倪海厦,天纪,原话,${name},天纪全量]`,
        `created: 2026-10-30 13:20`,
        'source: 手动录入',
        '---',
        '',
        out.join('\n').replace(/^\n+/, ''),
        '',
      ].join('\r\n');
      files.push({ rel: `天纪全量/${nn}-${name}${suffix}.md`, body, count: n });
    });
  }
  return files;
}

async function main() {
  const files = build();
  let total = 0;
  for (const f of files) {
    total += f.count;
    console.log(`${f.rel}  ${f.count} 条  ${(Buffer.byteLength(f.body, 'utf8') / 1024).toFixed(1)} KB`);
  }
  console.log(`合计 ${files.length} 篇 / ${total} 条`);
  if (!POST) { console.log('（dry run，加 --post 才上传）'); return; }

  const fd = new FormData();
  fd.append('paths', JSON.stringify(files.map(f => f.rel)));
  for (const f of files) fd.append('files', new Blob([f.body], { type: 'text/markdown' }), path.basename(f.rel));
  const res = await fetch(`${KB}/api/upload?dir=${encodeURIComponent('资料')}`, { method: 'POST', body: fd });
  console.log('upload:', res.status, (await res.text()).slice(0, 400));
  const ri = await fetch(`${KB}/api/reindex`, { method: 'POST' });
  console.log('reindex:', await ri.text());
}

main().catch(e => { console.error(e); process.exit(1); });
