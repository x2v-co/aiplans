# Prime Intellect INTELLECT-4 手工 seed

为数据库驱动的模型页注册新厂商 `prime-intellect`（Prime Intellect）及两行模型记录：

- `/models/prime-intellect-intellect-4`（`INTELLECT-4`）：付费主路由，与 `generateOpenRouterSlug('prime-intellect/intellect-4')` 完全一致。
- `/models/prime-intellect-intellect-4-free`（`INTELLECT-4 (free)`）：免费路由独立建行（沿用 `#348` `thinkingmachines-inkling-2-small-free` 先例），与 `generateOpenRouterSlug('prime-intellect/intellect-4:free')` 完全一致。

## 核对数据（2026-12-19）

- **Provider**：slug `prime-intellect`（与 `openRouterProducerSlug('prime-intellect/intellect-4')` 一致），名称 `Prime Intellect`，类型 `official`，官网 `https://www.primeintellect.ai`，推理文档 `https://docs.primeintellect.ai/inference/overview`，币种 `USD`，`logo` 保持 `NULL`（前端按首字母回退）。若库中已存在 OpenRouter 自动建出的同名行（如 `type='producer'` 且带占位备注），原地升级而不重复插入；类型非 `official`/`producer` 时中止。依赖现有 `openrouter` provider（缺失、重复或非 `aggregator` 时中止）。
- **Model 规格**：发布日期 `2026-12-18`；284B 总参数 / 13B 激活参数 MoE，基于 DeepSeek-V4-Flash-Base 后训练，原生递归语言模型（RLM）；MIT 开源（`open_source=true`，权重 `https://huggingface.co/PrimeIntellect/INTELLECT-4`）；上下文窗口 `1048576`（1M），最大输出 `131072`；纯文本输入输出；能力包含 `reasoning`（low/high/max，默认 max）、`tool-calling`、`structured-outputs`；官方链接 `https://www.primeintellect.ai/blog/intellect-4`。若检测到非规范别名行（如 `intellect-4`、`primeintellect-intellect-4`、`prime-intellect-intellect-4:free` 等）或归属其他厂商则直接中止，防止重复建行。
- **官方关联**：为两行模型写入 `model_offical` 指向 `prime-intellect`。
- **渠道定价（`api_channel_prices`，USD / 每百万 tokens）**：
  - `prime-intellect-intellect-4` + `prime-intellect`（Prime Inference `PrimeIntellect/INTELLECT-4`）：输入 `$0.10` / 输出 `$0.40` / 缓存读取 `$0.01`（缓存写入 `$0.10/1M` 无独立列，仅写入备注）。
  - `prime-intellect-intellect-4` + `openrouter`（`prime-intellect/intellect-4`）：输入 `$0.10` / 输出 `$0.40` / 缓存读取 `$0.01`。
  - `prime-intellect-intellect-4-free` + `prime-intellect`（Prime Inference `PrimeIntellect/INTELLECT-4-free`，"INTELLECT-4 (free, non ZDR)"）：输入 `$0` / 输出 `$0` / 缓存 `NULL`。
  - `prime-intellect-intellect-4-free` + `openrouter`（`prime-intellect/intellect-4:free`）：输入 `$0` / 输出 `$0` / 缓存 `NULL`。
- **来源**：`https://www.primeintellect.ai/blog/intellect-4`、`https://docs.primeintellect.ai/inference/overview`、`https://api.pinference.ai/api/v1/models`、`https://openrouter.ai/api/v1/models`、`https://huggingface.co/PrimeIntellect/INTELLECT-4`。

## 安全与执行方式

- 遵循 `#347` 保护：若已有渠道的 `last_verified` 晚于 `2026-12-19T00:00:00Z`，跳过价格与核验字段，不回滚更新的抓取数据；保留 `availability_locked` 的下架锁定状态（`retainLockedUnavailable`）。
- 静态描述与中文翻译放在 `src/lib/prime-intellect-intellect-4-2026-12-19.ts` 并接入 `src/lib/model-description-locale.ts`，合入后在 apply seed 之前模型页仍由数据库驱动返回 404。
- `npm run seed:catalog-2026-12-19-prime-intellect`（及 `-- --dry-run`）默认使用内存 fixture 输出离线预览，不读取 `.env`，不连接数据库；`--db` 执行事务回滚演练、`--apply` 执行真实写入，二者均要求显式传入 `DATABASE_URL` 并由老板另行授权。
