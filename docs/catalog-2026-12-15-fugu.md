# Fugu Max v2 手工 seed

新增 `/zh/models/sakana-fugu-max-v2` 与 `/en/models/sakana-fugu-max-v2` 所需的数据库模型及官方渠道，模型名 Fugu Max v2，官方模型 ID `fugu-max-v2.0`。沿用 `sakana` provider；仓库的 `provider-branding.ts` 和 OpenRouter 的 `sakana/fugu-max` 制造商映射使用该 slug。缺失、重复或类型不符时 seed 中止，不创建 provider。

来源：https://sakana.ai/fugu/ ，核对日期 2026-12-15（以同日官方页面快照为依据）。USD 每百万 tokens：输入 $1、输出 $4.50、缓存输入 $0.10，与上下文长度无关。`web_search` 和 `web_fetch` 均为 $0.007/次，仅记入说明，不写成 token 价格。未推断上下文容量或发布日期。

`npm run seed:catalog-2026-12-15-fugu` 默认使用内存 fixture 输出离线预览，不加载 `.env`，不连接数据库，即使环境中已有 `DATABASE_URL`。也支持 `--dry-run` 离线预览。手工 seed 数据标记 `deferredDbSeed: true`；不加入自动垂类 seed。

本次仅执行离线预览，没有运行 `--db` 或 `--apply`。脚本沿用既有手工 seed 的数据库演练与写入入口，未来操作需另行授权和显式 `DATABASE_URL`。模型页从数据库读取，因此在手工 seed 实际生效前仍可能返回 404。

只维护新 slug 的模型、`model_offical` 关联和 Sakana 官方 USD 渠道。保留 `sakana-fugu-max` v1 页及 OpenRouter 的 $2 / $6 / $0.25，不新增 OpenRouter 渠道，不写 usage rates。
