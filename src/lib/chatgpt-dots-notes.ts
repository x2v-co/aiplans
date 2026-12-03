/**
 * ChatGPT subscription notes from the 2026-12-02 dots announcement and help
 * articles, checked 2026-12-03. Code-only: the OpenAI plan scraper owns plan
 * features. Enterprise dots billing is separate from API model retirements.
 */
export const CHATGPT_DOTS_ANNOUNCEMENT = 'https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/';
export const CHATGPT_DOTS_HELP = 'https://help.openai.com/en/articles/20001530-getting-started-with-your-dot';
export const CHATGPT_WALLET_HELP = 'https://help.openai.com/en/articles/20001654-making-purchases-with-chatgpt-wallet';
export const CHATGPT_DOTS_ENTERPRISE_HELP = 'https://help.openai.com/en/articles/20001641-pricing-and-billing-for-dots-in-chatgpt-enterprise';

/** Current Plus / Pro tiers only; legacy chatgpt-pro is excluded. */
const PERSONAL_PLANS = ['chatgpt-plus', 'chatgpt-pro-100', 'chatgpt-pro-200', 'chatgpt-pro-500'];

export function chatGptDotsNote(slug: string | null | undefined, locale: string) {
  if (!slug || (!PERSONAL_PLANS.includes(slug) && slug !== 'chatgpt-enterprise')) return null;
  const zh = locale === 'zh';
  const sources = [
    { url: CHATGPT_DOTS_ANNOUNCEMENT, label: zh ? 'OpenAI 公告（2026-12-02）' : 'OpenAI announcement (2026-12-02)' },
    { url: CHATGPT_DOTS_HELP, label: zh ? 'dot 入门帮助' : 'Getting started with your dot' },
  ];

  if (slug === 'chatgpt-enterprise') {
    return {
      text: zh
        ? '符合条件的 ChatGPT Enterprise 工作区默认启用 dots，管理员可选择关闭。dot 本身截至 2027-01-13 不收取额外费用；自 2027-01-14 起，对所有已启用的 dots 开始计费。由 dot 发起的 ChatGPT Work 和 Codex 线程仍计入现有使用额度，并在适用时按现有费率计费，包括 dot 免收费期间。'
        : 'Dots are enabled by default in eligible ChatGPT Enterprise workspaces unless an admin opts out. There is no additional charge for the dot itself through 2027-01-13; billing for all enabled dots begins 2027-01-14. ChatGPT Work and Codex threads started by a dot still count toward existing usage allowances and are billed at existing rates where applicable, including during the no-fee period.',
      sources: [...sources, { url: CHATGPT_DOTS_ENTERPRISE_HELP, label: zh ? 'Enterprise dots 计费帮助' : 'Enterprise dots billing help' }],
    };
  }

  const plan = slug === 'chatgpt-plus' ? 'Plus' : 'Pro';
  return {
    text: zh
      ? `ChatGPT ${plan} 已包含 dot。2026-12-02 公告称 dots 现已在 Plus、Pro、Business Standard 和 Business Premium 套餐全球开放；入门帮助说明 Plus/Pro 仅面向受支持地区的 18 岁及以上用户，包括欧洲经济区（EEA）、英国和瑞士。与公告并列，Wallet 帮助仍称 dots 正在 ChatGPT Plus 上逐步推出（两份来源均于 2026-12-03 核对）。Wallet 仅面向在美国、符合条件且拥有 dot 的 ChatGPT Plus 和 Pro 用户。每笔购买均须用户审核并批准，且需通过生物识别验证（Face ID 或 Touch ID）。`
      : `ChatGPT ${plan} includes your dot. The 2026-12-02 announcement says dots are now available globally on Plus, Pro, Business Standard, and Business Premium; getting-started help specifies Plus/Pro users aged 18+ in supported regions, including the European Economic Area (EEA), the UK, and Switzerland. Alongside the announcement, Wallet help still says dots are rolling out gradually on ChatGPT Plus (both sources checked 2026-12-03). Wallet is available only to eligible ChatGPT Plus and Pro users in the United States who have a dot. Every purchase requires user review and approval plus biometric verification (Face ID or Touch ID).`,
    sources: [...sources, { url: CHATGPT_WALLET_HELP, label: zh ? 'Wallet 购买帮助' : 'Wallet purchases help' }],
  };
}
