/** Official OpenAI Help Center note on merging Chat and Work and shared usage pools, checked 2026-12-18.
 * Explanatory copy only: never alters stored plan features or displayed prices.
 */
export const OPENAI_CHAT_WORK_MERGE_VERIFIED = '2026-12-18';

export const OPENAI_CHAT_WORK_MERGE_NOTE = {
  heading: {
    en: 'Chat / Work merge and shared usage pool',
    zh: 'Chat / Work 合并与共享配额池说明',
  },
  body: {
    en: 'OpenAI removed the separate Chat and Work tabs and merged Work capabilities into the main conversation (available on Pro and Business, in beta for Enterprise, and rolling out to Plus; the Codex desktop app remains separate).',
    zh: 'OpenAI 取消独立的 Chat / Work 标签页，将 Work 能力并入主对话（Pro、Business 已可用，Enterprise 为 beta，正向 Plus 推送；Codex 桌面端仍独立）。',
  },
  points: {
    en: [
      'Text conversations on Instant are unlimited (subject to abuse guardrails) and do not count toward usage limits, including web search, questions on uploaded files, and Python.',
      'Higher reasoning tiers/advanced models, Voice, image generation, and Codex activity count toward a shared usage pool (ChatGPT and Codex share usage limits across Pro, selected Business Standard/Premium seats, and Plus accounts with shared usage).',
    ],
    zh: [
      'Instant 上的文本对话无限量（受防滥用规则约束）且不计入用量配额（含联网搜索、上传文件提问、Python）。',
      '更高推理档/高阶模型、Voice、生图及 Codex 活动计入共享配额池（Pro、部分 Business Standard/Premium 席位及共享用量的 Plus 账户中，ChatGPT 与 Codex 共用配额）。',
    ],
  },
  verifiedAtLabel: {
    en: 'Last verified',
    zh: '核验日期',
  },
} as const;

export const OPENAI_CHAT_WORK_MERGE_SOURCES = [
  {
    label: {
      en: 'OpenAI Help Center: Bringing Chat and Work together in ChatGPT',
      zh: 'OpenAI 帮助中心：Bringing Chat and Work together in ChatGPT',
    },
    url: 'https://help.openai.com/en/articles/20001733-bringing-chat-and-work-together-in-chatgpt',
  },
] as const;
