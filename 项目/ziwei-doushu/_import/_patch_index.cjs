const KB = 'http://127.0.0.1:8765';
const rel = '资料/紫微斗数/00-总览与索引.md';
(async () => {
  const d = await fetch(`${KB}/api/doc?id=${encodeURIComponent(rel)}`).then(r => r.json());
  let body = d.body || '';
  const marker = '## 原文件层';
  if (!body.includes(marker)) {
    body += `\n${marker}（2026-10-30 追加）\n\n除了上面 21 篇整理稿，库里现在还有两层「原文件」，都在 \`资料/紫微斗数/\` 下：\n\n- **\`天纪原话/\`**（17 篇）：倪海厦《天纪》紫微斗数部分的原话短引文 1848 条，逐字来自仓库 \`docs/tianji-ziwei/\`，每条带 B 站时间戳可跳回核对。想看「倪师到底怎么说的」搜这一层，例如「以果决行」「斗君」「红鸾天喜」。\n- **\`源码原件/\`**（17 篇）：21 篇整理稿背后的数据模块（\`nihai/tianji.ts\`、\`ziwei/patterns.ts\`、\`classics/data/*.ts\` …）逐字贴入，用于核对条目、看原始结构。\n\n整理稿 ↔ 源文件的对应表在 \`源码原件/00-原件清单\`。\n`;
  }
  const fd = new FormData();
  fd.append('paths', JSON.stringify(['紫微斗数/00-总览与索引.md']));
  fd.append('files', new Blob([body], { type: 'text/markdown' }), '00-总览与索引.md');
  const res = await fetch(`${KB}/api/upload?dir=${encodeURIComponent('资料')}`, { method: 'POST', body: fd });
  console.log('upload', res.status, JSON.stringify(await res.json()).slice(0, 300));
  const re = await fetch(`${KB}/api/reindex`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => r.json());
  console.log('reindex', JSON.stringify(re));
})();
