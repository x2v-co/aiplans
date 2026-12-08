export const QODER_MINIMAX_M4_FREE_SOURCE = 'https://docs.qoder.com/events/minimax-m4-discount';
export const QODER_MINIMAX_M4_FREE_END = '2026-12-12T16:00:00Z';
export const QODER_MINIMAX_M4_FREE_VERIFIED = '2026-12-08';

export function isQoderMiniMaxM4FreeNoteActive(now: Date = new Date()) {
  return now.getTime() < Date.parse(QODER_MINIMAX_M4_FREE_END);
}

export function qoderMiniMaxM4FreeCopy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh
      ? 'Qoder International：MiniMax M4 限时免费每日额度'
      : 'Qoder International: MiniMax M4 limited-time free daily quota',
    body: zh
      ? '限时活动：2026-12-08 01:00 至 2026-12-12 24:00（新加坡时间 UTC+8）。新注册用户及既有付费个人用户（Lite、Pro、Pro+、Ultra）每日自动获得专属 MiniMax M4 免费额度，无需兑换。额度内按 0× 计费、不消耗 Credits，Credits 余额为 0 也可使用。当日额度用完后，如有可用 Credits，可继续按 20% 折扣（0.16×）使用 MiniMax M4。Free 用户、Teams 和 Enterprise 用户不参与免费额度，继续享 20% 折扣（0.16×）。免费额度每日 00:00（UTC+8）重置，未用完不结转。每日免费额度数量官方未公布，不同账户类型或活动阶段可能不同，以产品内提示为准。这是 Qoder International 订阅 Credits 活动，不是 MiniMax API 刊例价。Qoder 可能调整活动条款、额度或时间，并通过更新官方活动页面公布。'
      : 'Limited-time promotion from 2026-12-08 01:00 through 2026-12-12 24:00, Singapore Time (UTC+8). Newly registered users and existing paid individual users (Lite, Pro, Pro+, Ultra) get a dedicated daily MiniMax M4 free quota automatically; no redemption is required. Calls within the quota are billed at 0× and consume no Credits, even with a zero Credits balance. After the daily quota is used up, MiniMax M4 can continue at the 20% discount (0.16×) with available Credits. Free users and Teams and Enterprise users are not eligible for the free quota and continue to get 20% off (0.16×). The free quota resets daily at 00:00 (UTC+8); unused quota does not roll over. The daily quota size is not published; quotas may vary by account type or promotion phase, so check the in-product message. This is a Qoder International subscription-Credits promotion, not a MiniMax API list price. Qoder may adjust the terms, quota, or timing and will announce changes by updating the official promotion page.',
    verifiedAt: zh ? '核验日期' : 'Last verified',
    source: zh ? 'Qoder International 官方活动说明' : 'Official Qoder International promotion',
  };
}
