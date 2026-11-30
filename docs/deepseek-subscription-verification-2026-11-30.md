# 内部核验记录（不要当作公开页面）

本文件在 `docs/`，不是 Next.js 路由，不进 sitemap，也不注册为 `/guides` 页面。
它是 2026-11-30 的核验日志，不是指南正文。公开稿的注册位置是 `src/lib/deepseek-subscription-guide.ts`。

---

# DeepSeek 订阅/包月指南 · 价格与口径核验表

状态：配合仓库内指南 slug `deepseek-subscription`（页面路径 `/zh/guides/deepseek-subscription`，合并前供审阅）。本表只记录 2026-11-30 本轮核验，不构成发布授权。

核验时区：新加坡时间（SGT，UTC+8）。主核验时刻：2026-11-30 17:02 SGT。方法：官方 HTTPS 页面，使用 WebFetch 与 curl（部分站点有 AWS WAF，已如实记录）。未登录开放平台账单，未核验应用商店内购列表，未联系任何人，未改站点、未建 PR。

说明：

- 「已核」表示本轮直接读到官方页面上的该数值或原句。
- 「未核验」表示本轮没有可靠的官方原文，指南正文不得把该项写成确定事实。
- 「不适用」表示官方明确没有该商品或本轮决定不引用。
- 人民币与美元是两套官方价目表，不互相换算。
- 官网营销页 `www.deepseek.com/platform/` 本轮与 API 文档不一致，不作为报价依据，只作为差异记录。

## A. 产品与是否存在官方订阅

| 字段 | 数值或原文要点 | 币种 | 产品/模型版本 | 来源 URL | 核验时间 SGT | 计费或适用条件 | 是否已核 |
|---|---|---|---|---|---|---|---|
| 官方助手是否写成免费使用 | 中文下载页：「DeepSeek 官方推出的 AI 助手，免费体验与全球领先 AI 模型的互动交流。」英文下载页：“Chat with leading AI models for free.” | 不适用 | 官方 App / 客户端；下载页提到搭载「最新旗舰模型」，未在该句中写版本号 | https://www.deepseek.com/download/ ；https://www.deepseek.com/en/download/ | 2026-11-30 16:59 | 下载页表述，不是价目表。页面 HTTP Last-Modified：2026-11-13 09:25:59 UTC（17:25 SGT） | 已核（页面文案） |
| 官方聊天会员 / 包月 / Plus 套餐目录 | 官方 API 价格页、帮助中心全文检索未出现面向聊天用户的会员、包月、资源包商品；帮助中心无「会员」「订阅」词条 | 不适用 | 官方网页端、官方 App、开放平台帮助中心 | https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ ；https://static.deepseek.com/faq/index.html?lang=zh （FAQ 包 `main.86961ff339.js`） | 2026-11-30 17:02 | 「目录中未列出」不等于永久承诺永不收费。App Store / Google Play 内购列表本轮未打开 | 已核（文档与帮助中心未列出）；应用商店内购未核验 |
| 帮助中心：是否有更高套餐 | 问：「是否有限速更高的套餐」。答：「目前我们实行统一的 API 收费标准，暂无分级套餐。具体价格详情请查阅 API 价格页面。」更高并发可提交扩容工单，「扩容并不增加额外的费用。」 | 不适用（无套餐价） | 开放平台 API，账号并发 | https://static.deepseek.com/faq/index.html?lang=zh#rate-limits ；并与 https://api-docs.deepseek.com/zh-cn/quick_start/rate_limit/ 一致 | 2026-11-30 17:02 | 说的是 API 收费标准，不是聊天会员。扩容路径为飞书工单，本轮未提交工单 | 已核 |
| 专家模式与 V4 Pro | 「用户可以通过 APP 或网页端选择『专家模式』使用全新的 V4 Pro 正式版模型，API 模型名不变」 | 不适用（该公告未给聊天会员价） | DeepSeek V4 Pro 正式版；API 名 `deepseek-v4-pro` | https://api-docs.deepseek.com/zh-cn/news/news260813/ | 2026-11-30 16:59 | 同文宣布 API 将于北京时间 2026-08-17 0 时起采用峰谷定价。未把专家模式写成付费档 | 已核 |
| 网页端 / App 模型同步至 Flash 1017 | 「官方网页端与 APP 模型也已同步更新至新版本。API 调用方式与价格保持不变，仍使用 `deepseek-flash`」 | 见 API 价目表 | DeepSeek-V4.1-Flash-1017 | https://api-docs.deepseek.com/zh-cn/updates/ （2026-10-17 条） | 2026-11-30 16:59 | 该条说明网页/App 与 API 同步的是模型版本，不是新的聊天套餐 | 已核 |
| 2025-02-06 官方渠道说明 | 「DeepSeek 官方网页端与官方正版 App 内不包含任何广告和付费项目。」并列出当时官方社交账号与官网、官方 App 开发者名称 | 不适用 | 当时的官方网页端与正版 App | https://mp.weixin.qq.com/s/u5coDiS5lXKjENlu1ghcoQ | 2026-11-30 16:58（检索与转载页交叉；正文来自该官方微信稿的公开文本） | 历史声明，日期为 2025-02-06，不能单独当成 2026 价目表。须与现行下载页、价格页、帮助中心一起读 | 已核（声明原文）；时效上需标注年份 |
| 2025-01-15 英文产品稿 | “100% FREE - No ads, no in-app purchases.” 当时宣传 DeepSeek-V3 | 不适用 | 发布时的官方 App | https://www.deepseek.com/en/news/deepseek-app/ | 2026-11-30 16:59 | 历史发布稿，模型已更新，不能单独代表 2026-11 应用商店状态 | 已核（历史文案） |
| `chat.deepseek.com/pricing` 是否有聊天商品 | 未能读取 | 未知 | 未知 | https://chat.deepseek.com/pricing | 2026-11-30 16:59 | curl 返回 HTTP 202，`x-amzn-waf-action: challenge`，正文 0 字节。WebSearch 摘要也只看到登录墙。不引用其内容 | 未核验 |
| Apple App Store / Google Play 是否列出内购 | 未打开商店商品页 | 未知 | 官方 App | 未取 | — | 下载页写免费体验，但未核验商店 IAP 列表 | 未核验 |
| 网页/App 对话是否扣 API 余额 | 官方文档未找到「会扣」或「不会扣」的直接句子 | 不适用 | 对话产品与开放平台可能共用登录，账单关系未登录核验 | 下载页、价格页、帮助中心、错误码文档 | 2026-11-30 17:02 | 指南只写「未在官方文档读到会扣余额的说明」，不以绝对结论发布 | 未核验 |
| DeepSeek Harness 桌面端售价 | 下载页提供 macOS / Windows 下载，无标价、无订阅档 | 未知 | DeepSeek Harness 桌面端（Apple 芯片、macOS 13+；Windows） | https://www.deepseek.com/download/ | 2026-11-30 16:59 | 是否消耗 API 余额、是否另有付费项，未核验 | 未核验（无标价）；存在性已核 |

