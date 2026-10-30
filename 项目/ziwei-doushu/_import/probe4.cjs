const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const ROOT=process.cwd();const o=Module._resolveFilename;
Module._resolveFilename=function(r,p,...a){if(r.startsWith('@/')){const t=path.join(ROOT,r.slice(2));for(const e of ['','.ts','.tsx','/index.ts'])if(fs.existsSync(t+e)&&fs.statSync(t+e).isFile())return o.call(this,t+e,p,...a);}if(r==='server-only')return path.join(ROOT,'_import/server-only-stub.js');return o.call(this,r,p,...a)};
require.extensions['.ts']=function(m,f){m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},fileName:f}).outputText,f)};
const req=r=>require(path.join(ROOT,r));
for (const [rel,k] of [['lib/classics/data/quanshu.ts','ziWeiQuanShu'],['lib/classics/data/quanji.ts','ziWeiQuanJi'],['lib/classics/data/gusuifu.ts','guSuiFu']]) {
  const b=req(rel)[k];
  const chars=b.chapters.reduce((s,c)=>s+c.paragraphs.reduce((a,p)=>a+(p.text||'').length,0),0);
  console.log(`${b.title}: wordCount=${b.wordCount} chapters=${b.chapters.length} chars=${chars} intro=${(b.intro||'').length}`);
  console.log('  ch1:', b.chapters[0].title, 'paras:', b.chapters[0].paragraphs.length);
}
const rj=req('lib/nihai/renji.ts');
console.log('ACU',rj.ACU_EXPERIENCES.length,'TRANS',rj.TRANS_NEEDLING.length,'HANTANG',rj.HANTANG_FORMULAS.length,'CLASSIC',rj.CLASSIC_FORMULAS.length);
console.log('ACU cats:',[...new Set(rj.ACU_EXPERIENCES.map(x=>x.category))].join(' | '));
console.log('HANTANG sample2:',JSON.stringify(rj.HANTANG_FORMULAS[5]));
console.log('CLASSIC sources:',[...new Set(rj.CLASSIC_FORMULAS.map(x=>x.source))].join(' | '));
const c=req('lib/ziwei/constants.ts');
console.log('SI_HUA_TABLE[0]:',JSON.stringify(c.SI_HUA_TABLE[0]),'keys',Object.keys(c.SI_HUA_TABLE).length);
console.log('JU_NAMES',JSON.stringify(c.JU_NAMES),'ELEMENT_TO_JU',JSON.stringify(c.ELEMENT_TO_JU));
console.log('TIANKUI[0]',JSON.stringify(c.TIANKUI_TABLE[0]),'LUCUN[0]',JSON.stringify(c.LUCUN_TABLE[0]),'TIANMA[0]',JSON.stringify(c.TIANMA_TABLE[0]));
const sc=req('lib/ziwei/school-config.ts');
console.log('SCHOOL_LABELS',JSON.stringify(sc.SCHOOL_LABELS).slice(0,600));
