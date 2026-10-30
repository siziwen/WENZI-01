const KB='http://127.0.0.1:8765';
(async()=>{
 const r=await fetch(`${KB}/api/search?q=HEXAGRAMS&n=3`).then(x=>x.json());
 for(const it of r.items) console.log(`- ${it.rel}\n  heading=${it.heading}\n  snippet=${JSON.stringify(it.snippet).slice(0,220)}`);
})();