## B. 官方 API 模型 token 价格（人民币）

来源均为 https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ ，核验 2026-11-30 17:02 SGT。页面 Last-Modified：2026-11-27 07:29:06 UTC（15:29 SGT）。单位：元 / 百万 tokens，除非另写。高峰定义见同页脚注，已写入 A/B 共用条件。

共用计费条件：按输入与输出 token 总量计费；空闲价 = 高峰价的一半；高峰为北京时间周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00；其余时段（含周末及中国法定节假日全天）为空闲。BASE URL：`https://api.deepseek.com`（OpenAI 格式）或 `https://api.deepseek.com/anthropic`。

| 字段 | 数值 | 币种 | 产品/模型版本 | 来源 URL | 核验时间 SGT | 计费条件 | 是否已核 |
|---|---:|---|---|---|---|---|---|
| Flash 输入·缓存命中·空闲 | 0.02 | CNY | `deepseek-flash` / DeepSeek-V4.1-Flash-1017 | 中文价格页 | 2026-11-30 17:02 | 每百万 tokens；空闲时段 | 已核 |
| Flash 输入·缓存命中·高峰 | 0.04 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；高峰时段 | 已核 |
| Flash 输入·缓存未命中·空闲 | 1 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；空闲时段 | 已核 |
| Flash 输入·缓存未命中·高峰 | 2 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；高峰时段 | 已核 |
| Flash 输出·空闲 | 4 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；空闲时段 | 已核 |
| Flash 输出·高峰 | 8 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；高峰时段 | 已核 |
| Flash 并发限制 | 2500 | 不适用 | 同上，按账号，与 API Key 无关 | 中文价格页；https://api-docs.deepseek.com/zh-cn/quick_start/rate_limit/ | 2026-11-30 17:02 | 一个请求从发出到模型响应完成计为 1 并发；超出返回 HTTP 429 | 已核 |
| Pro 输入·缓存命中·空闲 | 0.15 | CNY | `deepseek-v4-pro` / DeepSeek-V4-Pro-0813 | 中文价格页 | 2026-11-30 17:02 | 每百万 tokens；空闲时段 | 已核 |
| Pro 输入·缓存命中·高峰 | 0.30 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；高峰时段 | 已核 |
| Pro 输入·缓存未命中·空闲 | 4.5 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；空闲时段 | 已核 |
| Pro 输入·缓存未命中·高峰 | 9.0 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；高峰时段 | 已核 |
| Pro 输出·空闲 | 13.5 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；空闲时段 | 已核 |
| Pro 输出·高峰 | 27.0 | CNY | 同上 | 同上 | 2026-11-30 17:02 | 每百万 tokens；高峰时段 | 已核 |
| Pro 并发限制 | 500 | 不适用 | 同上，按账号 | 中文价格页；限速文档 | 2026-11-30 17:02 | 规则同 Flash；提升并发配额后，单个 `user_id` 也适用同数值上限 | 已核 |
| 上下文长度 | 1M | 不适用 | Flash 与 Pro 相同 | 中文价格页 | 2026-11-30 17:02 | 官方表写作「1M」 | 已核 |
| 最大输出长度 | 384K | 不适用 | Flash 与 Pro 相同 | 中文价格页 | 2026-11-30 17:02 | 官方表写作「最大 384K」 | 已核 |
| 图像理解 | Flash 支持；Pro 不支持 | 不适用 | 同上两个模型 | 中文价格页 | 2026-11-30 17:02 | 能力差异，不是价格档 | 已核 |
| 旧模型名计费 | `deepseek-v4-flash`、`deepseek-v4-flash-vision-exp` 仍可调用，已下线，由 DeepSeek-V4.1-Flash-1017 提供服务，按 Flash 价格计费 | CNY 走 Flash 表 | 兼容别名 | 中文价格页脚注 (1) | 2026-11-30 17:02 | 不要按已下线模型的旧名称另找一套价 | 已核 |

