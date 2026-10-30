'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

/**
 * 「我的知识库」页 —— 把本机私人知识库（E:\DeepSeek Harness\知识库，服务在 127.0.0.1:8765）
 * 接进紫微斗数站点：搜索笔记、看全文，命盘页可以带着命宫主星直接跳进来查。
 * 数据经过 /api/kb 同源代理，浏览器不直接跨端口请求，避免 CORS。
 */

type KbItem = {
  id: number;
  title?: string;
  rel?: string;
  tags?: string[];
  kind?: string;
  heading?: string;
  score?: number;
  snippet?: string;
  mtime?: number;
};

type KbDoc = {
  id?: number;
  title?: string;
  rel?: string;
  kind?: string;
  tags?: string[];
  mtime?: number;
  body?: string;
};

type SearchResponse = {
  ok: boolean;
  offline?: boolean;
  base?: string;
  mode?: string;
  error?: string;
  items?: KbItem[];
  doc?: KbDoc;
};

const KIND_LABEL: Record<string, string> = {
  note: '笔记',
  material: '资料',
  music: '音乐',
  video: '视频',
};

function fmtTime(sec?: number) {
  if (!sec) return '';
  const d = new Date(sec * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 代理层已归一化，这里再兜一层：tags 万一是字符串也不会让整页崩掉。 */
function toTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') return value.split(',').map((t) => t.trim()).filter(Boolean);
  return [];
}

/** 列表摘要里去掉 Markdown 标记，免得出现一堆星号和井号。 */
function plainSnippet(text: string): string {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<\/?sub>/g, '')
    .replace(/\*\*|`/g, '')
    .replace(/(^|\s)__([^_]+)__(\s|$)/g, '$1$2$3')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\s*\|\s*/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 行内格式：**粗体**、`代码`、_斜体_、[链接](url)、<sub>小字</sub>。 */
function Inline({ text }: { text: string }) {
  const parts = String(text).split(
    /(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|<sub>[\s\S]*?<\/sub>)/g,
  );
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**') && p.length > 4)
          return (
            <strong key={i} style={{ color: 'var(--tx-1)', fontWeight: 600 }}>
              {p.slice(2, -2)}
            </strong>
          );
        if (p.startsWith('`') && p.endsWith('`') && p.length > 2)
          return (
            <code
              key={i}
              style={{
                background: 'var(--bg-0)', border: '1px solid var(--bdr)', borderRadius: 4,
                padding: '1px 5px', fontSize: '0.92em', color: 'var(--ac)',
              }}
            >
              {p.slice(1, -1)}
            </code>
          );
        if (p.startsWith('_') && p.endsWith('_') && p.length > 2)
          return <em key={i}>{p.slice(1, -1)}</em>;
        const link = p.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
        if (link)
          return (
            <a
              key={i}
              href={link[2]}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--ac)', textDecoration: 'none', borderBottom: '1px dotted var(--ac-bdr)' }}
            >
              {link[1]}
            </a>
          );
        if (p.startsWith('<sub>') && p.endsWith('</sub>'))
          return (
            <span key={i} style={{ fontSize: 11.5, color: 'var(--tx-3)' }}>
              {p.slice(5, -6)}
            </span>
          );
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

/** 极简 Markdown：标题、列表、引用、表格、空行，够读笔记就行，不引额外依赖。 */
function DocBody({ text }: { text: string }) {
  const blocks = useMemo(() => {
    let lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    // 跳过 YAML front matter
    const start = lines.findIndex((l) => l.trim());
    if (start >= 0 && lines[start].trim() === '---') {
      const end = lines.findIndex((l, i) => i > start && l.trim() === '---');
      if (end > start) lines = lines.slice(end + 1);
    }
    // 首行 # 标题和面板标题重复，去掉
    const first = lines.findIndex((l) => l.trim());
    if (first >= 0 && /^#\s+/.test(lines[first].trim())) lines = lines.slice(first + 1);
    type Block =
      | { kind: 'h' | 'li' | 'quote' | 'p'; text: string }
      | { kind: 'table'; head: string[]; rows: string[][] }
      | { kind: 'code'; lang: string; text: string };
    const out: Block[] = [];
    const splitRow = (line: string) =>
      line.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim());
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trimEnd();
      if (!line.trim()) continue;
      const t = line.trim();
      if (/^(```|~~~)/.test(t)) {
        const fence = t.slice(0, 3);
        const lang = t.slice(3).trim();
        const buf: string[] = [];
        let j = i + 1;
        while (j < lines.length && !lines[j].trim().startsWith(fence)) {
          buf.push(lines[j]);
          j++;
        }
        out.push({ kind: 'code', lang, text: buf.join('\n') });
        i = j;
        continue;
      }
      if (t.startsWith('|')) {
        const head = splitRow(t);
        const rows: string[][] = [];
        let j = i + 1;
        // 第二行是 | --- | --- | 分隔行时跳过
        if (j < lines.length && /^\|?[\s:|-]+\|?$/.test(lines[j].trim()) && lines[j].includes('-')) j++;
        while (j < lines.length && lines[j].trim().startsWith('|')) {
          rows.push(splitRow(lines[j].trim()));
          j++;
        }
        out.push({ kind: 'table', head, rows });
        i = j - 1;
        continue;
      }
      if (/^#{1,6}\s+/.test(t)) out.push({ kind: 'h', text: t.replace(/^#{1,6}\s+/, '') });
      else if (/^[-*+]\s+/.test(t)) out.push({ kind: 'li', text: t.replace(/^[-*+]\s+/, '') });
      else if (t.startsWith('>')) out.push({ kind: 'quote', text: t.replace(/^>\s?/, '') });
      else out.push({ kind: 'p', text: t });
    }
    return out;
  }, [text]);

  return (
    <div style={{ lineHeight: 1.85, fontSize: 14, color: 'var(--tx-1)' }}>
      {blocks.map((b, i) => {
        if (b.kind === 'h')
          return (
            <h3 key={i} style={{ fontSize: 16, fontWeight: 600, margin: '22px 0 8px', color: 'var(--ac)' }}>
              <Inline text={b.text} />
            </h3>
          );
        if (b.kind === 'li')
          return (
            <div key={i} style={{ display: 'flex', gap: 8, margin: '4px 0 4px 2px' }}>
              <span style={{ color: 'var(--ac)', flex: '0 0 auto' }}>·</span>
              <span><Inline text={b.text} /></span>
            </div>
          );
        if (b.kind === 'quote')
          return (
            <div
              key={i}
              style={{
                borderLeft: '2px solid var(--ac-bdr)', paddingLeft: 10, color: 'var(--tx-2)',
                margin: '8px 0', fontSize: 13,
              }}
            >
              <Inline text={b.text} />
            </div>
          );
        if (b.kind === 'code')
          return (
            <div key={i} style={{ margin: '10px 0' }}>
              {b.lang ? (
                <div style={{ fontSize: 11, color: 'var(--tx-3)', margin: '0 0 4px 2px' }}>{b.lang}</div>
              ) : null}
              <pre
                style={{
                  margin: 0, padding: '10px 12px', overflowX: 'auto', borderRadius: 6,
                  background: 'rgba(0,0,0,0.35)', border: '1px solid var(--bdr)',
                  fontSize: 12, lineHeight: 1.6, color: 'var(--tx-2)',
                }}
              >
                <code style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', whiteSpace: 'pre' }}>
                  {b.text}
                </code>
              </pre>
            </div>
          );
        if (b.kind === 'table')
          return (
            <div key={i} style={{ overflowX: 'auto', margin: '10px 0' }}>
              <table style={{ borderCollapse: 'collapse', fontSize: 12.5, lineHeight: 1.65, width: '100%' }}>
                <thead>
                  <tr>
                    {b.head.map((h, k) => (
                      <th
                        key={k}
                        style={{
                          textAlign: 'left', padding: '6px 9px', background: 'var(--ac-bg)',
                          color: 'var(--tx-1)', border: '1px solid var(--bdr-med)', whiteSpace: 'nowrap',
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((c, ci) => (
                        <td
                          key={ci}
                          style={{
                            padding: '5px 9px', border: '1px solid var(--bdr)', verticalAlign: 'top',
                            background: ri % 2 ? 'transparent' : 'rgba(255,255,255,0.02)',
                          }}
                        >
                          <Inline text={c} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        return (
          <p key={i} style={{ margin: '8px 0' }}>
            <Inline text={b.text} />
          </p>
        );
      })}
    </div>
  );
}

export default function KnowledgePage() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<KbItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState<string | null>(null);
  const [base, setBase] = useState('http://127.0.0.1:8765');
  const [doc, setDoc] = useState<KbDoc | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runSearch = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/kb?q=${encodeURIComponent(q)}&n=16`, { cache: 'no-store' });
      const data = (await res.json()) as SearchResponse;
      setItems(data.items ?? []);
      setOffline(data.ok ? null : data.error || '知识库没有响应');
      if (data.base) setBase(data.base);
    } catch (err) {
      setItems([]);
      setOffline(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    try {
      const data = (await (await fetch('/api/kb?n=16', { cache: 'no-store' })).json()) as SearchResponse;
      setItems(data.items ?? []);
      setOffline(data.ok ? null : data.error || '知识库没有响应');
      if (data.base) setBase(data.base);
    } catch (err) {
      setOffline(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // 首屏：地址栏带 ?q=… 就直接查，否则列最近更新的文档
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q') || '';
    if (q) {
      setQuery(q);
      void runSearch(q);
      return;
    }
    void loadRecent();
  }, [runSearch, loadRecent]);

  function onQueryChange(value: string) {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (value.trim()) void runSearch(value.trim());
    }, 280);
  }

  async function openDoc(item: KbItem) {
    setActiveId(item.id);
    setDocLoading(true);
    setDoc({ id: item.id, title: item.title, rel: item.rel, tags: toTags(item.tags), kind: item.kind });
    try {
      const res = await fetch(`/api/kb?doc=${item.id}`, { cache: 'no-store' });
      const data = (await res.json()) as SearchResponse;
      const got = data.doc;
      setDoc(
        got
          ? { ...got, tags: toTags(got.tags), body: got.body || '' }
          : { id: item.id, title: item.title, tags: [], body: '（读不到这篇内容）' },
      );
      if (!data.ok) setOffline(data.error || '知识库没有响应');
    } catch (err) {
      setDoc({ id: item.id, title: item.title, body: `读取失败：${err instanceof Error ? err.message : String(err)}` });
    } finally {
      setDocLoading(false);
    }
  }

  const kbWebUrl = query.trim() ? `${base}/?q=${encodeURIComponent(query.trim())}` : `${base}/`;

  const chipStyle: CSSProperties = {
    padding: '4px 12px', fontSize: 12, cursor: 'pointer', borderRadius: 999,
    border: '1px solid var(--bdr-med)', background: 'transparent', color: 'var(--tx-2)',
  };

  return (
    <main style={{ minHeight: '100vh', background: 'var(--bg-0)', color: 'var(--tx-1)' }}>
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '28px 20px 64px' }}>
        {/* 顶栏 */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap', marginBottom: 6 }}>
          <a
            href="/"
            style={{ fontSize: 12, color: 'var(--tx-3)', textDecoration: 'none', borderBottom: '1px solid var(--bdr)' }}
          >
            ← 返回首页
          </a>
          <a
            href="/chart"
            style={{ fontSize: 12, color: 'var(--tx-3)', textDecoration: 'none', borderBottom: '1px solid var(--bdr)' }}
          >
            去排盘
          </a>
        </div>

        <h1 style={{ fontSize: 26, fontWeight: 700, margin: '10px 0 6px', letterSpacing: '0.01em' }}>我的知识库</h1>
        <p style={{ fontSize: 13, color: 'var(--tx-3)', margin: '0 0 20px', lineHeight: 1.7 }}>
          本机私人知识库（Markdown + SQLite，只监听 127.0.0.1）·{' '}
          <a href={kbWebUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--ac)' }}>
            在知识库网页里打开 ↗
          </a>
        </p>

        {offline && (
          <div
            style={{
              border: '1px solid var(--ac-bdr)', background: 'var(--ac-bg)', borderRadius: 10,
              padding: '12px 14px', fontSize: 13, lineHeight: 1.75, marginBottom: 18,
            }}
          >
            <strong style={{ color: 'var(--ac)' }}>知识库服务没响应</strong>（{offline}）
            <div style={{ color: 'var(--tx-2)', marginTop: 4 }}>
              启动方法：双击 <code style={{ fontSize: 12 }}>E:\DeepSeek Harness\知识库\知识库网页.lnk</code>，
              服务起来后这里会自动可用，刷新即可。
            </div>
          </div>
        )}

        {/* 搜索框 */}
        <div style={{ position: 'relative', marginBottom: 18 }}>
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) void runSearch(query.trim());
            }}
            placeholder="搜笔记：紫微、命宫、倪海厦、DSH…（回车搜索）"
            style={{
              width: '100%', padding: '12px 14px', fontSize: 14, borderRadius: 10,
              border: '1px solid var(--bdr-med)', background: 'var(--bg-card)', color: 'var(--tx-1)',
              outline: 'none',
            }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 420px) minmax(0, 1fr)', gap: 22, alignItems: 'start' }}>
          {/* 结果列表 */}
          <section>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span className="label-section" style={{ letterSpacing: '0.12em' }}>
                {query.trim() ? '检索结果' : '最近更新'}
              </span>
              <span style={{ fontSize: 12, color: 'var(--tx-3)' }}>
                {loading ? '查询中…' : `${items.length} 篇`}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {!loading && items.length === 0 && (
                <div style={{ fontSize: 13, color: 'var(--tx-3)', padding: '4px 0', lineHeight: 1.9 }}>
                  <div>{query.trim() ? `没有命中「${query.trim()}」。` : '知识库里还没有可显示的笔记。'}</div>
                  <div style={{ marginTop: 6 }}>
                    知识库是字面检索（多个词是「同时包含」），整句常搜不到；换成 2~3 个核心词试试：
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                    {['紫微斗数', '倪海厦', '天纪', '知识库', 'DSH'].map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => { setQuery(k); void runSearch(k); }}
                        style={chipStyle}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <button type="button" onClick={() => { setQuery(''); void loadRecent(); }} style={chipStyle}>
                      看最近更新 →
                    </button>
                  </div>
                </div>
              )}
              {items.map((it) => {
                const active = it.id === activeId;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => void openDoc(it)}
                    style={{
                      textAlign: 'left', cursor: 'pointer', borderRadius: 10, padding: '11px 12px',
                      border: `1px solid ${active ? 'var(--ac-bdr)' : 'var(--bdr)'}`,
                      background: active ? 'var(--ac-bg)' : 'var(--bg-card)',
                      color: 'var(--tx-1)', font: 'inherit',
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.5, marginBottom: 4 }}>
                      {it.title || it.rel || `文档 ${it.id}`}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--tx-3)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <span>{KIND_LABEL[it.kind || ''] || it.kind || '文档'}</span>
                      {it.heading && <span>· {it.heading}</span>}
                      {fmtTime(it.mtime) && <span>· {fmtTime(it.mtime)}</span>}
                      {typeof it.score === 'number' && <span>· {it.score.toFixed(2)}</span>}
                    </div>
                    {it.snippet && (
                      <div
                        style={{
                          fontSize: 12, color: 'var(--tx-2)', marginTop: 6, lineHeight: 1.65,
                          display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                        }}
                      >
                        {plainSnippet(it.snippet)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 阅读区 */}
          <section
            style={{
              border: '1px solid var(--bdr)', borderRadius: 12, background: 'var(--bg-card)',
              padding: '18px 20px', minHeight: 320,
            }}
          >
            {!doc && (
              <div style={{ fontSize: 13, color: 'var(--tx-3)', lineHeight: 1.9 }}>
                左边点一篇笔记，这里显示全文。
                <br />
                命盘页的「查知识库」会带着命宫主星跳到这里来。
              </div>
            )}
            {doc && (
              <>
                <h2 style={{ fontSize: 18, fontWeight: 600, margin: '0 0 6px', lineHeight: 1.5 }}>
                  {doc.title || `文档 ${doc.id}`}
                </h2>
                <div style={{ fontSize: 11, color: 'var(--tx-3)', marginBottom: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {doc.rel && <span style={{ wordBreak: 'break-all' }}>{doc.rel}</span>}
                  {(doc.tags ?? []).map((t) => (
                    <span
                      key={t}
                      style={{ border: '1px solid var(--bdr-med)', borderRadius: 999, padding: '0 7px', fontSize: 10 }}
                    >
                      {t}
                    </span>
                  ))}
                </div>
                {docLoading ? (
                  <div style={{ fontSize: 13, color: 'var(--tx-3)' }}>读取中…</div>
                ) : (
                  <DocBody text={doc.body || ''} />
                )}
              </>
            )}
          </section>
        </div>

        <p style={{ fontSize: 11, color: 'var(--tx-3)', marginTop: 26, lineHeight: 1.8 }}>
          数据来源：本机知识库服务 <code>{base}</code>；本站只读转发搜索结果，不上传任何内容。
          要改笔记请到知识库网页或直接编辑 Markdown 文件。
        </p>
      </div>
    </main>
  );
}
