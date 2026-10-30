const KB = 'http://127.0.0.1:8765';
(async () => {
  const dup = '资料/紫微斗数/00-总览与索引 (2).md';
  const orig = '资料/紫微斗数/00-总览与索引.md';
  const d = await fetch(`${KB}/api/doc?id=${encodeURIComponent(dup)}`).then(r => r.json());
  const body = d.body;
  if (!body || body.length < 1000) throw new Error('body missing');
  for (const rel of [dup, orig]) {
    const r = await fetch(`${KB}/api/delete`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rel }) }).then(x => x.json());
    console.log('delete', rel, '->', JSON.stringify(r).slice(0, 200));
  }
  const fd = new FormData();
  fd.append('paths', JSON.stringify(['紫微斗数/00-总览与索引.md']));
  fd.append('files', new Blob([body], { type: 'text/markdown' }), '00-总览与索引.md');
  const res = await fetch(`${KB}/api/upload?dir=${encodeURIComponent('资料')}`, { method: 'POST', body: fd });
  console.log('upload', res.status, JSON.stringify(await res.json()).slice(0, 300));
  const re = await fetch(`${KB}/api/reindex`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => r.json());
  console.log('reindex', JSON.stringify(re));
})();
