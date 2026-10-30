const KB='http://127.0.0.1:8765';
(async()=>{
 for(const q of ['HEXAGRAMS','TIANJI_QUOTES','SI_HUA_TABLE','ACU_EXPERIENCES','GUSUIFU' ]){
  const r=await fetch(`${KB}/api/search?q=${encodeURIComponent(q)}&n=4`).then(x=>x.json());
  console.log(`[${q}] ${(r.items||[]).length}: ${(r.items||[]).map(i=>i.rel).join(' | ')}`);
 }
})();
