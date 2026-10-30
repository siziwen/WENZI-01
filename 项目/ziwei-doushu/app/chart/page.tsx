'use client';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import BirthForm from '@/components/BirthForm';
import ChartBoard from '@/components/ChartBoard';
import InsightPanel from '@/components/InsightPanel';
import TimeNav, { type TimeView } from '@/components/TimeNav';
import { generateChart } from '@/lib/ziwei/algorithm';
import type { BirthInfo, ZiweiChart, Palace } from '@/lib/ziwei/types';

/**
 * 命盘页 —— 开源版「排盘引擎 Demo」
 *
 * 这是一个最小可运行示例：用本仓库的排盘引擎 generateChart() 配合基础 UI
 * 组件，渲染一张完整紫微命盘 + 基础解读，并支持本命 / 大限 / 流年切换。
 *
 * 说明：线上商业版的完整交互界面（重设计的新 UI、AI 流式解读、合盘、分享
 * 卡片等）不在开源范围内；但排盘内核——安星算法、四化、格局识别、古籍库——
 * 完全开放（见 lib/ziwei/*），可自由二次开发出你自己的界面。
 */
export default function ChartPage() {
  const [chart, setChart] = useState<ZiweiChart | null>(null);
  const [selectedPalace, setSelectedPalace] = useState<Palace | null>(null);
  const [view, setView] = useState<TimeView>('mingpan');
  const [liunianYear, setLiunianYear] = useState(() => new Date().getFullYear());

  const linkStyle: CSSProperties = {
    padding: '6px 14px', cursor: 'pointer', border: '1px solid var(--bdr-med, #ccc)',
    borderRadius: 8, background: 'transparent', color: 'inherit', textDecoration: 'none',
    fontSize: 13, lineHeight: '1.6', display: 'inline-block',
  };

  // ── 未起盘：展示出生信息表单 ──
  if (!chart) {
    return (
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '48px 20px' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
          <a href="/" style={linkStyle}>
            ← 首页
          </a>
          <a href="/kb" style={linkStyle}>
            📚 我的知识库
          </a>
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>紫微斗数排盘</h1>
        <p style={{ color: '#888', marginBottom: 32, fontSize: 14, lineHeight: 1.7 }}>
          输入出生年月日时，开源排盘引擎即时生成命盘。
          <br />
          （本页为引擎 Demo，完整商业版界面不在开源范围；排盘内核完全开放。）
        </p>
        <BirthForm onSubmit={(info: BirthInfo) => setChart(generateChart(info))} />
      </main>
    );
  }

  // ── 已起盘：命盘 + 解读 ──
  // 带着「命宫主星」跳去私人知识库检索（空宫则借对宫主星），命中率比整句高
  const mingGong = chart.palaces.find((p) => p.isMingGong);
  const mingStars = (mingGong?.stars ?? []).filter((s) => s.type === 'major').map((s) => s.name);
  const kbKeys = (mingStars.length ? mingStars : mingGong?.borrowedStars ?? []).slice(0, 2);
  const kbHref = `/kb?q=${encodeURIComponent(`${kbKeys.join(' ')} 命宫`.trim())}`;

  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
        <button
          type="button"
          onClick={() => { setChart(null); setSelectedPalace(null); }}
          style={{ ...linkStyle, border: '1px solid #ccc' }}
        >
          ← 重新起盘
        </button>
        <a href="/kb" style={linkStyle}>
          📚 我的知识库
        </a>
        <a href={kbHref} style={linkStyle} title="到私人知识库里检索本命宫主星">
          🔎 查「{kbKeys.join(' ') || '命宫'}」的知识
        </a>
      </div>

      <TimeNav
        chart={chart}
        view={view}
        liunianYear={liunianYear}
        onViewChange={setView}
        onYearChange={setLiunianYear}
      />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 380px)',
          gap: 20, marginTop: 16, alignItems: 'start',
        }}
      >
        <ChartBoard chart={chart} onPalaceSelect={setSelectedPalace} />
        <InsightPanel chart={chart} selectedPalace={selectedPalace} />
      </div>
    </main>
  );
}
