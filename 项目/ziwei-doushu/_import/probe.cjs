const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const ROOT=process.cwd();
const o=Module._resolveFilename;
Module._resolveFilename=function(r,p,...a){if(r.startsWith('@/')){const t=path.join(ROOT,r.slice(2));for(const e of ['','.ts','.tsx','/index.ts'])if(fs.existsSync(t+e)&&fs.statSync(t+e).isFile())return o.call(this,t+e,p,...a);}if(r==='server-only')return path.join(ROOT,'_import/server-only-stub.js');return o.call(this,r,p,...a)};
require.extensions['.ts']=function(m,f){m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},fileName:f}).outputText,f)};
const req=r=>require(path.join(ROOT,r));
const brief=(v,d=0)=>{if(Array.isArray(v))return `[${v.length}] ${v.length&&d<1?JSON.stringify(v[0]).slice(0,160):''}`;if(v&&typeof v==='object')return `{${Object.keys(v).join(',')}}`;return JSON.stringify(v).slice(0,80)};
for(const [rel,names] of [
 ['lib/nihai/tianji.ts',null],['lib/classics/data/quanshu.ts',null],['lib/ziwei/constants.ts',null],
 ['lib/ziwei/sihua.ts',null],['lib/ziwei/school-data.ts',null],['lib/ziwei/school-config.ts',null],
 ['lib/ziwei/yunxian-context.ts',null],['lib/ziwei/famous.ts',null],['lib/seo/knowledge.ts',null],
 ['lib/ziwei/heming-knowledge.ts',null],
]){
  try{const m=req(rel);console.log('\n=== '+rel+' ===');
    for(const k of Object.keys(m)) console.log('  '+k+' : '+brief(m[k]));
  }catch(e){console.log('ERR '+rel+' '+e.message)}
}
