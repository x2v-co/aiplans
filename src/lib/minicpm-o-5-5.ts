import type { AiCatalogItem } from './ai-vertical-catalog';

const REPOSITORY = 'https://github.com/OpenBMB/MiniCPM-o';
const DOCUMENTATION_ZH = 'https://github.com/OpenBMB/MiniCPM-o/blob/main/docs/minicpm_o5dot5_zh.md';
const API_GUIDE = 'https://platform.modelbest.cn/console/docs/api/o5_5';
const VERIFIED = '2026-12-23';

const NOTES_EN = [
  "ModelBest (面壁智能) and Tsinghua NLP officially released the MiniCPM-o 5.5 API on 2026-12-23, describing it as the world's first native full-duplex omni-modal agent model.",
  '• Architecture: 35B-A3B MoE; listens, watches and speaks while thinking and acting.',
  '• Interaction: OmniAgent-Flow enables full-duplex native tool calling; DuFlex supports customizable interaction.',
  '• On-device acceleration: LES 2.0 reduces memory use from 42.4 GiB to 7.58 GiB.',
  '• Official benchmark claims: OmniDuplexBench 75.1; FDB v1.5 average 88.3.',
  '• Release status: Model weights are not yet released on Hugging Face or ModelScope as of 2026-12-23; inference and fine-tuning code are pending.',
  '• Access and pricing: Available through the official playground and API on platform.modelbest.cn. Official API unit pricing is not published as of 2026-12-23.',
  '• Verification: Official sources checked 2026-12-23.',
].join('\n');

const DESCRIPTION_ZH = [
  '面壁智能（ModelBest）与清华大学自然语言处理实验室（Tsinghua NLP）于 2026-12-23 正式发布 MiniCPM-o 5.5 API，官方将其描述为全球首个原生全双工全模态智能体模型。',
  '• 模型架构：采用 35B-A3B MoE 架构，能够边听边看边说，边思考边行动。',
  '• 交互能力：OmniAgent-Flow 支持全双工原生工具调用，DuFlex 支持按场景定制交互方式。',
  '• 端侧加速：LES 2.0 将内存占用从 42.4 GiB 降至 7.58 GiB。',
  '• 官方评测数据：OmniDuplexBench 得分为 75.1，FDB v1.5 平均分为 88.3。',
  '• 发布状态：截至 2026-12-23，模型权重尚未发布，Hugging Face 与 ModelScope 均未开放下载；推理与微调代码仍待发布。',
  '• 使用与定价：可通过 platform.modelbest.cn 官方体验平台和 API 使用；截至 2026-12-23，官方 API 单价未公布。',
  '• 核验日期：官方来源核验于 2026-12-23。',
].join('\n');

export const MINICPM_O_5_5: AiCatalogItem = {
  slug: 'minicpm-o-5-5',
  name: 'MiniCPM-o 5.5',
  provider: 'ModelBest',
  providerSlug: 'modelbest',
  kind: 'voice-model',
  modelCategory: 'speech',
  status: 'available',
  releasedAt: VERIFIED,
  priceStatus: 'undisclosed',
  pricingConfidence: 'unknown',
  pricing: 'Official API pricing not published (checked 2026-12-23)',
  unit: 'undisclosed',
  pricingUnit: 'undisclosed',
  access: ['api'],
  inputModalities: ['audio', 'video', 'image', 'text'],
  outputModalities: ['audio', 'text'],
  realtime: true,
  capabilities: ['full-duplex omni-modal interaction', 'native tool calling', 'speech-to-speech', 'realtime video understanding'],
  bestFor: 'A native full-duplex omni-modal agent that listens, watches and speaks while thinking and acting, using a 35B-A3B MoE architecture.',
  notes: NOTES_EN,
  descriptionZh: DESCRIPTION_ZH,
  url: REPOSITORY,
  sourceUrls: [
    { label: 'MiniCPM-o repository (release notes)', url: REPOSITORY, publisher: 'OpenBMB / ModelBest' },
    { label: 'MiniCPM-o 5.5 documentation (ZH)', url: DOCUMENTATION_ZH, publisher: 'OpenBMB / ModelBest' },
    { label: 'ModelBest API guide for MiniCPM-o 5.5', url: API_GUIDE, publisher: 'ModelBest' },
  ],
  lastVerified: VERIFIED,
  verifiedAt: VERIFIED,
};
