import type { PricingGuide } from '@/lib/pricing-guides';

const text = (zh: string, en: string) => ({ zh, en });

/**
 * Static editorial guide. Prices are the 2026-11-30 official rate cards.
 * queryPatterns stays empty so the page does not read live channel prices.
 */
export const deepseekSubscriptionGuide: PricingGuide = {
  slug: 'deepseek-subscription',
  title: text(
    'DeepSeek订阅、套餐与包月：官方无订阅，最新 Flash 为 V4.1-Flash-1214',
    'DeepSeek subscription, plans, and monthly billing: no official subscription; latest Flash is V4.1-Flash-1214',
  ),
  description: text(
    'DeepSeek 官方没有订阅，当前最新的 Flash 版本是 DeepSeek-V4.1-Flash-1214。官方于 2026-12-14 把 Web、App 与 API 同步到该版本；调用名仍是 deepseek-flash，价格不变。搜索「DeepSeek 订阅」「套餐」「包月」时，能买到的是第三方渠道自己的订阅。2026-12-19 复核 Vercel Token Pass（含 Token Pass 与 Token Pass Plus）时，已面向 Hobby 与 Pro 团队开放并覆盖 DeepSeek V4.1 Flash（含 1017 / 1214）；2026-12-14 晚间核对的阿里云百炼 Token Plan、腾讯云通用 Token Plan、百度千帆 Token Plan、华为云 Token Plan、OpenCode Go 等渠道页当时仍写明 1017 或路由到 1017。官方 API 先充值、按量计费。',
    'DeepSeek has no official subscription, and its latest Flash release is DeepSeek-V4.1-Flash-1214. On 2026-12-14 DeepSeek updated Web, App, and API to that version; the API model name remains deepseek-flash and pricing is unchanged. Searches for a DeepSeek subscription, plan, or monthly billing lead to subscriptions sold by third-party channels. Re-checked on 2026-12-19, Vercel Token Pass (Token Pass and Token Pass Plus) is available to both Hobby and Pro teams and covers DeepSeek V4.1 Flash (including 1017 and 1214); on the evening of 2026-12-14, Alibaba Cloud Model Studio Token Plan, Tencent Cloud general Token Plan, Baidu Qianfan Token Plan, Huawei Cloud Token Plan, and OpenCode Go still listed 1017 or routed to 1017. The official API is prepaid and billed by usage.',
  ),
  intro: text(
    '搜索「DeepSeek 订阅」「DeepSeek 套餐」时，容易把三件不同的事混在一起：官方对话产品、官方 API，以及第三方渠道里带有 DeepSeek 模型的订阅。本指南先把这三类分开，再给出已核验的官方 API 价格。第三方渠道的月费与额度，请到站内比较页按该渠道自己的条款查看。第三方渠道包含的模型版本见下文 2026-12-14 的核对（Vercel Token Pass 已于 2026-12-19 复核更新），本文不写入第三方价格。计费规则核验于 2026-11-30 17:02 SGT（UTC+8）。',
    'Searches for a DeepSeek subscription or plan mix up three different things: the official chat product, the official API, and subscriptions on third-party channels that include a DeepSeek model. This guide separates those three, then gives the official API prices checked in this round. Monthly fees and allowances on third-party channels belong on the on-site comparison pages and on that channel’s own terms. The model versions included by third-party channels are checked below as of 2026-12-14 (with Vercel Token Pass updated on 2026-12-19). This article does not list third-party prices. Billing rules were checked at 2026-11-30 17:02 SGT (UTC+8).',
  ),
  introLink: {
    text: text(
      '第三方渠道里包含 DeepSeek 的套餐，见',
      'For third-party plans that include DeepSeek, see the',
    ),
    label: text('DeepSeek V4 Pro 订阅套餐对比', 'DeepSeek V4 Pro subscription comparison'),
    url: text('/zh/compare/plans/deepseek-v4-pro', '/en/compare/plans/deepseek-v4-pro'),
  },
  queryPatterns: [],
  priceTable: false,
  badge: text('官方产品与 API 价目', 'Official products and API rate cards'),
  providerSlugs: ['deepseek'],
  reviewedAt: '2026-12-19',
  publishedAt: '2026-11-30',
  updatedAt: '2026-12-19',
  summary: {
    conclusion: text(
      '官方网页版和官方 App 目前按下载页可以免费使用，并不是按月订阅的会员产品。「DeepSeek Pro / V4 Pro」是模型名称，可在 App 或网页的「专家模式」里使用，不是付费档位。官方真正收费的是开放平台 API：先充值，再按 token 或按次扣费，帮助中心写明「暂无分级套餐」。下面的价格只引用官方价目表，并写明模型版本、币种和峰谷条件。',
      'The official website and official app can currently be used free of charge according to the download page. They are not a monthly membership. “DeepSeek Pro / V4 Pro” is a model name, available in Expert mode in the app or on the web, not a paid tier. What the official service actually charges for is the platform API: top up first, then pay per token or per call. The help center says there is no tiered plan. The prices below quote the official rate cards and name the model version, currency, and peak or off-peak condition.',
    ),
    keyFacts: [
      text(
        '帮助中心原文：「目前我们实行统一的 API 收费标准，暂无分级套餐。」',
        'Help-center original: 「目前我们实行统一的 API 收费标准，暂无分级套餐。」 English rendering: a single API price schedule applies for now, and there is no tiered plan.',
      ),
      text(
        '计费模型名使用 deepseek-flash（DeepSeek-V4.1-Flash-1214）与 deepseek-v4-pro（DeepSeek-V4-Pro-0813）。人民币价目表与美元价目表分开列出，不按汇率互算。',
        'Billable model names are deepseek-flash (DeepSeek-V4.1-Flash-1214) and deepseek-v4-pro (DeepSeek-V4-Pro-0813). The renminbi rate card and the US dollar rate card are listed separately and are not converted with an exchange rate.',
      ),
      text(
        'www.deepseek.com/platform/ 与 API 文档价格页不一致，请以 API 文档为准，不要用营销页数字做预算。核验时间 2026-11-30 17:02 SGT。',
        'www.deepseek.com/platform/ disagrees with the API docs pricing page. Use the API docs as the quote, and do not budget from the marketing page. Checked at 2026-11-30 17:02 SGT.',
      ),
    ],
  },
  sections: [
    {
      heading: text('当前 Flash 版本', 'Current Flash version'),
      body: text(
        '2026-12-14，DeepSeek 官方更新日志发布 DeepSeek-V4.1-Flash-1214，并写明这是 V4.1 Flash 的最新版本；官方网页端、App 与 API 已同步。API 仍使用模型名 `deepseek-flash`，调用方式与价格不变。官方价目表「模型版本」栏现为 DeepSeek-V4.1-Flash-1214；旧模型名 `deepseek-v4-flash`、`deepseek-v4-flash-vision-exp` 的请求由 1214 提供服务，并按 Flash 价格计费。此前的 DeepSeek-V4.1-Flash-1017 是 2026-10-17 的迭代，已被本次更新取代为最新 Flash。',
        'On 2026-12-14, DeepSeek’s changelog released DeepSeek-V4.1-Flash-1214 and describes it as the latest V4.1 Flash. Web, App, and API were updated together. The API model name remains `deepseek-flash`; calling method and pricing are unchanged. The official pricing table’s model-version field is now DeepSeek-V4.1-Flash-1214; legacy names `deepseek-v4-flash` and `deepseek-v4-flash-vision-exp` are served by 1214 at Flash rates. DeepSeek-V4.1-Flash-1017 was the 2026-10-17 iteration and is no longer the latest Flash.',
      ),
    },
    {
      heading: text('先分清三种产品', 'Separate the three products first'),
      body: text(
        '下表只整理本轮已核验的产品边界，不把未核验的应用商店内购或登录后页面补写成商品。',
        'The table only records product boundaries checked in this round. It does not fill in app-store in-app purchases or signed-in pages that were not checked.',
      ),
      table: {
        columns: [
          text('产品', 'Product'),
          text('面向谁', 'Who it is for'),
          text('官方怎么收费（本轮核验）', 'How the official source charges (this check)'),
          text('正规入口', 'Official entry'),
        ],
        rows: [
          [
            text('官方网页对话、官方 App', 'Official web chat and official app'),
            text('直接聊天的用户', 'People chatting directly'),
            text(
              '官方下载页（页面 Last-Modified 为 2026-11-13 09:25:59 UTC，合 17:25 SGT）将官方助手写为「免费体验与全球领先 AI 模型的互动交流」；英文下载页写为 “Chat with leading AI models for free.” 官方 API 价格页和帮助中心都没有列出面向聊天用户的会员、包月或 Plus/Pro 套餐。',
              'The official download page (HTTP Last-Modified 2026-11-13 09:25:59 UTC, 17:25 SGT) describes the official assistant as 「免费体验与全球领先 AI 模型的互动交流」. The English download page says “Chat with leading AI models for free.” The official API pricing page and the help center do not list a membership, monthly plan, or Plus/Pro plan for chat users.',
            ),
            text(
              '官网 https://www.deepseek.com/ ；下载页 https://www.deepseek.com/download/ ；网页版 chat.deepseek.com',
              'Site https://www.deepseek.com/ ; download page https://www.deepseek.com/download/ ; web chat at chat.deepseek.com',
            ),
          ],
          [
            text('开放平台 API', 'Platform API'),
            text('用 API Key 调用的开发者或工具', 'Developers or tools calling with an API key'),
            text(
              '预付费。按模型输入/输出 token 计量，另有 Search/Fetch 按次、文件解析/OCR 按页、语音按字符或时长计费。帮助中心原话：「目前我们实行统一的 API 收费标准，暂无分级套餐。」',
              'Prepaid. Model input and output are metered in tokens. Search/Fetch is per successful call, file parsing and OCR are per page, and speech is per character or per duration. Help-center original: 「目前我们实行统一的 API 收费标准，暂无分级套餐。」',
            ),
            text(
              '开放平台 https://platform.deepseek.com/ ；中文价格页 https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ ；充值页 https://platform.deepseek.com/top_up',
              'Platform https://platform.deepseek.com/ ; Chinese pricing page https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ ; top-up page https://platform.deepseek.com/top_up',
            ),
          ],
          [
            text('第三方渠道中的「含 DeepSeek 的订阅」', 'A “subscription that includes DeepSeek” sold by a third party'),
            text('向该渠道付费的用户', 'People paying that channel'),
            text(
              '收款方是该渠道，不是 DeepSeek 官方会员。价格、额度、能否使用哪一个模型版本，以该渠道官方说明为准。各渠道包含的 DeepSeek 模型版本已于 2026-12-14 核对（Vercel Token Pass 于 2026-12-19 复核更新），见下一节；本文不写入第三方价格。',
              'The merchant is that channel, not a DeepSeek official membership. Price, allowance, and which model version is included follow that channel’s own terms. The DeepSeek model versions included by each channel were checked on 2026-12-14 (with Vercel Token Pass updated on 2026-12-19); see the next section. This article does not list third-party prices.',
            ),
            text(
              '见文末延伸阅读中的站内比较页，并回到该渠道自己的定价页。',
              'Use the on-site comparison pages in Further reading, then that channel’s own pricing page.',
            ),
          ],
        ],
      },
      after: text(
        '2025 年 2 月 6 日，DeepSeek 微信公众号《关于 DeepSeek 官方信息发布及服务渠道的说明》还写过：「DeepSeek 官方网页端与官方正版 App 内不包含任何广告和付费项目。」这是当时的官方声明，不是 2026 年的价目表。本轮在 2026-11-30 核验时，仍未在官方价格页、帮助中心或现行下载页看到面向聊天用户的付费套餐；也未逐条核验 Apple App Store 与 Google Play 的应用内购买列表，此项记为未核验。\n\nchat.deepseek.com/pricing 本轮用 curl 访问时返回 AWS WAF 质询（HTTP 202），未能读取正文。该路径上是否另有登录后可见的商品，标记为未核验，不以猜想补写。',
        'On 6 February 2025, the DeepSeek WeChat account post “关于 DeepSeek 官方信息发布及服务渠道的说明” said: 「DeepSeek 官方网页端与官方正版 App 内不包含任何广告和付费项目。」 That is a statement from that date, not a 2026 rate card. On the 2026-11-30 check, the official pricing page, help center, and current download page still did not list a paid plan for chat users. The Apple App Store and Google Play in-app purchase lists were not checked item by item, so that point stays unverified.\n\nA curl request to chat.deepseek.com/pricing in this round returned an AWS WAF challenge (HTTP 202), and the body could not be read. Whether that path has additional products visible after sign-in is unverified and is not filled in by guesswork.',
      ),
    },
    {
      heading: text('第三方渠道里包含 DeepSeek 的订阅', 'Third-party subscriptions that include DeepSeek'),
      body: text(
        '第三方渠道里包含 DeepSeek 的订阅，按各渠道官方页面核对情况分开说明（其余渠道核对于 2026-12-14 晚间，Vercel Token Pass 复核更新于 2026-12-19）。这些套餐的收款方是相应渠道，不是 DeepSeek 官方会员。月费、额度和可用的模型版本，以渠道自己的说明为准。2026-12-19 复核显示，Vercel Token Pass 现提供 Token Pass 与 Token Pass Plus 两档，面向 Hobby 和 Pro 团队开放，并覆盖 DeepSeek V4.1 Flash（含 1017 / 1214）；2026-12-14 晚间核对的其余渠道页当时均未写明 1214。\n\n2026-12-14 晚间写明仍包含 DeepSeek-V4.1-Flash-1017，或写明路由到 1017 的，有阿里云百炼 Token Plan 个人版和团队版、腾讯云 TokenHub 通用 Token Plan 个人版、百度千帆 Token Plan 个人版（1017 仅积分制可用）、华为云 MaaS Token Plan 个人版、OpenCode Go 和 Go Plus。\n\nQoder Lite 单独说明：10 月 21 日上线公告仍写明 DeepSeek-V4.1-Flash-1017 限时免费；当前模型选择页只列出 DeepSeek-V4-Pro 和 DeepSeek-Flash，没有标注 1017 或 1214，并写明以客户端选择器为准。DeepSeek-Flash 实际对应哪一版，页面没有说明。\n\n列出 DeepSeek V4.1 Flash、但没有标注 1017 或 1214 的，有火山方舟 Coding Plan 个人版、火山方舟 Agent Plan 个人版、MiniMax M Plan、TRAE 国内版会员。这些渠道实际提供的是不是 1214，页面没有说明。\n\n只包含旧版 DeepSeek 的，是讯飞星辰 Astron Coding Plan。它标注最后更新 2026 年 7 月 22 日，列出 DeepSeek-V4-Pro、DeepSeek-V4-Flash 和 DeepSeek-V3.2。',
        'Subscriptions on third-party channels that include DeepSeek are grouped below based on each channel’s official pages (other channels checked on the evening of 2026-12-14; Vercel Token Pass re-checked on 2026-12-19). The merchant for these plans is the channel, not a DeepSeek official membership. Monthly price, quota, and which model build you get are defined by the channel. Re-checked on 2026-12-19, Vercel Token Pass now offers Token Pass and Token Pass Plus, is available to both Hobby and Pro teams, and covers DeepSeek V4.1 Flash (including 1017 and 1214); none of the other channel pages checked on the evening of 2026-12-14 listed 1214.\n\nIn the 2026-12-14 evening check, the channels whose pages still stated DeepSeek-V4.1-Flash-1017, or that they route to 1017, were Alibaba Cloud Model Studio Token Plan Personal and Team, Tencent Cloud TokenHub general Token Plan Personal, Baidu Qianfan Token Plan Personal (1017 on the points plan only), Huawei Cloud MaaS Token Plan Personal, and OpenCode Go and Go Plus.\n\nQoder Lite is separate: the October 21 launch announcement still states that DeepSeek-V4.1-Flash-1017 is free for a limited time, but the current model selector lists only DeepSeek-V4-Pro and DeepSeek-Flash, marks neither 1017 nor 1214, and says the client selector is authoritative. The pages do not say which Flash build DeepSeek-Flash is.\n\nThe channels that list DeepSeek V4.1 Flash without marking 1017 or 1214 are Volcengine Ark Coding Plan Personal, Volcengine Ark Agent Plan Personal, MiniMax M Plan, and TRAE China membership. Those pages do not say whether the served build is 1214.\n\nThe channel that includes only older DeepSeek versions is iFlytek Astron Coding Plan. Its documentation is marked last updated 22 July 2026 and lists DeepSeek-V4-Pro, DeepSeek-V4-Flash, and DeepSeek-V3.2.',
      ),
    },
    {
      heading: text('官方 API 价格（人民币价目表）', 'Official API prices (renminbi rate card)'),
      body: text(
        '单位：元 / 百万 tokens。来源：DeepSeek API 文档 · 模型与价格（中文）https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ ，本轮核验时间 2026-11-30 17:02 SGT。该页 HTTP Last-Modified 为 2026-11-27 07:29:06 UTC（合 15:29 SGT）。这是官方中文价目表，不是按汇率从美元换算出来的数字。\n\n计费模型名称请使用 deepseek-flash 或 deepseek-v4-pro。对应模型版本分别为 DeepSeek-V4.1-Flash-1214、DeepSeek-V4-Pro-0813。两个模型的上下文长度均为 1M tokens，最大输出 384K tokens，默认支持思考模式，也可切换为非思考模式。图像理解仅 Flash 支持，Pro 不支持。',
        'Unit: yuan per million tokens. Source: DeepSeek API docs, Models & Pricing (Chinese), https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ , checked at 2026-11-30 17:02 SGT. That page’s HTTP Last-Modified is 2026-11-27 07:29:06 UTC (15:29 SGT). This is the official Chinese rate card, not a figure converted from US dollars with an exchange rate.\n\nUse the billable model names deepseek-flash or deepseek-v4-pro. The model versions are DeepSeek-V4.1-Flash-1214 and DeepSeek-V4-Pro-0813. Both models have a 1M-token context and a maximum output of 384K tokens. Thinking mode is on by default and can be switched to non-thinking mode. Image understanding is supported on Flash only, not on Pro.',
      ),
      table: {
        caption: text(
          '人民币官方价目表。空闲价为高峰价的一半。不要把本表按汇率换成美元后当作官方美元价。',
          'Official renminbi rate card. The off-peak price is half the peak price. Do not convert this table with an exchange rate and treat the result as the official US dollar price.',
        ),
        numericColumns: [2, 3, 4, 5],
        columns: [
          text('模型（API 名 / 版本）', 'Model (API name / version)'),
          text('时段', 'Window'),
          text('输入·缓存命中', 'Input, cache hit'),
          text('输入·缓存未命中', 'Input, cache miss'),
          text('输出', 'Output'),
          text('账号并发限制', 'Account concurrency limit'),
        ],
        rows: [
          [
            text('deepseek-flash / DeepSeek-V4.1-Flash-1214', 'deepseek-flash / DeepSeek-V4.1-Flash-1214'),
            text('空闲', 'Off-peak'),
            text('0.02 元', 'CNY 0.02'),
            text('1 元', 'CNY 1'),
            text('4 元', 'CNY 4'),
            text('2500', '2500'),
          ],
          [
            text('deepseek-flash / DeepSeek-V4.1-Flash-1214', 'deepseek-flash / DeepSeek-V4.1-Flash-1214'),
            text('高峰', 'Peak'),
            text('0.04 元', 'CNY 0.04'),
            text('2 元', 'CNY 2'),
            text('8 元', 'CNY 8'),
            text('2500', '2500'),
          ],
          [
            text('deepseek-v4-pro / DeepSeek-V4-Pro-0813', 'deepseek-v4-pro / DeepSeek-V4-Pro-0813'),
            text('空闲', 'Off-peak'),
            text('0.15 元', 'CNY 0.15'),
            text('4.5 元', 'CNY 4.5'),
            text('13.5 元', 'CNY 13.5'),
            text('500', '500'),
          ],
          [
            text('deepseek-v4-pro / DeepSeek-V4-Pro-0813', 'deepseek-v4-pro / DeepSeek-V4-Pro-0813'),
            text('高峰', 'Peak'),
            text('0.30 元', 'CNY 0.30'),
            text('9.0 元', 'CNY 9.0'),
            text('27.0 元', 'CNY 27.0'),
            text('500', '500'),
          ],
        ],
      },
      after: text(
        '峰谷条件（官方中文价格页脚注）：空闲时段价格为高峰时段价格的一半。北京时间周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00 为高峰时段；其余时段，包括周末及中国法定节假日全天，均为空闲时段。\n\n旧模型名 deepseek-v4-flash、deepseek-v4-flash-vision-exp 仍可调用，但对应模型已下线，请求由 DeepSeek-V4.1-Flash-1214 提供服务，并按 Flash 价格计费。\n\n同一官方文档站点的英文价格页 https://api-docs.deepseek.com/quick_start/pricing/ 另有美元价目表，供按美元余额结算时使用（余额接口文档列出的币种为 CNY 与 USD）。不要用即时汇率把上表换算成美元后，当作官方美元价。美元表见下一节。\n\n官网营销页 https://www.deepseek.com/platform/ 在本轮核验时仍展示另一组更低的数字（例如中文页把 Flash 输出写成 2 元/百万 tokens，并把峰谷定价写成「预计 7 月中旬开始」）。这与 2026-08-17 起已生效的官方文档价目表不一致。请以 API 文档价格页为准，不要用营销页上的数字做预算。',
        'Peak and off-peak condition (footnote on the official Chinese pricing page): the off-peak price is half the peak price. Peak hours are 9:00–12:00 and 14:00–18:00 Beijing time, Monday to Friday, excluding mainland China public holidays. Every other window, including all day on weekends and on mainland China public holidays, is off-peak.\n\nThe old model names deepseek-v4-flash and deepseek-v4-flash-vision-exp can still be called, but those models are retired. Requests are served by DeepSeek-V4.1-Flash-1214 and billed at the Flash price.\n\nThe English pricing page on the same official docs site, https://api-docs.deepseek.com/quick_start/pricing/ , has a separate US dollar rate card for accounts settled in US dollars. The balance API documents the currencies CNY and USD. Do not convert the table above with a spot exchange rate and treat the result as the official US dollar price. The US dollar table is in the next section.\n\nDuring this check, the marketing page https://www.deepseek.com/platform/ still showed a different, lower set of figures (for example, the Chinese page writes Flash output as 2 yuan per million tokens, and writes peak/off-peak pricing as “预计 7 月中旬开始”). That does not match the official docs rate card, which has been in effect since 2026-08-17. Use the API docs pricing page as the quote. Do not budget from the numbers on the marketing page.',
      ),
    },
    {
      heading: text('官方 API 价格（美元价目表）', 'Official API prices (US dollar rate card)'),
      body: text(
        '单位：USD / 百万 tokens。来源：Models & Pricing（英文）https://api-docs.deepseek.com/quick_start/pricing/ ，核验时间同为 2026-11-30 17:02 SGT。高峰时段在英文页写为：01:00–04:00 与 06:00–10:00 UTC，周一至周五，不含中国法定节假日；与中文页的北京时间窗口一致。空闲价同样是高峰价的一半。',
        'Unit: USD per million tokens. Source: Models & Pricing (English), https://api-docs.deepseek.com/quick_start/pricing/ , also checked at 2026-11-30 17:02 SGT. The English page writes peak hours as 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday, excluding mainland China public holidays. That is the same window as Beijing time on the Chinese page. The off-peak price is again half the peak price.',
      ),
      table: {
        caption: text(
          '美元官方价目表，供按美元余额结算时使用。不是上一节人民币价格的汇率换算。',
          'Official US dollar rate card, for balances settled in USD. It is not an exchange-rate conversion of the renminbi prices in the previous section.',
        ),
        numericColumns: [2, 3, 4],
        columns: [
          text('模型（API 名 / 版本）', 'Model (API name / version)'),
          text('时段', 'Window'),
          text('输入·缓存命中', 'Input, cache hit'),
          text('输入·缓存未命中', 'Input, cache miss'),
          text('输出', 'Output'),
        ],
        rows: [
          [
            text('deepseek-flash / DeepSeek-V4.1-Flash-1214', 'deepseek-flash / DeepSeek-V4.1-Flash-1214'),
            text('空闲（off-peak）', 'Off-peak'),
            text('$0.003', '$0.003'),
            text('$0.15', '$0.15'),
            text('$0.60', '$0.60'),
          ],
          [
            text('deepseek-flash / DeepSeek-V4.1-Flash-1214', 'deepseek-flash / DeepSeek-V4.1-Flash-1214'),
            text('高峰（peak）', 'Peak'),
            text('$0.006', '$0.006'),
            text('$0.30', '$0.30'),
            text('$1.20', '$1.20'),
          ],
          [
            text('deepseek-v4-pro / DeepSeek-V4-Pro-0813', 'deepseek-v4-pro / DeepSeek-V4-Pro-0813'),
            text('空闲（off-peak）', 'Off-peak'),
            text('$0.022', '$0.022'),
            text('$0.66', '$0.66'),
            text('$1.98', '$1.98'),
          ],
          [
            text('deepseek-v4-pro / DeepSeek-V4-Pro-0813', 'deepseek-v4-pro / DeepSeek-V4-Pro-0813'),
            text('高峰（peak）', 'Peak'),
            text('$0.044', '$0.044'),
            text('$1.32', '$1.32'),
            text('$3.96', '$3.96'),
          ],
        ],
      },
    },
    {
      heading: text('官方对话产品：不是包月会员', 'The official chat product is not a monthly membership'),
      body: text(
        '2026-08-13，官方更新说明《DeepSeek-V4-Pro 正式版上线》写明：正式版已同步在 App、网页端和 API 上线；用户可以通过 App 或网页端选择「专家模式」使用 V4 Pro 正式版，API 模型名仍为 deepseek-v4-pro。同一篇说明里的价格调整，针对的是 API 峰谷定价，生效时间为北京时间 2026-08-17 0 时，并没有宣布一项聊天会员。\n\n2026-10-17 的更新还写明：官方网页端与 App 的模型已同步到 DeepSeek-V4.1-Flash-1017。2026-12-14 已再升级到 1214。下载页在本轮核验时仍然把官方客户端写成可免费使用。综合这些公开页面，当前更准确的说法是：\n\n没有在官方价格页或帮助中心看到「DeepSeek Plus / 会员 / 包月套餐」这类面向聊天用户的商品。\n\n「Pro」在官方文档里首先是模型名 deepseek-v4-pro / DeepSeek-V4-Pro-0813，不是订阅档的名字。\n\n若有人按月向你出售「DeepSeek 官方会员」，这与本轮能核验到的官方商品目录不符；钱不会按照官方 API 充值规则进入开放平台余额。\n\n官方桌面端 DeepSeek Harness 已在下载页提供 macOS（Apple 芯片、macOS 13+）与 Windows 下载，页面没有列出售价或订阅档。Harness 是否需要使用开放平台 API 余额、是否另有桌面端付费项，本轮未核验。',
        'The official update “DeepSeek-V4-Pro 正式版上线” on 2026-08-13 says the release is available on the app, the website, and the API. Users can select Expert mode in the app or on the web to use the V4 Pro release, and the API model name remains deepseek-v4-pro. The price change in that same note is the API peak/off-peak schedule, effective 00:00 Beijing time on 2026-08-17. It does not announce a chat membership.\n\nThe 2026-10-17 update also says the official website and app models were updated to DeepSeek-V4.1-Flash-1017. On 2026-12-14 they were upgraded again to 1214. At the time of this check, the download page still described the official client as free to use. Read together, the more accurate statement is:\n\nThe official pricing page and help center do not show a chat product named “DeepSeek Plus”, a membership, or a monthly plan.\n\nIn the official docs, “Pro” is first the model name deepseek-v4-pro / DeepSeek-V4-Pro-0813, not the name of a subscription tier.\n\nIf someone sells you a monthly “official DeepSeek membership”, that does not match the official catalog this round could verify. The payment does not enter the platform balance under the official API top-up rules.\n\nThe official desktop app DeepSeek Harness is offered on the download page for macOS (Apple silicon, macOS 13+) and Windows. The page lists no sale price and no subscription tier. Whether Harness draws on the platform API balance, and whether the desktop app has a separate paid item, was not checked in this round.',
      ),
    },
    {
      heading: text('官方 API 怎么扣费', 'How the official API is billed'),
      body: text(
        '开放平台是预付费，不是包月自动续费。费用从充值余额或赠送余额中扣减；官方价格页写明：当两种余额同时存在时，优先扣减赠送余额。余额不足时，错误码文档列出 HTTP 402，「账号余额不足」，并指向充值页。\n\n帮助中心「余额是否会过期」的原文是：「您的充值余额永久有效，不会过期。」该条只覆盖充值余额。赠送余额是否另有有效期，官方价格页提到赠送余额，但本轮未在帮助中心或价格页读到截止日期，标记为未核验。\n\n帮助中心「如何充值」写明：完成实名认证后，可在开放平台充值页使用支付宝或微信在线充值；对公汇款仅支持企业用户，暂时只对 +86 手机号注册用户开放。未消费金额支持退款，具体路径见帮助中心「是否可以退款」。扩容并发不另加套餐费：帮助中心与限速文档都写明，若需更高并发可提交账号扩容申请工单，「扩容并不增加额外的费用」。\n\nToken 是计费单元。官方《Token 用量计算》给出的粗算是：1 个英文字符约 0.3 个 token，1 个中文字符约 0.6 个 token；但分词因模型而异，实际扣费以接口返回的 usage 为准。\n\n模型调用费用 = token 消耗量 × 对应单价。制定预算时要同时看：模型版本、缓存命中还是未命中、输出量、请求落在高峰还是空闲，以及是否另产生 Search/Fetch、文件解析或语音费用。',
        'The platform is prepaid. It is not a monthly auto-renewing subscription. Charges are deducted from the topped-up balance or the granted balance. The official pricing page says that when both balances exist, the granted balance is deducted first. When the balance is insufficient, the error-code docs list HTTP 402, 「账号余额不足」, and point to the top-up page.\n\nThe help-center entry “余额是否会过期” says: 「您的充值余额永久有效，不会过期。」 That sentence covers only the topped-up balance. The official pricing page mentions a granted balance, but this round did not find an expiry date for it in the help center or on the pricing page. That point is unverified.\n\nThe help-center entry “如何充值” says that after identity verification, the platform top-up page accepts Alipay or WeChat online top-up. Corporate transfer is available only to enterprise users, and for now only to accounts registered with a +86 phone number. Unspent amounts can be refunded; the path is the help-center entry “是否可以退款”. Raising concurrency does not add a plan fee. The help center and the rate-limit docs both say that a higher concurrency limit can be requested by ticket, and 「扩容并不增加额外的费用」.\n\nThe token is the billing unit. The official Token Usage page gives a rough estimate: about 0.3 token per English character and about 0.6 token per Chinese character. Tokenization differs by model. The actual charge follows the usage object returned by the API.\n\nModel call cost = tokens consumed × the matching unit price. A budget has to look at the model version, cache hit or miss, output volume, whether the request lands in peak or off-peak, and any separate Search/Fetch, file-parsing, or speech charge.',
      ),
    },
    {
      heading: text('用量示例（演算，不是官方套餐额度）', 'Usage examples (arithmetic, not an official plan allowance)'),
      body: text(
        '下面只用来演示怎么代入官方单价，不是对「典型用户一个月要花多少钱」的预测，也不是官方赠送额度。\n\n假设有一批全部按缓存未命中计费的文本请求，合计输入 100 万 tokens、输出 25 万 tokens，模型为 deepseek-flash（DeepSeek-V4.1-Flash-1214），不含工具费、重试和语音/文件接口。\n\n空闲时段：输入 1 × 1 元 + 输出 0.25 × 4 元 = 2 元。\n\n高峰时段：输入 1 × 2 元 + 输出 0.25 × 8 元 = 4 元。\n\n同样用量、改用 deepseek-v4-pro（DeepSeek-V4-Pro-0813）：\n\n空闲时段：输入 1 × 4.5 元 + 输出 0.25 × 13.5 元 = 7.875 元。\n\n高峰时段：输入 1 × 9.0 元 + 输出 0.25 × 27.0 元 = 15.75 元。\n\n如果上述 100 万输入里有 50 万命中缓存、50 万未命中，其余假设不变，则 deepseek-flash 在空闲时段为 0.5 × 0.02 + 0.5 × 1 + 0.25 × 4 = 1.51 元。缓存命中比例必须来自实际 usage，不能用这个假设去推测自己的账单。',
        'The figures below only show how to apply the official unit prices. They are not a forecast of what a typical user spends in a month, and they are not an official granted allowance.\n\nAssume a batch of text requests billed entirely as cache misses, totaling 1 million input tokens and 250,000 output tokens, on deepseek-flash (DeepSeek-V4.1-Flash-1214), with no tool fees, retries, or speech/file APIs.\n\nOff-peak: input 1 × CNY 1 + output 0.25 × CNY 4 = CNY 2.\n\nPeak: input 1 × CNY 2 + output 0.25 × CNY 8 = CNY 4.\n\nThe same volume on deepseek-v4-pro (DeepSeek-V4-Pro-0813):\n\nOff-peak: input 1 × CNY 4.5 + output 0.25 × CNY 13.5 = CNY 7.875.\n\nPeak: input 1 × CNY 9.0 + output 0.25 × CNY 27.0 = CNY 15.75.\n\nIf 500,000 of that 1 million input tokens are cache hits and 500,000 are misses, with the other assumptions unchanged, deepseek-flash off-peak is 0.5 × 0.02 + 0.5 × 1 + 0.25 × 4 = CNY 1.51. The cache-hit share has to come from actual usage. This assumption cannot be used to infer your own bill.',
      ),
    },
    {
      heading: text('容易忽略的费用：搜索、文件与语音', 'Easy-to-miss charges: search, files, and speech'),
      body: text(
        '这些项目同样来自官方价格页，核验时间 2026-11-30 17:02 SGT。中文页为人民币，英文页为美元。',
        'These items also come from the official pricing pages, checked at 2026-11-30 17:02 SGT. The Chinese page is renminbi. The English page is US dollars.',
      ),
      table: {
        numericColumns: [],
        columns: [
          text('项目', 'Item'),
          text('计费单位', 'Billing unit'),
          text('中文官方价', 'Official Chinese price'),
          text('英文官方价', 'Official English price'),
          text('计费条件', 'Billing condition'),
        ],
        rows: [
          [
            text('Search API（文字）', 'Search API (text)'),
            text('每 1,000 次成功请求', 'Per 1,000 successful requests'),
            text('5 元', 'CNY 5'),
            text('$0.75', '$0.75'),
            text(
              '独立调用按次计费，不按 token 或返回条数。见下方成功请求定义。',
              'A direct call is billed per request, not per token or per result count. See the successful-request definition below.',
            ),
          ],
          [
            text('Fetch API', 'Fetch API'),
            text('每 1,000 次成功请求', 'Per 1,000 successful requests'),
            text('5 元', 'CNY 5'),
            text('$0.75', '$0.75'),
            text('同上。', 'Same as above.'),
          ],
          [
            text('文件解析、OCR API', 'File parsing and OCR API'),
            text('每 1,000 页', 'Per 1,000 pages'),
            text('1.5 元', 'CNY 1.5'),
            text('$0.225', '$0.225'),
            text('官方价格页按页计价。', 'The official pricing page prices this per page.'),
          ],
          [
            text('语音合成 TTS', 'Speech synthesis (TTS)'),
            text('每 10,000 字符', 'Per 10,000 characters'),
            text('刊例价 3 元，限时折扣价 1.5 元（5 折）', 'List price CNY 3; limited-time discount CNY 1.5 (50% off)'),
            text('刊例价 $0.45，限时折扣价 $0.225', 'List price $0.45; limited-time discount $0.225'),
            text(
              '官方写「限时折扣」，本轮未读到截止日期。',
              'The official page says this is a limited-time discount. This round did not find an end date.',
            ),
          ],
          [
            text('语音识别 ASR', 'Speech recognition (ASR)'),
            text('每小时音频', 'Per hour of audio'),
            text('刊例价 0.78 元，限时折扣价 0.39 元（5 折）', 'List price CNY 0.78; limited-time discount CNY 0.39 (50% off)'),
            text('刊例价 $0.116，限时折扣价 $0.058', 'List price $0.116; limited-time discount $0.058'),
            text('同上，截止日期未核到。', 'Same as above. The end date was not found.'),
          ],
        ],
      },
      after: text(
        'Search 与 Fetch 的成功请求定义，见官方《网页搜索与抓取》：独立请求只有返回 HTTP 200 且产生结果时才计费（Search 的 results 必须非空，Fetch 必须返回网页正文）；失败、无结果或超时不计费。count 只影响返回条数，不改变单次请求价格。\n\n自北京时间 2026-11-18 12:00 起，调用模型时由服务端工具触发的搜索和网页抓取，工具调用本身不再另计费；工具返回内容会进入模型上下文，按模型 token 计费。官方价格页与搜索指南列出的服务端工具包括：联网工具、Anthropic API / Responses API 的 web_search、Claude Code 的 Web Search，以及 DeepSeek Harness 中「网页搜索提供方」设为「DeepSeek 服务端搜索」或「自动」（默认）时的搜索。客户端直接调用 Search/Fetch API 仍按次计费，例如 Harness 中该选项设为「DeepSeek Search API」，以及 Codex Alpha Search。\n\nTTS、ASR 的限时 5 折在官方价格页仍有列出，但没有写停止日期。发布或引用折扣价时，必须再打开价格页确认折扣是否还在，不能把 2026-11-30 的折扣当作长期刊例价。',
        'The successful-request definition for Search and Fetch is in the official web search and fetch guide. A direct request is billed only when it returns HTTP 200 and produces a result (Search results must be non-empty; Fetch must return page text). Failures, empty results, and timeouts are not billed. count only changes how many results are returned. It does not change the price of one request.\n\nFrom 12:00 Beijing time on 2026-11-18, search and page fetches triggered by server-side tools during a model call are no longer charged as a separate tool call. Content returned by the tool enters the model context and is billed as model tokens. The official pricing page and search guide list these server-side tools: the networking tool, web_search on the Anthropic API / Responses API, Web Search in Claude Code, and search in DeepSeek Harness when “网页搜索提供方” is set to “DeepSeek 服务端搜索” or “自动” (the default). A client that calls the Search/Fetch API directly is still billed per request, including Harness with that option set to “DeepSeek Search API”, and Codex Alpha Search.\n\nThe limited-time 50% prices for TTS and ASR are still listed on the official pricing page, with no end date written down. Before publishing or quoting the discount, open the pricing page again and confirm the discount is still there. Do not treat the 2026-11-30 discount as the long-term list price.',
      ),
    },
    {
      heading: text('站内相关页面', 'Related pages on this site'),
      body: text(
        '本站供应商页把 DeepSeek 官方记为没有订阅套餐，并跟踪官方与其他渠道的 API 单价。模型与比较页则可能列出第三方渠道中包含该模型的订阅，那些套餐的收款方是相应渠道，不是 DeepSeek 官方会员。本文不转写这些第三方月费。\n\n延伸阅读列出这些入口：DeepSeek 供应商页、DeepSeek V4 Pro 订阅套餐对比、DeepSeek V4.1 Flash 订阅套餐对比、DeepSeek V4 Pro 模型页、DeepSeek V4.1 Flash 模型页、语音页 deepseek-tts 与 deepseek-asr，以及指南目录。比较页适合从本指南继续看渠道对照。\n\n比较页或模型页上的渠道表是站内跟踪快照，核验日期以各表自己标注的为准。那些表格若按输入单价排序，也不代表总成本一定更低；输出、缓存、时段、工具费和该渠道自己的额度规则都可能改变账单。购买前请打开该渠道的官方定价页复核。',
        'The provider page on this site records official DeepSeek as having no subscription plan, and it tracks official and other-channel API unit prices. Model and comparison pages may list subscriptions on third-party channels that include the model. The merchant for those plans is the channel, not a DeepSeek official membership. This article does not copy those third-party monthly prices.\n\nFurther reading lists the DeepSeek provider page, the DeepSeek V4 Pro subscription comparison, the DeepSeek V4.1 Flash subscription comparison, the DeepSeek V4 Pro model page, the DeepSeek V4.1 Flash model page, the deepseek-tts and deepseek-asr voice pages, and the guides index. The comparison pages are the place to continue from this guide into channel comparisons.\n\nChannel tables on comparison or model pages are on-site tracking snapshots. Use the verification date printed on each table. A table sorted by input rate still does not mean the total cost is lower. Output, cache, time of day, tool fees, and that channel’s own allowance rules can all change the bill. Before buying, open that channel’s official pricing page and check again.',
      ),
    },
  ],
  usageNotes: [
    text(
      '先确认自己要的是官方对话、官方 API，还是某个第三方订阅，再决定要不要充值或付月费。',
      'Decide whether you want official chat, the official API, or a third-party subscription before topping up or paying a monthly fee.',
    ),
    text(
      '用官方价格页上的模型版本、币种和峰谷条件计算，不要混用中文页与英文页，也不要套用官网营销页上的过期数字。',
      'Calculate with the model version, currency, and peak or off-peak condition on the official pricing page. Do not mix the Chinese and English pages, and do not reuse stale numbers from the marketing page.',
    ),
    text(
      '按自己的输入/输出比例、缓存命中情况和实际所在时段重算；示例用量只用于演示公式。',
      'Recalculate with your own input/output mix, cache-hit rate, and the window you actually use. The example volumes only demonstrate the formula.',
    ),
    text(
      '涉及 Search/Fetch 时，先分清是服务端工具还是客户端直接调用。',
      'For Search/Fetch, first separate a server-side tool from a direct client call.',
    ),
    text(
      '发布或付款前，重新打开文末官方来源核对。',
      'Before publishing or paying, open the official sources at the end of this page and check again.',
    ),
  ],
  faqs: [
    {
      question: text('DeepSeek 有官方会员或包月套餐吗？', 'Does DeepSeek have an official membership or monthly plan?'),
      answer: text(
        '本轮在官方 API 价格页、帮助中心和现行下载页，都没有看到面向聊天用户的会员、包月或 Plus/Pro 套餐。官方帮助中心「是否有限速更高的套餐」的原文是：「目前我们实行统一的 API 收费标准，暂无分级套餐。」这句话说的是 API 计费，不是聊天会员目录；但帮助中心也没有另设聊天套餐条目。现行下载页把官方助手写成可免费使用。若官方之后上线新的付费档，应以当时的官方页面为准。',
        'This round did not find a membership, monthly plan, or Plus/Pro plan for chat users on the official API pricing page, in the help center, or on the current download page. The help-center question “是否有限速更高的套餐” is answered: 「目前我们实行统一的 API 收费标准，暂无分级套餐。」 That sentence is about API billing, not a catalog of chat memberships. The help center also has no separate chat-plan entry. The current download page describes the official assistant as free to use. If an official paid tier appears later, use the official page from that time.',
      ),
    },
    {
      question: text('DeepSeek Pro 或专家模式是付费档吗？', 'Is DeepSeek Pro or Expert mode a paid tier?'),
      answer: text(
        '不是本轮能核验到的付费档名称。官方 2026-08-13 更新说明把 V4 Pro 正式版放到 App 和网页的「专家模式」，API 侧对应模型名 deepseek-v4-pro（版本 DeepSeek-V4-Pro-0813）。在 API 里调用该模型会按上一节的 Pro 单价扣费，这与「开通一项名为 Pro 的聊天会员」不是同一件事。',
        'It is not the name of a paid tier that this round could verify. The official update on 2026-08-13 places the V4 Pro release in Expert mode in the app and on the web. On the API, the model name is deepseek-v4-pro (version DeepSeek-V4-Pro-0813). Calling that model on the API is billed at the Pro unit prices above. That is not the same thing as opening a chat membership named Pro.',
      ),
    },
    {
      question: text('在网页或 App 里聊天，会扣除开放平台 API 余额吗？', 'Does chatting on the website or in the app deduct the platform API balance?'),
      answer: text(
        '官方下载页将对话产品写成可免费使用；开放平台的充值、余额和 402 错误，出现在 API 文档与帮助中心里。本轮没有在官方文档中读到「网页/App 对话会扣 API 余额」的说明，也没有登录用户账单做核对，因此不把「绝对不会扣」写成已核实结论。若要确认自己的账户，请以开放平台账单为准。',
        'The official download page describes the chat product as free to use. Platform top-up, balance, and the 402 error appear in the API docs and the help center. This round did not find an official-doc sentence saying that web or app chat deducts the API balance, and no signed-in user bill was checked. “It will never deduct” is therefore not written here as a verified conclusion. To check your own account, use the platform bill.',
      ),
    },
    {
      question: text('中文价格和美元价格可以按汇率互算吗？', 'Can the Chinese prices and the US dollar prices be converted with an exchange rate?'),
      answer: text(
        '不可以把自行换算的结果当作官方价。官方分别公布了人民币价目表和美元价目表，余额接口也区分 CNY 与 USD。比较或做预算时，应使用与账户结算币种对应的那一张官方表。',
        'A figure you convert yourself is not the official price. The official site publishes a renminbi rate card and a US dollar rate card separately, and the balance API distinguishes CNY from USD. For a comparison or a budget, use the official table that matches the account’s settlement currency.',
      ),
    },
    {
      question: text('输入单价更低，账单就一定更少吗？', 'Does a lower input rate mean the bill is always smaller?'),
      answer: text(
        '不一定。输出单价明显高于同类输入价，高峰与空闲差一倍，缓存命中与未命中也不是同一档。还要加上可能产生的 Search/Fetch、文件解析或语音费用。必须按实际 usage 分段计算。',
        'Not necessarily. The output rate is clearly higher than the matching input rate, peak is double off-peak, and a cache hit is not the same rate as a cache miss. Search/Fetch, file parsing, or speech charges may also apply. Split the calculation by the actual usage.',
      ),
    },
    {
      question: text('充值之后可以不限量调用吗？', 'Does a top-up allow unlimited calls?'),
      answer: text(
        '不能。官方按账号限制并发：deepseek-flash 为 2500，deepseek-v4-pro 为 500；超出返回 HTTP 429。Search 与 Fetch 另有按账号计算的 QPS 限制（分别为 100 与 25），与模型并发相互独立。更高并发需要按官方说明提交扩容工单，官方写明扩容不增加额外费用，但并不是取消限速。',
        'No. The official concurrency limits are per account: 2500 for deepseek-flash and 500 for deepseek-v4-pro. Above that, the API returns HTTP 429. Search and Fetch have separate per-account QPS limits (100 and 25), independent of model concurrency. A higher concurrency limit requires the official expansion ticket. The official text says expansion adds no extra fee. It does not remove the rate limit.',
      ),
    },
    {
      question: text('出现「DeepSeek 会员」售卖或要求私下转账，该怎么看？', 'What about a “DeepSeek membership” for sale, or a request for a private transfer?'),
      answer: text(
        '2025-02-06 的官方说明要求认准官网 www.deepseek.com，以及开发者为「杭州深度求索人工智能基础技术研究有限公司」的官方 App；并写明除官方用户交流微信群外，未在国内其他平台设立群组，「一切声称与 DeepSeek 官方群组有关的收费行为均系假冒」。该声明同时列出当时仅有的官方社交账号。本轮仍建议只通过官网、官方 App 与开放平台充值页付款，并核对官方帮助中心的充值路径。第三方若销售包含 DeepSeek 模型的自己的订阅，应视为该渠道的产品，按该渠道条款核验，不要把它写成 DeepSeek 官方会员。',
        'The official note of 2025-02-06 says to use the site www.deepseek.com and the official app whose developer is 「杭州深度求索人工智能基础技术研究有限公司」. It also says that, aside from the official user WeChat group, no groups were set up on other domestic platforms, and 「一切声称与 DeepSeek 官方群组有关的收费行为均系假冒」. That note lists the only official social accounts at the time. This round still recommends paying only through the official site, the official app, and the platform top-up page, and checking the top-up path in the official help center. If a third party sells its own subscription that includes a DeepSeek model, treat it as that channel’s product and check it under that channel’s terms. Do not describe it as a DeepSeek official membership.',
      ),
    },
  ],
  sourcesTitle: text('官方来源与核对日期', 'Official sources and review date'),
  sourcesNote: text(
    '本文计费规则与产品口径核验日期：2026-11-30 17:02 SGT（UTC+8）。各页如另有 Last-Modified，已在正文注明。价格可能调整，DeepSeek 保留改价权利；付款或发布前请再打开原页。',
    'Billing rules and product wording were checked at 2026-11-30 17:02 SGT (UTC+8). Where a page has a separate Last-Modified time, it is noted in the article. Prices can change, and DeepSeek reserves the right to change them. Before paying or publishing, open the original page again.',
  ),
  sources: [
    { label: text('模型与价格（中文官方价目表）', 'Models & Pricing (official Chinese rate card)'), url: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/' },
    { label: text('Models & Pricing（英文官方价目表）', 'Models & Pricing (official English rate card)'), url: 'https://api-docs.deepseek.com/quick_start/pricing/' },
    { label: text('网页搜索与抓取（含 Search/Fetch 计费规则）', 'Web search and fetch (including Search/Fetch billing)'), url: 'https://api-docs.deepseek.com/zh-cn/guides/search/' },
    { label: text('Token 用量计算', 'Token usage'), url: 'https://api-docs.deepseek.com/zh-cn/quick_start/token_usage/' },
    { label: text('限速与隔离', 'Rate limits'), url: 'https://api-docs.deepseek.com/zh-cn/quick_start/rate_limit/' },
    { label: text('错误码（含 402 余额不足）', 'Error codes (including 402 insufficient balance)'), url: 'https://api-docs.deepseek.com/zh-cn/quick_start/error_codes/' },
    { label: text('查询余额', 'Get user balance'), url: 'https://api-docs.deepseek.com/zh-cn/api/get-user-balance/' },
    { label: text('DeepSeek-V4-Pro 正式版上线（2026-08-13，专家模式说明与 API 峰谷定价生效时间）', 'DeepSeek-V4-Pro release note (2026-08-13, Expert mode and the API peak/off-peak effective time)'), url: 'https://api-docs.deepseek.com/zh-cn/news/news260813/' },
    { label: text('更新日志（含 2026-12-14 的 V4.1-Flash-1214 条目与 2026-10-17 的 V4.1-Flash-1017 历史条目）', 'Changelog (including the 2026-12-14 V4.1-Flash-1214 entry and the historical 2026-10-17 V4.1-Flash-1017 entry)'), url: 'https://api-docs.deepseek.com/zh-cn/updates/' },
    { label: text('官方帮助中心「是否有限速更高的套餐」', 'Official help center: higher rate-limit plans'), url: 'https://static.deepseek.com/faq/index.html?lang=zh#rate-limits' },
    { label: text('官方帮助中心「如何充值」「余额是否会过期」等', 'Official help center: top-up, balance expiry, and related entries'), url: 'https://static.deepseek.com/faq/index.html?lang=zh' },
    { label: text('DeepSeek 下载页（中文）', 'DeepSeek download page (Chinese)'), url: 'https://www.deepseek.com/download/' },
    { label: text('DeepSeek 下载页（英文）', 'DeepSeek download page (English)'), url: 'https://www.deepseek.com/en/download/' },
    { label: text('官网营销向 API 平台页（本轮核验时与文档价不一致，勿作报价依据）', 'Marketing API platform page (disagreed with the docs rate card in this check; do not use it as the quote)'), url: 'https://www.deepseek.com/platform/' },
    { label: text('2025-02-06 官方说明（微信公众号 DeepSeek）', 'Official note of 2025-02-06 (DeepSeek WeChat account)'), url: 'https://mp.weixin.qq.com/s/u5coDiS5lXKjENlu1ghcoQ' },
    { label: text('2025-01-15 英文产品稿 Introducing DeepSeek App（历史发布，当时写明无广告、无内购）', '2025-01-15 English product post Introducing DeepSeek App (historical; it said no ads and no in-app purchases at the time)'), url: 'https://www.deepseek.com/en/news/deepseek-app/' },
    { label: text('Vercel Token Pass 档位更新日志（2026-12-18 发布，2026-12-19 核对）', 'Vercel Token Pass tier update changelog (published 2026-12-18, checked 2026-12-19)'), url: 'https://vercel.com/changelog/token-pass-now-starts-at-5-for-up-to-100-in-tokens' },
    { label: text('Vercel AI Gateway Token Pass 官方文档（2026-12-19 核对）', 'Vercel AI Gateway Token Pass docs (checked 2026-12-19)'), url: 'https://vercel.com/docs/ai-gateway/token-pass' },
  ],
  relatedLinks: [
    {
      label: text('DeepSeek API 价格与模型费用', 'DeepSeek provider: API prices and models'),
      url: text('/zh/providers/deepseek', '/en/providers/deepseek'),
    },
    {
      label: text('DeepSeek V4 Pro 订阅套餐对比', 'DeepSeek V4 Pro subscription comparison'),
      url: text('/zh/compare/plans/deepseek-v4-pro', '/en/compare/plans/deepseek-v4-pro'),
    },
    {
      label: text('DeepSeek V4.1 Flash 订阅套餐对比', 'DeepSeek V4.1 Flash subscription comparison'),
      url: text('/zh/compare/plans/deepseek-v4.1-flash', '/en/compare/plans/deepseek-v4.1-flash'),
    },
    {
      label: text('DeepSeek V4 Pro 价格与 API 费用', 'DeepSeek V4 Pro model prices'),
      url: text('/zh/models/deepseek-v4-pro', '/en/models/deepseek-v4-pro'),
    },
    {
      label: text('DeepSeek V4.1 Flash 价格与渠道对照', 'DeepSeek V4.1 Flash model and channel prices'),
      url: text('/zh/models/deepseek-v4.1-flash', '/en/models/deepseek-v4.1-flash'),
    },
    {
      label: text('DeepSeek TTS 语音模型', 'DeepSeek TTS voice model'),
      url: text('/zh/voice-models/deepseek-tts', '/en/voice-models/deepseek-tts'),
    },
    {
      label: text('DeepSeek ASR 语音模型', 'DeepSeek ASR voice model'),
      url: text('/zh/voice-models/deepseek-asr', '/en/voice-models/deepseek-asr'),
    },
    {
      label: text('指南目录', 'Guides index'),
      url: text('/zh/guides', '/en/guides'),
    },
  ],
};
