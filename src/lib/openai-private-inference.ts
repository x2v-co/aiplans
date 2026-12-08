import { isRealPrice, type PricingChannel } from './model-pricing-seo';

/** Official pricing footnote and business Alpha label, checked 2026-12-05.
 * Explanatory copy only: never changes stored or displayed standard token rates.
 */
export const OPENAI_PRIVATE_INFERENCE_NOTE = {
  heading: { en: 'Private Inference token surcharge', zh: 'Private Inference token 加价说明' },
  body: {
    en: 'Requests processed with Private Inference incur a 40% uplift on the model’s standard token rates. For access, contact your OpenAI account team; access is not self-serve. This is not the default or standard price for all users. The business page labels Private Inference (Alpha). The pricing docs do not specify model coverage, stacking with other surcharges, or treatment of non-token fees.',
    zh: '使用 Private Inference 处理的请求，在该模型标准 token 费率基础上加收 40%。开通须联系 OpenAI 客户团队（account team），不支持自助开通。这不是所有用户的默认或标准价格。业务页仍标注 Private Inference (Alpha)。定价文档未列明适用模型清单、与其他加价的叠加方式或非 token 费用的处理方式。',
  },
};

export const OPENAI_PRIVATE_INFERENCE_SOURCES = [
  {
    label: { en: 'OpenAI API pricing', zh: 'OpenAI API 官方定价' },
    url: 'https://developers.openai.com/api/docs/pricing',
  },
  {
    label: { en: 'Private Inference (Alpha) business page', zh: 'Private Inference (Alpha) 业务页' },
    url: 'https://openai.com/business/private-intelligence/',
  },
];

/** Display context only, not a claim that a particular model supports PI. */
export function hasOpenAIStandardTokenQuote(channel: PricingChannel | null | undefined): boolean {
  return !!channel && channel.providers?.slug === 'openai'
    && ['official', 'producer'].includes(channel.providers.type || '')
    && channel.is_available !== false
    && (channel.price_unit == null || channel.price_unit === 'per_1m_tokens')
    && [channel.input_price_per_1m, channel.output_price_per_1m].some(isRealPrice);
}