## C. 官方 API 模型 token 价格（美元）

来源：https://api-docs.deepseek.com/quick_start/pricing/ ，核验 2026-11-30 17:02 SGT。单位：USD / 百万 tokens。高峰：01:00–04:00 与 06:00–10:00 UTC，周一至周五，不含中国法定节假日；与中文窗口一致。空闲价为高峰价一半。

| 字段 | 数值 | 币种 | 产品/模型版本 | 来源 URL | 核验时间 SGT | 计费条件 | 是否已核 |
|---|---:|---|---|---|---|---|---|
| Flash 输入·缓存命中·空闲 | 0.003 | USD | `deepseek-flash` / DeepSeek-V4.1-Flash-1017 | 英文价格页 | 2026-11-30 17:02 | 每百万 tokens；off-peak | 已核 |
| Flash 输入·缓存命中·高峰 | 0.006 | USD | 同上 | 同上 | 2026-11-30 17:02 | peak | 已核 |
| Flash 输入·缓存未命中·空闲 | 0.15 | USD | 同上 | 同上 | 2026-11-30 17:02 | off-peak | 已核 |
| Flash 输入·缓存未命中·高峰 | 0.3 | USD | 同上 | 同上 | 2026-11-30 17:02 | peak | 已核 |
| Flash 输出·空闲 | 0.6 | USD | 同上 | 同上 | 2026-11-30 17:02 | off-peak | 已核 |
| Flash 输出·高峰 | 1.2 | USD | 同上 | 同上 | 2026-11-30 17:02 | peak | 已核 |
| Pro 输入·缓存命中·空闲 | 0.022 | USD | `deepseek-v4-pro` / DeepSeek-V4-Pro-0813 | 同上 | 2026-11-30 17:02 | off-peak | 已核 |
| Pro 输入·缓存命中·高峰 | 0.044 | USD | 同上 | 同上 | 2026-11-30 17:02 | peak | 已核 |
| Pro 输入·缓存未命中·空闲 | 0.66 | USD | 同上 | 同上 | 2026-11-30 17:02 | off-peak | 已核 |
| Pro 输入·缓存未命中·高峰 | 1.32 | USD | 同上 | 同上 | 2026-11-30 17:02 | peak | 已核 |
| Pro 输出·空闲 | 1.98 | USD | 同上 | 同上 | 2026-11-30 17:02 | off-peak | 已核 |
| Pro 输出·高峰 | 3.96 | USD | 同上 | 同上 | 2026-11-30 17:02 | peak | 已核 |

