# Git 仓库

本目录是 DSH 使用的独立 Git 仓库根（创建于 2026-10-30）。

## 用法

- 在 DSH 里把会话工作目录选到本目录（新建会话时选择，或切换工作目录），右侧 better-sidebar 的「Git」页签即可识别本仓库。
- 提交身份已在本仓库**本地**配置好（`PC-ZIWEN <pc-ziwen@users.noreply.github.com>`，仅对本仓库生效）；换机器时按需另配：

```sh
git config user.name "你的名字"
git config user.email "you@example.com"
```

## 内容

- `项目\`：从 GitHub 下载的 4 个项目快照（daozang、nihai-tianji-corpus、ziwei-doushu、digital-life-core），清单见 `项目\README.md`。
- 首次提交：2026-10-30，2438 个文件，工作区约 165.7 MB（已去掉各项目的 .git、node_modules、.next 等依赖与缓存）。

## 推送到 GitHub

已推送到 GitHub：`git@github.com:siziwen/WENZI-01.git`（分支 `main`，2026-10-30，提交 `adc2b50`）。日常更新直接 `git push`；换新机器或重建 remote 时：

```sh
git remote add origin <你的仓库地址>
git push -u origin main
```

- HTTPS 地址需要 Personal Access Token（`repo` 权限即可）；
- SSH 地址需要先把 `%USERPROFILE%\.ssh\id_ed25519_github.pub` 加到这个 GitHub 账号（本机已加，SSH 走 `ssh.github.com:443`）。

位于 E:\DeepSeek Harness 数据区，备份/迁移只需带走本目录。

