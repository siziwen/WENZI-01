# 从 GitHub 下载的项目（本地归档）

收录日期：2026-10-30。每个目录都是从本机已有的 GitHub 克隆**原样快照**（含本地改动的工作区文件），
去掉 `.git`、`node_modules`、`.next`、`.organs-build`、缓存与日志；上游历史可用下面的提交号还原。

| 目录 | 上游仓库 | 收录提交 | 分支 | 文件数 | 大小 | 许可 |
| --- | --- | --- | --- | --- | --- | --- |
| `daozang/` | <https://github.com/yeyangchen2009/daozang> | `eccf6d3` | main | 1851 | 138.9 MB | 仓库未附许可文件 |
| `nihai-tianji-corpus/` | <https://github.com/Renhuai123/nihai-tianji-corpus> | `462faa4` | main | 282 | 17.7 MB | LICENSE.md |
| `ziwei-doushu/` | <https://github.com/mikamikasuki/ziwei-doushu> | `e478393` | main | 211 | 4.9 MB | LICENSE |
| `digital-life-core/` | <https://github.com/mashangshui/digital-life-core> | `02fdd93` | main | 134 | 4.2 MB | 仓库未附许可文件 |

## 各自是什么

- **daozang**：《道藏》经文库（docsify 静态站 + 全部 Markdown 原文）
- **nihai-tianji-corpus**：倪海厦《天纪》全量语料（44 讲、检索站与结构化数据）
- **ziwei-doushu**：紫微斗数排盘站（Next.js；本机加了 /kb 知识库面板与 _import 导入脚本）
- **digital-life-core**：数字生命核心（cordis 插件 + web-ui 器官宿主）

## 本地改动（收录时未提交的部分）

- **daozang**：无，与上游提交一致。
- **nihai-tianji-corpus**：无，与上游提交一致。
- **ziwei-doushu**：
  - ` M app/chart/page.tsx`
  - ` M app/page.tsx`
  - ` M next-env.d.ts`
  - ` M next.config.js`
  - ` M tsconfig.json`
  - `?? .server.log`（运行日志，未收录进快照）
  - `?? _import/`
  - `?? _serve.cmd`
  - `?? app/api/`
  - `?? app/kb/`
- **digital-life-core**：
  - ` M package-lock.json`
  - ` M web-ui/package-lock.json`
  - ` M web-ui/package.json`
  - `?? web-ui/_probe_dist/`（构建探针产物，已一并收录）

## 怎么还原成带历史的仓库

```sh
git clone <上游仓库地址> 目标目录
git -C 目标目录 checkout <收录提交>
```

本地改动部分没有对应的上游提交，只存在于本仓库的快照里；需要保留时以本目录为准。
日志（`*.log`）、`node_modules`、`.next`、`.organs-build`、`_probe_dist` 之外的构建缓存均未收录。

## 未收录的 GitHub 相关目录

- `工作站/repos/dsh-pet-data`、`pet-brain-overlay`、`dsh-pet-standalone-webm-chat`：桌宠程序的安装/运行目录（二进制与配置，不是源码仓库）；
- `plugins/`、`答疑区/dsh-shenhai`、`skill/`：本机自建插件与技能，不是 GitHub 下载的项目；
- 需要时再单独归档。