## D. Search、Fetch、文件解析、语音

主来源：中英文价格页，核验 2026-11-30 17:02 SGT。Search/Fetch 成功请求定义另核 https://api-docs.deepseek.com/zh-cn/guides/search/ 。

| 字段 | 数值 | 币种 | 产品/模型版本 | 来源 URL | 核验时间 SGT | 计费条件 | 是否已核 |
|---|---:|---|---|---|---|---|---|
| Search API（文字） | 5 / 0.75 | CNY / USD | Search API 独立调用 | 中英文价格页；搜索指南 | 2026-11-30 17:02 | 每 1,000 次成功请求。不按 token 或结果条数。成功 = HTTP 200 且 `results` 非空；失败、无结果、超时不计费。`count` 不影响单次价格 | 已核 |
| Fetch API | 5 / 0.75 | CNY / USD | Fetch API 独立调用 | 同上 | 2026-11-30 17:02 | 每 1,000 次成功请求。成功 = HTTP 200 且返回网页正文 | 已核 |
| 服务端工具搜索/抓取（模型内触发） | 工具调用本身不再另计费 | 不适用 | 联网工具、Anthropic/Responses `web_search`、Claude Code Web Search、Harness「DeepSeek 服务端搜索」或「自动」 | 中英文价格页（自北京时间 2026-11-18 12:00 起）；搜索指南 | 2026-11-30 17:02 | 返回内容进入模型上下文，按模型 token 计费。客户端直接调 Search/Fetch 仍按次计费（如 Harness 设为「DeepSeek Search API」、Codex Alpha Search） | 已核 |
| Search QPS | 100 | 不适用 | 按账号，与 API Key 无关，与模型并发相互独立 | 搜索指南「限速」 | 2026-11-30 17:03 | 超出 HTTP 429 | 已核 |
| Fetch QPS | 25 | 不适用 | 同上；另有目标域名 QPS | 搜索指南「限速」 | 2026-11-30 17:03 | 超出账号级或域名级限制均可能 429 | 已核 |
| 文件解析、OCR API | 1.5 / 0.225 | CNY / USD | 文件解析、OCR API | 中英文价格页 | 2026-11-30 17:02 | 每 1,000 页。单页判定细则本轮未再展开 OCR 专页 | 已核（单价）；分页规则未深核 |
| TTS 刊例价 | 3 / 0.45 | CNY / USD | 语音合成 TTS | 中英文价格页 | 2026-11-30 17:02 | 每 10,000 字符 | 已核 |
| TTS 限时折扣价（5 折） | 1.5 / 0.225 | CNY / USD | 同上 | 同上 | 2026-11-30 17:02 | 官方写「限时折扣价（5 折）」，本轮未读到截止日期。发布前必须复核是否仍有效 | 已核（折扣数字）；截止日期未核验 |
| ASR 刊例价 | 0.78 / 0.116 | CNY / USD | 语音识别 ASR | 同上 | 2026-11-30 17:02 | 每小时音频 | 已核 |
| ASR 限时折扣价（5 折） | 0.39 / 0.058 | CNY / USD | 同上 | 同上 | 2026-11-30 17:02 | 同 TTS，截止日期未公布 | 已核（折扣数字）；截止日期未核验 |

## E. 余额、充值与其他口径

