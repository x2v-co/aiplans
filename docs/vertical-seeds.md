# Vertical 目录 seed（models / pricing references）

`seed:vertical-models` 和 `seed:vertical-pricing` 默认 **dry-run**，只有显式 `--apply` 才写库。

- `--slug a,b`（或多次 `--slug x`）：只处理指定目录条目；未知 slug 直接报错退出。
- dry-run 逐字段输出 `字段: 旧值 → 新值`；没变的行显示 `unchanged`，`--apply` 时不写。
- 同一次 `seed-catalog.sh` 里，models dry-run 还没写库时，pricing dry-run 仍预览这个模型将插入的 plan / usage（日志里 `⏳` + `➕`），干净预览退出码 0。`--apply` 时模型行必须已经存在，否则跳过并退出 1。
- 同一模型、同一供应商、同一 `price_kind` + `unit` 的重复 `usage_prices` 全部更新，dry-run 逐条打出 id。不删除、不改 `plan_id`（plan-less 的那条保持不挂套餐）。选择更新全部而不是只改 `maybeSingle()` 碰到的第一条，避免孪生行的 `last_verified` 停在旧日期，也避免两行同挂官方套餐时 PGRST116 中断。
- `last_verified` 只往前走：库里日期更新就保留。
- `is_available`：只在新建行时写入；已有行要双向同步需显式加 `--sync-availability`（#221：seed 不改已有记录的可用状态）。例外只朝停用方向：目录状态为 `discontinued` 或 `retired`，或模型 `shutdown_date`（UTC，当天起）已到时，已有用量行可以把 `is_available` 写成 `false`，不会改回 `true`；`audit:verticals:db` 按同一规则判定。手动写入默认不带 `--sync-availability`。
- 应用发布（`deploy/production/rollout.sh` 和 Deploy Planprice Production）**不跑**这些 seed。写入走下面的手动流程。
- 关停日扫尾 `seed:shutdown-availability`（默认 dry-run，`--apply` 写，`--check` 只读审计）：已到 `shutdown_date`（UTC，当天起）的模型，其 `api_channel_prices` / `api_channel_price_variants` 只从可用改为 `is_available=false`，并置 `availability_locked=true`。只停不开。它跑在两处：每天的 `planprice-scraper`（`run-scrapers.sh`，抓价之后）和手动 `seed-catalog.sh`（dry-run 进 diff，apply 在审计前，之后跑 `audit:shutdown-availability`）。应用发布不跑。
- `availability_locked=true` 且 `is_available=false`：人工/seed 下架（discontinued、retired、过关停日）。抓价 upsert 仍可刷新价格，但不会把它改回可用；要恢复需显式 SQL 清掉锁。

## 生产手动执行（SRE）

脚本：`deploy/production/seed-catalog.sh`。也可以在 GitHub Actions 手动跑 **Seed catalog data**（`workflow_dispatch`，默认不写库）。

环境文件路径是 `deploy/production/.env.production`（不是仓库根目录的 `.env.production`）。脚本只存在于含这次拆分的发布同步到 `/opt/x2v/planprice` 之后。

```bash
cd /opt/x2v/planprice
# 1) dry-run。diff 在 snapshots/seed-catalog/<时间>/diff.txt
sudo -n env DOCKER_CMD=/usr/bin/docker LOCK_PATH=/opt/x2v/planprice \
  deploy/production/seed-catalog.sh --slug omnihuman-2-0
# 2) 老板批准 diff 后再写。脚本会先 pg_dump，再 --apply
sudo -n env DOCKER_CMD=/usr/bin/docker LOCK_PATH=/opt/x2v/planprice \
  deploy/production/seed-catalog.sh --apply
```

`--slug` 只缩小 models 和 pricing。logo、已核实创作套餐、benchmark 不能按 slug 缩小，带 `--slug` 时会跳过。全目录写入不要加 `--slug`。

每次 `--apply` 的记录目录：

| 文件 | 内容 |
|---|---|
| `diff.txt` | 写入前的 dry-run |
| `backup.dump` | 写入前 10 张目录相关表的 `pg_dump` custom 数据快照，文件头 `PGDMP` |
| `backup.sha256` | 上述文件的校验 |
| `apply.txt` | 实际写入和 `audit:verticals:db` 输出 |
| `meta.txt` / `exit_code.txt` | 模式、slug、git sha、退出码 |

上线后按 [launch-sample-checklist.md](./launch-sample-checklist.md) 抽样。页面与库不一致就停，不要在同一轮里再写一次。

