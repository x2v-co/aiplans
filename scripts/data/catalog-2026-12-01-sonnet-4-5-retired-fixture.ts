/** Synthetic production-shaped reconstruction of the supplied old note.
 * This is not a production database dump or measured production dry-run. */
export const OLD_SONNET_45_NOTE = '[shutdown] Official API id claude-sonnet-4-5-20250929 was deprecated 2026-09-30 and retires 2026-11-30 on Anthropic-operated platforms (Claude API, Claude Platform on AWS, Microsoft Foundry). Recommended replacement claude-sonnet-5-5. Amazon Bedrock and Google Cloud set their own dates and were not verified. Source: https://platform.claude.com/docs/en/about-claude/model-deprecations (verified 2026-10-19).';

export function sonnet45RetiredFixture() {
  return {
    providers: [{ id: 10, slug: 'anthropic', type: 'official' }, { id: 11, slug: 'amazon-bedrock', type: 'cloud' }],
    models: ['claude-sonnet-4.5', 'anthropic-claude-sonnet-4-5'].map((slug, i) => ({
      id: i + 1, slug, description: `Existing model description.\n${OLD_SONNET_45_NOTE}`,
      shutdown_date: '2026-11-30', deprecated_at: '2026-09-30', replacement_model: 'claude-sonnet-5-5',
      deprecation_source_url: 'https://platform.claude.com/docs/en/about-claude/model-deprecations',
    })),
    api_channel_prices: [1, 2].map((model_id, i) => ({
      id: 100 + i, model_id, provider_id: 10, notes: `Existing channel note.\n${OLD_SONNET_45_NOTE}`,
      input_price_per_1m: 3, output_price_per_1m: 15, cached_input_price_per_1m: 0.3,
      currency: 'USD', price_unit: 'per_1m_tokens', is_available: false, availability_locked: true,
      last_verified: new Date('2026-10-19T00:00:00Z'),
    })),
  };
}
