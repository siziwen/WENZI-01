import { NextResponse } from 'next/server';

/**
 * 本机私人知识库（E:\DeepSeek Harness\知识库）的只读代理。
 *
 * 知识库自带一个本地 HTTP 服务（127.0.0.1:8765），浏览器直接跨端口请求会被
 * CORS 拦掉，所以这里由 Next 的 Node 侧转发一次：
 *
 *   /api/kb?q=紫微&n=12     → GET {KB}/api/search?q=…&n=…   （不给 q 时读 /api/list 最近文档）
 *   /api/kb?doc=62093       → GET {KB}/api/doc?id=…         （读单篇全文，超长截断）
 *
 * 地址可用环境变量 KB_BASE_URL 覆盖；服务没起来时返回 { ok:false, offline:true }，
 * 前端据此显示「去启动知识库」的提示，而不是报错。
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KB_BASE = (process.env.KB_BASE_URL || 'http://127.0.0.1:8765').replace(/\/+$/, '');
// 单篇正文上限：天纪全量按 150KB 切卷，留足余量让整篇都能读，而不是读到一半被截断
const DOC_BODY_LIMIT = 220000;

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
  chunks?: number;
};

/**
 * 知识库各接口的 tags 形状不一致：/api/search、/api/doc 返回数组，
 * /api/list 返回的是库里存的逗号字符串（"DSH,操作记录"）。
 * 前端只按数组处理，这里统一归一化，免得列表点开就崩。
 */
function normTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((t) => String(t)).filter((t) => t.trim().length > 0);
  if (typeof value === 'string') return value.split(',').map((t) => t.trim()).filter(Boolean);
  return [];
}

function normItem(item: KbItem): KbItem {
  return { ...item, tags: normTags(item.tags) };
}

async function kbJson<T>(path: string, timeoutMs = 9000): Promise<T> {
  const res = await fetch(`${KB_BASE}${path}`, {
    cache: 'no-store',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`知识库返回 HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get('doc');
  const q = (url.searchParams.get('q') || '').trim();
  const nRaw = Number(url.searchParams.get('n') || 12);
  const n = Number.isFinite(nRaw) ? Math.min(30, Math.max(1, Math.trunc(nRaw))) : 12;

  try {
    if (id) {
      const doc = await kbJson<{ id?: number; title?: string; rel?: string; kind?: string; tags?: string[]; mtime?: number; body?: string }>(
        `/api/doc?id=${encodeURIComponent(id)}`,
      );
      const body = String(doc?.body ?? '');
      return NextResponse.json({
        ok: true,
        base: KB_BASE,
        mode: 'doc',
        doc: {
          ...doc,
          tags: normTags(doc?.tags),
          body: body.length > DOC_BODY_LIMIT ? `${body.slice(0, DOC_BODY_LIMIT)}\n\n…（内容过长，已截断）` : body,
        },
      });
    }

    if (q) {
      const data = await kbJson<{ items?: KbItem[] }>(`/api/search?q=${encodeURIComponent(q)}&n=${n}`);
      return NextResponse.json({ ok: true, base: KB_BASE, mode: 'search', query: q, items: (data?.items ?? []).map(normItem) });
    }

    const data = await kbJson<{ items?: KbItem[] }>(`/api/list?n=${n}`);
    return NextResponse.json({ ok: true, base: KB_BASE, mode: 'recent', items: (data?.items ?? []).map(normItem) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { ok: false, offline: true, base: KB_BASE, error: message, items: [] },
      { status: 200 },
    );
  }
}
