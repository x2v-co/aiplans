export type QuotaTextSourceKind = 'quota' | 'pricing';

export type QuotaTextSource = {
  id: string; name: string; url: string;
  /** Default 'quota' keeps quota-related lines; 'pricing' also keeps price, credit, and bare numeric lines. */
  kind?: QuotaTextSourceKind;
  /** Fetch with headless Chromium and extract rendered document.body.innerText instead of static HTML. */
  render?: boolean;
  /** Vertical provider slug, when tracking a vertical-catalog provider. */
  provider?: string;
  /** Disabled sources are listed for review but never fetched. Always give a reason. */
  enabled?: boolean; disabledReason?: string;
};

// Official sources only. These pages are evidence for review, never quota seeds.
// Client-rendered pages may return no quota text: the monitor warns and skips them.
// chatgpt-plans / grok-plans returned HTTP 403 from prod on 2026-10-15 with the bot UA; the
// monitor now sends browser-like headers. If they still 403 from prod, set enabled:false with a reason.
export const QUOTA_TEXT_SOURCES: readonly QuotaTextSource[] = [
  { id: 'claude-plans', name: 'Claude plans', url: 'https://claude.com/pricing' },
  { id: 'claude-usage', name: 'Claude usage help', url: 'https://support.claude.com/en/articles/9797557-usage-limit-best-practices' },
  { id: 'chatgpt-plans', name: 'ChatGPT plans', url: 'https://chatgpt.com/pricing/' },
  { id: 'codex-plans', name: 'Codex pricing and usage', url: 'https://developers.openai.com/codex/pricing/' },
  { id: 'cursor-plans', name: 'Cursor pricing', url: 'https://cursor.com/pricing' },
  { id: 'copilot-plans', name: 'GitHub Copilot plans', url: 'https://github.com/features/copilot/plans' },
  { id: 'opencode-go', name: 'OpenCode Go plans', url: 'https://opencode.ai/docs/go/' },
  { id: 'google-ai-plans', name: 'Gemini / Google AI plans', url: 'https://one.google.com/about/google-ai-plans/' },
  { id: 'grok-plans', name: 'Grok / SuperGrok plans', url: 'https://grok.com/plans',
    enabled: false, disabledReason: 'HTTP 403 from prod (2026-10-15) and client-rendered: static HTML has no quota text. Needs a rendered fetch or another official source.' },
  // bigmodel.cn/glm-coding is a client-rendered SPA shell (no quota text); the docs page is static.
  { id: 'glm-coding', name: 'Zhipu GLM Coding Plan', url: 'https://docs.bigmodel.cn/cn/coding-plan/overview' },
  { id: 'kimi-membership', name: 'Kimi Code membership', url: 'https://www.kimi.com/code/docs/en/kimi-code/membership.html' },
  { id: 'minimax-plans', name: 'MiniMax Token / M Plan', url: 'https://platform.minimaxi.com/docs/guides/pricing-token-plan' },
  { id: 'qwen-coding', name: 'Alibaba Qwen Coding Plan', url: 'https://help.aliyun.com/zh/model-studio/coding-plan' },
  // Watch Odyssey/Runway pricing launch and Google Ultra tier entitlements.
  { id: 'google-ai-ultra', name: 'Google AI Ultra', url: 'https://gemini.google/subscriptions/' },
  { id: 'worldlabs-api-pricing', name: 'World Labs API pricing', url: 'https://docs.worldlabs.ai/api/pricing' },
  { id: 'decart-pricing', name: 'Decart pricing', url: 'https://docs.platform.decart.ai/getting-started/pricing' },
  { id: 'fal-cosmos-3', name: 'fal Cosmos 3 pricing', url: 'https://fal.ai/models/nvidia/cosmos-3-super/image-to-video' },
  { id: 'odyssey', name: 'Odyssey', url: 'https://odyssey.world/' },
  { id: 'runway-gwm', name: 'Runway GWM research', url: 'https://runwayml.com/research' },
  // Vertical-catalog provider pricing pages (video / image / voice / music / world / decision / embedding).
  // Existing world-model sources (worldlabs-api-pricing, decart-pricing, fal-cosmos-3, odyssey) are kept above.
  { id: 'vertical-kuaishou-video', name: 'Kling API video pricing', url: 'https://kling.ai/document-api/pricing/base/video.md', kind: 'pricing', provider: 'kuaishou' },
  { id: 'vertical-kuaishou-image', name: 'Kling API image pricing', url: 'https://kling.ai/document-api/pricing/base/image.md', kind: 'pricing', provider: 'kuaishou' },
  { id: 'vertical-volcengine-byteplus', name: 'BytePlus Ark model pricing', url: 'https://ai.byteplus.com/ark/region:ap-southeast-1/docs/model-pricing', kind: 'pricing', provider: 'volcengine' },
  { id: 'vertical-volcengine-cn', name: 'Volcengine Ark model pricing (CN)', url: 'https://docs.volcengine.com/docs/ark/model-pricing?lang=zh', kind: 'pricing', render: true, provider: 'volcengine' },
  { id: 'vertical-runway', name: 'Runway API pricing', url: 'https://docs.dev.runwayml.com/guides/pricing/', kind: 'pricing', provider: 'runway' },
  { id: 'vertical-pika', name: 'Pika pricing', url: 'https://pika.art/pricing', kind: 'pricing', provider: 'pika' },
  { id: 'vertical-luma-ai', name: 'Luma AI API pricing', url: 'https://lumalabs.ai/api/pricing', kind: 'pricing', provider: 'luma-ai' },
  { id: 'vertical-shengshu', name: 'Vidu API pricing', url: 'https://platform.vidu.com/pricing', kind: 'pricing', render: true, provider: 'shengshu' },
  { id: 'vertical-skyreels', name: 'SkyReels dev pricing', url: 'https://skyreels.ai/dev/pricing', kind: 'pricing', render: true, provider: 'skyreels' },
  { id: 'vertical-pixverse', name: 'PixVerse API pricing', url: 'https://docs.platform.pixverse.ai/pixverse-api-pricing-2394995m0.md', kind: 'pricing', provider: 'pixverse' },
  { id: 'vertical-video-rebirth', name: 'Video Rebirth pricing', url: 'https://www.videorebirth.com/', kind: 'pricing', provider: 'video-rebirth' },
  { id: 'vertical-tbc', name: 'TBC Mischief 1 (OpenRouter)', url: 'https://openrouter.ai/tbc/mischief-1', kind: 'pricing', provider: 'tbc' },
  { id: 'vertical-bfl', name: 'Black Forest Labs API pricing', url: 'https://docs.bfl.ai/quick_start/pricing', kind: 'pricing', render: true, provider: 'bfl' },
  { id: 'vertical-ideogram', name: 'Ideogram API pricing', url: 'https://ideogram.ai/pricing/api', kind: 'pricing', provider: 'ideogram' },
  { id: 'vertical-recraft', name: 'Recraft API pricing', url: 'https://www.recraft.ai/docs/api-reference/pricing', kind: 'pricing', provider: 'recraft' },
  { id: 'vertical-microsoft-mai-image', name: 'Microsoft MAI Image 2.6 (Vercel AI Gateway)', url: 'https://vercel.com/ai-gateway/models/microsoft/mai-image-2.6', kind: 'pricing', provider: 'microsoft' },
  { id: 'vertical-moondream', name: 'Moondream pricing', url: 'https://moondream.ai/pricing', kind: 'pricing', provider: 'moondream' },
  { id: 'vertical-elevenlabs', name: 'ElevenLabs API pricing', url: 'https://elevenlabs.io/pricing/api', kind: 'pricing', provider: 'elevenlabs' },
  { id: 'vertical-fish-audio', name: 'Fish Audio API pricing', url: 'https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits', kind: 'pricing', provider: 'fish-audio' },
  { id: 'vertical-soniox', name: 'Soniox pricing', url: 'https://soniox.com/pricing', kind: 'pricing', provider: 'soniox' },
  { id: 'vertical-assemblyai', name: 'AssemblyAI pricing', url: 'https://www.assemblyai.com/pricing', kind: 'pricing', provider: 'assemblyai' },
  { id: 'vertical-deepgram', name: 'Deepgram pricing', url: 'https://deepgram.com/pricing', kind: 'pricing', provider: 'deepgram' },
  { id: 'vertical-zyphra', name: 'Zyphra Zonos3 Mini pricing', url: 'https://www.zyphra.com/models/zonos3-mini', kind: 'pricing', provider: 'zyphra' },
  { id: 'vertical-suno', name: 'Suno pricing', url: 'https://suno.com/pricing', kind: 'pricing', provider: 'suno' },
  { id: 'vertical-udio', name: 'Udio pricing', url: 'https://www.udio.com/pricing', kind: 'pricing', render: true, provider: 'udio' },
  { id: 'vertical-mureka', name: 'Mureka API pricing', url: 'https://platform.mureka.ai/pricing', kind: 'pricing', render: true, provider: 'mureka' },
  { id: 'vertical-stability-ai', name: 'Stability AI API pricing', url: 'https://platform.stability.ai/pricing', kind: 'pricing', provider: 'stability-ai' },
  { id: 'vertical-skywork', name: 'Skywork Matrix-Game repository', url: 'https://github.com/SkyworkAI/Matrix-Game', kind: 'pricing', provider: 'skywork' },
  { id: 'vertical-noiz-ai', name: 'Noiz AI Helix World', url: 'https://noiz.ai/lp/blog/meet-helix-world', kind: 'pricing', provider: 'noiz-ai' },
  { id: 'vertical-liquid', name: 'Liquid AI decision models', url: 'https://docs.liquid.ai/lfm/models/decision-models', kind: 'pricing', provider: 'liquid' },
  { id: 'vertical-perplexity', name: 'Perplexity API pricing', url: 'https://docs.perplexity.ai/docs/getting-started/pricing', kind: 'pricing', provider: 'perplexity' },
  { id: 'vertical-typesafe', name: 'Typesafe models pricing', url: 'https://docs.typesafe.ai/models', kind: 'pricing', provider: 'typesafe' },
  { id: 'vertical-scaledown', name: 'ScaleDown Extract (OpenRouter)', url: 'https://openrouter.ai/scaledown/extract', kind: 'pricing', provider: 'scaledown' },
  { id: 'vertical-baseten', name: 'Baseten models (Vercel AI Gateway JSON)', url: 'https://ai-gateway.vercel.sh/v1/models', kind: 'pricing', provider: 'baseten' },
  { id: 'vertical-morph', name: 'Morph Reflex (OpenRouter)', url: 'https://openrouter.ai/morph/reflex', kind: 'pricing', provider: 'morph' },
  { id: 'vertical-parallel', name: 'Parallel API pricing', url: 'https://docs.parallel.ai/getting-started/pricing', kind: 'pricing', provider: 'parallel' },
  { id: 'vertical-sarvam', name: 'Sarvam API pricing', url: 'https://docs.sarvam.ai/api/getting-started/pricing', kind: 'pricing', provider: 'sarvam' },
  { id: 'vertical-subq', name: 'SubQ release notes & pricing', url: 'https://docs.subq.ai/using-the-api/release-notes', kind: 'pricing', provider: 'subq' },
  { id: 'vertical-cloudflare', name: 'Cloudflare Workers AI pricing', url: 'https://developers.cloudflare.com/workers-ai/platform/pricing/', kind: 'pricing', provider: 'cloudflare' },
  { id: 'vertical-voyage', name: 'Voyage AI pricing', url: 'https://docs.voyageai.com/docs/pricing', kind: 'pricing', provider: 'voyage' },
  { id: 'vertical-cohere', name: 'Cohere pricing', url: 'https://cohere.com/pricing', kind: 'pricing', provider: 'cohere' },
  { id: 'vertical-giky', name: 'GikyAPI pricing', url: 'https://gikyapi.com/', kind: 'pricing', provider: 'giky' },
];
