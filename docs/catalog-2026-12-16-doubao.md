# Doubao Seed 2.2 Turbo 手工 seed

为 `/zh/models/doubao-seed-2.2-turbo` 和 `/en/models/doubao-seed-2.2-turbo` 准备数据库模型及官方渠道。slug 保留点号，模型名为 Doubao Seed 2.2 Turbo。沿用已有 `seed` provider（Seed (字节)）；`scripts/fix-data-audit.ts` 的同系列模型亦使用该 slug。provider 缺失、重复或类型不是 official/producer 时中止，不新建 provider。

来源：[火山方舟模型价格](https://www.volcengine.com/docs/82379/1544106)，与 [方舟控制台价格文档](https://console.volcengine.com/ark/region:cn-beijing/docs/model-pricing) 的「在线推理（常规）」表核对，日期 2026-12-16。CNY 人民币元/每百万 tokens：非音频输入 ¥3、输出 ¥15、非音频缓存命中 ¥0.15。渠道 `price_unit` 为 `per_1m_tokens`。音频输入、音频缓存命中与缓存存储单独计费，本次不写入其费率，也不将低优推理价格用作常规价。给定的三项常规价格与官方表一致，无需调整。

未写入上下文窗口、最大输出长度、发布日期、具体调用 ID 或开源状态；不从计费区间推断模型规格。只维护该新 slug 的 `models`、`model_offical` 关联及 `seed` 官方 CNY 渠道，保留旧模型与其他渠道。不新增 usage rates，不加入自动垂类 seed。

数据标记 `deferredDbSeed: true`，`deferredDbSeedScript` 指向 `seed:catalog-2026-12-16-doubao -- --apply`。模型详情由数据库驱动：**合入并部署后，在 apply seed 之前，中英模型页仍会返回 404。** 静态常量和中文描述映射不会自行创建数据库记录。

`npm run seed:catalog-2026-12-16-doubao` 默认用内存 fixture 输出 JSON 离线预览；`npm run seed:catalog-2026-12-16-doubao -- --dry-run` 也只做离线预览。不加载 `.env`，即使环境中有 `DATABASE_URL`，默认分支也不创建数据库客户端或连接。预览不是生产库 dry-run，不能证明真实库约束或现有行状态。

脚本保留与 Fugu 同款的 `--db` 事务回滚演练和 `--apply` 写入入口；这两条路径都需要显式 `DATABASE_URL`，未来执行另需授权。本次只运行离线预览，未运行 `--db` 或 `--apply`，未连接数据库。定向测试中的写入与幂等重放只使用内存适配器。

脚本与测试已加入现有 `scripts/tsconfig.catalog-20261214.json`，由现有 CI 类型检查覆盖，无需新增配置或改动 GitHub Actions。新增 package.json seed 命令只同步更新 `regional-offer-boundaries.test.ts` 对应的 package.json 哈希。
