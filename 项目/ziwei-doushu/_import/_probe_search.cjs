const KB='http://127.0.0.1:8765';
const qs=['以果决行','斗君','红鸾天喜','血府逐瘀','格局 破格','天纪原话','源码原件'];
(async()=>{
 for(const q of qs){
  const r=await fetch(`${KB}/api/search?q=${encodeURIComponent(q)}&n=6`).then(x=>x.json());
  console.log(`\n[${q}] ${r.items?.length||0} 条`);
  for(const it of (r.items||[]).slice(0,6)) console.log(` - ${it.kind} | ${it.rel}`);
 }
 const s=await fetch(`${KB}/api/stats`).then(x=>x.json());
 console.log('\nstats', JSON.stringify({docs:s.docs,chunks:s.chunks}));
})();
