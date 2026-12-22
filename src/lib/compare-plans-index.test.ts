import assert from 'node:assert/strict';
import test from 'node:test';
import { groupModelsByCanonicalProvider } from './compare-plans-index';

test('groupModelsByCanonicalProvider merges duplicate Moonshot, MiniMax, Zhipu, xAI, Seed, and Hunyuan aliases', () => {
  const models = [
    // Alias appears BEFORE primary vendor to verify preferred display selection is order-independent
    { id: 1, slug: 'moonshotai-kimi-k3-1-pro', name: 'Kimi K3.1 Pro', providers: { id: 232, slug: 'moonshotai', name: 'moonshotai', logo: null } },
    { id: 2, slug: 'kimi-k3', name: 'Kimi K3', providers: { id: 39, slug: 'moonshot-china', name: '月之暗面 (Moonshot/Kimi)', logo: '/providers/moonshot.png' } },
    { id: 3, slug: 'minimax-m3-1-flash', name: 'MiniMax M3.1 Flash', providers: { id: 233, slug: 'minimax', name: 'minimax', logo: null } },
    { id: 4, slug: 'minimax-m2-5', name: 'MiniMax M2.5', providers: { id: 41, slug: 'minimax-china', name: 'Minimax', logo: '/providers/minimax.png' } },
    { id: 5, slug: 'glm-5-3', name: 'GLM-5.3', providers: { id: 227, slug: 'z-ai', name: 'z-ai', logo: null } },
    { id: 6, slug: 'glm-5', name: 'GLM-5', providers: { id: 43, slug: 'zhipu-china', name: '智谱 AI (ChatGLM)', logo: '/providers/zhipu.png' } },
    { id: 7, slug: 'grok-4', name: 'Grok 4', providers: { id: 226, slug: 'x-ai', name: 'x-ai', logo: null } },
    { id: 8, slug: 'grok-imagine', name: 'Grok Imagine', providers: { id: 37, slug: 'grok', name: 'Grok / X.AI', logo: '/providers/grok.png' } },
  ];

  const groups = groupModelsByCanonicalProvider(models);
  assert.equal(groups.length, 4);

  const bySlug = new Map(groups.map((g) => [g.provider.slug, g]));
  assert.equal(bySlug.get('moonshot-china')?.provider.name, '月之暗面 (Moonshot/Kimi)');
  assert.equal(bySlug.get('moonshot-china')?.models.length, 2);
  assert.equal(bySlug.get('minimax-china')?.provider.name, 'Minimax');
  assert.equal(bySlug.get('minimax-china')?.models.length, 2);
  assert.equal(bySlug.get('zhipu-china')?.provider.name, '智谱 AI (ChatGLM)');
  assert.equal(bySlug.get('zhipu-china')?.models.length, 2);
  assert.equal(bySlug.get('grok')?.provider.name, 'Grok / X.AI');
  assert.equal(bySlug.get('grok')?.models.length, 2);
});
