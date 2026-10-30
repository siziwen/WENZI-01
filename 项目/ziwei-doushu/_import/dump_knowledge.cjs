// Dump structured knowledge from ziwei-doushu TS data modules to JSON.
// Run: node dump_knowledge.mjs   (writes _import/dump.json)
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = process.cwd();
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith('@/')) {
    const target = path.join(ROOT, request.slice(2));
    for (const ext of ['', '.ts', '.tsx', '/index.ts']) {
      if (fs.existsSync(target + ext) && fs.statSync(target + ext).isFile()) {
        return origResolve.call(this, target + ext, parent, ...rest);
      }
    }
    return origResolve.call(this, target, parent, ...rest);
  }
  if (request === 'server-only') return path.join(ROOT, '_import/server-only-stub.js');
  return origResolve.call(this, request, parent, ...rest);
};

require.extensions['.ts'] = function (mod, filename) {
  const src = fs.readFileSync(filename, 'utf8');
  const out = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  mod._compile(out, filename);
};

const want = {
  nihai: ['TIANJI_MODULES', 'RENJI_MODULES', 'DIJI_MODULES'],
};

const out = {};
function load(rel, names) {
  try {
    const mod = require(path.join(ROOT, rel));
    const got = {};
    for (const n of names) if (mod[n] !== undefined) got[n] = mod[n];
    if (!names.length) {
      for (const k of Object.keys(mod)) got[k] = mod[k];
    }
    out[rel] = got;
    console.error(`ok  ${rel}  ${JSON.stringify(names)}  ->  ${Object.keys(got).join(',')}  ${(JSON.stringify(got).length / 1024).toFixed(0)}KB`);
  } catch (e) {
    out[rel] = { __error: String(e && e.message || e) };
    console.error(`ERR ${rel}: ${e && e.message}`);
  }
}

load('lib/nihai/tianji.ts', ['TIANJI_MODULES']);
load('lib/nihai/renji.ts', ['RENJI_MODULES']);
load('lib/nihai/diji.ts', ['DIJI_MODULES']);
load('lib/classics/data/quanshu.ts', ['ziWeiQuanShu']);
load('lib/classics/data/quanji.ts', ['ziWeiQuanJi']);
load('lib/classics/data/gusuifu.ts', ['guSuiFu']);
load('lib/ziwei/heming-knowledge.ts', []);
load('lib/ziwei/patterns.ts', []);
load('lib/ziwei/school-data.ts', []);
load('lib/ziwei/sihua.ts', []);
load('lib/ziwei/shier-shen.ts', []);
load('lib/ziwei/famous.ts', []);
load('lib/ziwei/db-analysis.ts', []);
load('lib/seo/knowledge.ts', []);
load('lib/nihai/types.ts', []);

fs.mkdirSync(path.join(ROOT, '_import'), { recursive: true });
const text = JSON.stringify(out, null, 1);
fs.writeFileSync(path.join(ROOT, '_import/dump.json'), text);
console.error(`wrote _import/dump.json  ${(text.length / 1024).toFixed(0)} KB`);
