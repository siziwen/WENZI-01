// 用仓库里的古籍数据文件，直接把 `知识库\资料\紫微斗数\古籍\*.md` 重建为「只留原文」：
//   front matter（沿用现有文件的）+ 每章 ## 标题 + 段落原文；不加引言、收录范围、编号、免责。
// 用法：node _import\rebuild_classics_clean.cjs   （在 ziwei-doushu 仓库根目录跑更稳，路径已写死）
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

const REPO = 'E:\\DeepSeek Harness\\工作站\\repos\\ziwei-doushu';
const KB = 'E:\\DeepSeek Harness\\知识库\\资料\\紫微斗数\\古籍';

// --- 让 node 直接 require 仓库里的 .ts 数据模块 ---
require.extensions['.ts'] = function (mod, filename) {
  const src = fs.readFileSync(filename, 'utf8');
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: filename,
  }).outputText;
  mod._compile(out, filename);
};
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === 'server-only') return path.join(REPO, '_import', 'server-only-stub.js');
  if (request.startsWith('@/')) return origResolve.call(this, path.join(REPO, request.slice(2)), ...rest);
  return origResolve.call(this, request, ...rest);
};

const books = {
  quanshu: require(path.join(REPO, 'lib/classics/data/quanshu.ts')).ziWeiQuanShu,
  quanji: require(path.join(REPO, 'lib/classics/data/quanji.ts')).ziWeiQuanJi,
  gusuifu: require(path.join(REPO, 'lib/classics/data/gusuifu.ts')).guSuiFu,
};

const FILES = { quanshu: '紫微斗数全书.md', quanji: '紫微斗数全集.md', gusuifu: '骨髓赋.md' };

function frontMatterOf(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  if (lines[0].trim() !== '---') throw new Error('no front matter: ' + file);
  for (let i = 1; i < lines.length; i++) if (lines[i].trim() === '---') return lines.slice(0, i + 1);
  throw new Error('unterminated front matter: ' + file);
}

for (const [slug, book] of Object.entries(books)) {
  const file = path.join(KB, FILES[slug]);
  const fm = frontMatterOf(file);
  const parts = [...fm, ''];
  let chapters = 0, paras = 0;
  for (const ch of book.chapters) {
    chapters++;
    parts.push('## ' + ch.title, '');
    for (const p of ch.paragraphs) {
      paras++;
      parts.push(p.text.trim(), '');
    }
  }
  fs.writeFileSync(file, parts.join('\r\n').replace(/(\r\n)+$/, '') + '\r\n', 'utf8');
  console.log(`${FILES[slug]}: ${book.title} · ${book.dynasty} · ${book.author} → ${chapters} 章 / ${paras} 段`);
}