| 字段 | 数值或原文要点 | 币种 | 产品/模型版本 | 来源 URL | 核验时间 SGT | 计费条件 | 是否已核 |
|---|---|---|---|---|---|---|---|
| 扣费顺序 | 费用从充值余额或赠送余额扣减；二者同时存在时优先扣减赠送余额 | CNY 或 USD（见余额接口） | 开放平台账户 | 中英文价格页「扣费规则」 | 2026-11-30 17:02 | 模型费用 = token × 单价；Search/Fetch 按次 | 已核 |
| 充值余额是否过期 | 「您的充值余额永久有效，不会过期。」 | 账户结算币种 | 开放平台充值余额 | https://static.deepseek.com/faq/index.html?lang=zh （条目 `balance-validity`） | 2026-11-30 17:02 | 原文只覆盖「充值余额」 | 已核 |
| 赠送余额有效期 | 未在帮助中心或价格页读到截止日期 | 未知 | 赠送余额 | 价格页仅提及优先扣赠送余额；FAQ 无「赠送」词 | 2026-11-30 17:02 | 不得把充值余额「永久有效」套用到赠送余额 | 未核验 |
| 充值方式 | 实名认证后，可在充值页用支付宝/微信在线充值；对公汇款仅企业用户，暂时只对 +86 手机号注册用户开放 | 以平台账户为准 | 开放平台 | FAQ 条目 `top-up`；https://platform.deepseek.com/top_up | 2026-11-30 17:02 | 帮助中心原文。`platform.deepseek.com` 本轮 curl 遇 WAF，充值页 UI 未打开，仅核验 FAQ 所述路径 | 已核（FAQ 原文）；充值页 UI 未核验 |
| 未消费金额退款 | 「未消费金额支持退款。」在线支付可在账单页「退款管理」自助操作；对公转账需填工单 | 账户结算币种 | 开放平台 | FAQ 条目 `refund-policy` | 2026-11-30 17:02 | 已开票/开票中的金额需先作废发票才能退款（发票条目） | 已核（FAQ 原文） |
| 余额不足 | HTTP 402，原因「账号余额不足」，解决方法为确认余额并前往充值页 | 账户结算币种 | 开放平台 API | https://api-docs.deepseek.com/zh-cn/quick_start/error_codes/ | 2026-11-30 17:02 | 适用于模型调用及 Search/Fetch 等需扣费接口 | 已核 |
| 余额币种字段 | 余额接口示例与文档列出 `CNY`、`USD`；字段含 `granted_balance`、`topped_up_balance`、`total_balance` | CNY 或 USD | `/user/balance` | https://api-docs.deepseek.com/zh-cn/api/get-user-balance.md ；英文对应页 | 2026-11-30 16:59 | 文档示例，不是某账户的实际余额 | 已核（接口说明） |
| Token 粗算 | 1 个英文字符 ≈ 0.3 token；1 个中文字符 ≈ 0.6 token；以返回 `usage` 为准 | 不适用 | 官方 tokenizer 说明 | https://api-docs.deepseek.com/zh-cn/quick_start/token_usage/ | 2026-11-30 17:02 | 粗算，不能当账单 | 已核 |
| 演算示例：Flash 100 万未命中输入 + 25 万输出 | 空闲 2 元；高峰 4 元 | CNY | `deepseek-flash` / DeepSeek-V4.1-Flash-1017 | 由已核单价算出，不是官方套餐额度 | 2026-11-30 17:03 | 假设全部缓存未命中、不含工具费与重试。公式：空闲 1×1 + 0.25×4；高峰 1×2 + 0.25×8 | 已核（算术）；示例用量为假设 |
| 演算示例：Pro 同上用量 | 空闲 7.875 元；高峰 15.75 元 | CNY | `deepseek-v4-pro` / DeepSeek-V4-Pro-0813 | 同上 | 2026-11-30 17:03 | 空闲 1×4.5 + 0.25×13.5；高峰 1×9.0 + 0.25×27.0 | 已核（算术）；示例用量为假设 |

## F. 明确不采用的来源或数字

| 项目 | 看到的数字或说法 | 为何不采用 | 核验时间 SGT |
|---|---|---|---|
| https://www.deepseek.com/platform/ 中文营销页 | Flash：缓存命中 0.02 元、未命中 1 元、输出 2 元；Pro：0.025 / 3 / 6 元；并写「预计 7 月中旬开始采用峰谷定价，高峰为平时 2 倍」 | 输出价与 Pro 价均与 API 文档不一致；峰谷已于 2026-08-17 生效，营销页仍写「预计 7 月中旬」。页面 Last-Modified 2026-11-13 09:26 UTC，说明营销页未跟上文档 | 2026-11-30 16:59 |
| https://www.deepseek.com/en/platform/ | Flash：$0.0028 / $0.14 / $0.28；Pro：$0.003625 / $0.435 / $0.87（每百万 tokens，页面未分峰谷） | 与英文 API 文档现行峰谷价不一致，不能当官方结算价 | 2026-11-30 16:59 |
| 第三方文章（如 ssdnodes、whizi、chooseai 等） | 与部分官方数字相近的转述、以及「没有订阅」的综述 | 只作发现入口，报价与结论一律回官方页复核，不把转述当作来源 | 2026-11-30 |
| 本站比较页上的第三方套餐月费（如 OpenCode Go、Qoder 等） | 比较页标题写作「9 个套餐」「6 个套餐」 | 本轮任务要求第三方必须单独核实并标注渠道。为避免把过期或未复核的渠道价写进指南，正文只给内链，不抄价格 | 2026-11-30 17:00 |
| 自行用汇率把 CNY 表换成 USD（或相反） | — | 官方已分别公布两套价，换算结果不是官方价 | 2026-11-30 |