## 2026-12-14 Qwen-Audio-3.1-Understanding

新增既有语音目录路由 `/zh|en/voice-models/qwen-audio-3.1-understanding`，模型页复用同一 slug。国际站 https://www.alibabacloud.com/help/en/model-studio/model-pricing ：Singapore USD 0.9/0.41（100 万免费 tokens），Beijing USD 0.848/0.382；国内站 https://help.aliyun.com/zh/model-studio/model-pricing ：北京 CNY 6/2.7（100 万免费 tokens），均为每百万输入/输出 tokens。免费额度有效期为开通/发布/申请通过较晚日期起 90 天。核对 2026-12-14。

`npm run seed:catalog-2026-12-14-qwen-audio` 默认离线、只读内存 fixture；`-- --db` 显式 DATABASE_URL 回滚演练。另行批准后 `-- --apply`，不接入部署或全目录 seed。分三份官方 reference plan，六项 usage rates 保留原币种及区域，不转换为新加坡人民币刊例。本次未 apply。

## 2026-12-14 Nano Banana 3（独立手动 seed）

`npm run seed:catalog-2026-12-14-nano-banana-3` 默认只在内存 fixture 预览；`-- --db` 才连接显式 DATABASE_URL 并回滚演练。另行批准后 `-- --apply` 才写库，不接入部署或全目录 seed。复用 `gemini-nano-banana-3` 模型 ID，修正图像类别/描述，补官方 USD token 刊例和 1K/2K/4K/8K 参考价。

官方核对日期：2026-12-14；来源：https://ai.google.dev/gemini-api/docs/pricing#gemini-nano-banana-3 。Batch 半价，无免费档；文本输出含 thinking。

## 2026-12-14 Muse Ember 1.1 官方刊例与限免

`npm run seed:catalog-2026-12-14-muse-ember` 默认离线 fixture 预览；`-- --db` 显式 DATABASE_URL 回滚演练；`-- --apply` 另行批准后写入。只复用 `meta-muse-ember-1-1-free` 模型，补 Meta 官方 channel，保留 OpenRouter 价格及 URL。没有注册到部署或全目录 seed。

2026-12-14 核对 https://dev.meta.ai/docs/pricing-rate-limits 及官方 Markdown https://dev.meta.ai/docs/pricing-rate-limits.md ：Standard USD/百万 tokens 缓存输入 $0.002、输入 $0.07、输出 $0.35。限免 12-08 至 2026-12-15 23:59 Pacific（北京 12-16 15:59），150 RPM / 3M TPM。`promo_ends_at` 使用末分钟之后的排他截止 2026-12-16T08:00:00Z，由既有 effectivePrice 在到期读取时恢复刊例，seed 过期后执行也直接写恢复价。

## 2026-12-14 Lyria RealTime 下线提示

官方来源：https://ai.google.dev/gemini-api/docs/models/lyria-realtime-exp （核对 2026-12-14）。`lyria-realtime-exp` 于 2026-12-15 下线，无实时替代；非实时可用 `lyria-3.5` / `lyria-3-clip-preview`。在 `google-lyria` 家族页与 `lyria-3-5` 页的 notes 标明具体停用型号，不给整个家族或仍可用的 3.5 写 shutdown_date。

如需同步数据库描述，先 `npm run seed:vertical-models -- --slug google-lyria,lyria-3-5` 预览，另行批准后才加 `--apply`。本次未连接生产、未 apply。

## 2026-12-14 SubQ Snap 1.3

保持 `subq-snap` 页面 slug，默认 API 型号为 `subq-snap-1.3`（`subq-snap-latest`）。2026-12-07 起文本输入 $0.04/M、图像输入 $0.08/M、输出免费。核对 2026-12-14：https://subq.ai/subq-snap-1-3 、https://docs.subq.ai/using-the-api/release-notes 。目录、现有 catalog-audit seed、vertical-pricing seed、DB audit 和输出免费审计规则已同步，历史独立 P0 修复 SQL 的 SubQ 价格也同步；无需运行整个历史 SQL。

`npx tsx scripts/seed-catalog-2026-12-14-subq-snap.ts` 默认离线 fixture 预览，限定 `subq-snap`；`--db` 显式 DATABASE_URL 回滚演练，另行批准后 `--apply` 才写入官方 text channel 和 plan-less token 明细。如需 reference plan 同步，`npm run seed:vertical-models -- --slug subq-snap` 与 `npm run seed:vertical-pricing -- --slug subq-snap` 默认只预览，另行批准后才加 `--apply`。没有生产 apply 或部署。