## G. 现站页面核验（仅只读，用于内链）

| URL | HTTP | 观察 | 时间 SGT |
|---|---|---|---|
| https://aiplans.dev/zh/guides/deepseek-subscription | 404 | 目标 slug 尚未上线，与周报一致 | 2026-11-30 17:00 |
| https://aiplans.dev/zh/guides/deepseek-api-pricing | 404 | 亦未上线；本稿不另开第二篇 API 专文，避免重复 | 2026-11-30 17:00 |
| https://aiplans.dev/zh/guides | 200 | 目录现有 OpenAI、GLM、Claude、Grok、Kimi、Cursor、Codex Pro 200、Claude Pro 实测等，无 DeepSeek 指南 | 2026-11-30 16:59 |
| https://aiplans.dev/zh/guides/kimi-api-pricing | 200 | 结构对照：标题区分订阅与 API、发布/更新时间、结论先看、价格表、公式、示例、FAQ、官方来源与核对日期 | 2026-11-30 16:59 |
| https://aiplans.dev/zh/guides/openai-api-pricing | 200 | 结构对照：区分 ChatGPT 订阅与 API Key；动态渠道快照本稿不照搬，避免与站内按输入单价排序的快照口径混用 | 2026-11-30 17:00 |
| https://aiplans.dev/zh/guides/cursor-x-subscription-pricing | 200 | 订阅对照类结构参考；DeepSeek 官方并无对等套餐表 | 2026-11-30 16:58 |
| https://aiplans.dev/zh/compare/plans/deepseek-v4-pro | 200 | 标题「DeepSeek V4 Pro 订阅套餐对比 2026：9 个套餐」，为第三方套餐对照，W4 主落地 | 2026-11-30 17:00 |
| https://aiplans.dev/zh/compare/plans/deepseek-v4.1-flash | 200 | 第三方套餐对照，6 个套餐 | 2026-11-30 17:00 |
| https://aiplans.dev/zh/models/deepseek-v4-pro | 200 | 模型价格页，可内链 | 2026-11-30 17:00 |
| https://aiplans.dev/zh/models/deepseek-v4.1-flash | 200 | 模型与渠道对照，可内链 | 2026-11-30 17:00 |
| https://aiplans.dev/zh/providers/deepseek | 200 | 「DeepSeek 共提供 0 个订阅套餐」，并列出官方 API 高峰/低谷价，与本轮官方英文文档一致 | 2026-11-30 16:58 |
| https://aiplans.dev/zh/voice-models/deepseek-tts 与 `/zh/voice-models/deepseek-asr` | 在 sitemap 中 | 本轮未打开正文，仅作可选内链 | 2026-11-30 17:00（sitemap）；正文未深核 |

## H. 未核到的缺口（发布前建议处理）

1. `chat.deepseek.com/pricing`：WAF 挡住，需用可过质询的浏览器再看一次，确认没有登录后的聊天付费商品。
2. Apple App Store 与 Google Play 官方 App 商品页：是否仍无应用内购买。
3. 赠送余额（granted balance）有效期。
4. 网页/App 对话与开放平台余额是否同一账户扣减：需官方说明或登录账单。
5. DeepSeek Harness 是否消耗 API 余额、有无桌面端付费项。
6. TTS / ASR 限时 5 折的截止日期。
7. OCR「页」的官方切分规则（单价已核，分页细则未深核）。
8. 官网营销页与 API 文档长期不一致，发布时可考虑在正文保留本轮已写的警示；若官方已改营销页，发布前应复检。
9. 第三方渠道套餐（比较页上的 Go、Qoder 等）：若上线后要在指南里写具体月费，必须按渠道官方页逐项补核，并标注收款方。
