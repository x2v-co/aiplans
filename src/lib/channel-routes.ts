/** Independently selectable routes share a seller, but each has its own provider
 * slug, model IDs, prices and history. Keys are existing canonical model slugs. */
export interface ChannelRoute {
  slug: string;
  name: string;
  seller: string;
  standardSlug: string;
  standardName: string;
  website: string;
  catalog: string;
  docs: string;
  modelUrl: string;
  listedRate?: Record<'en' | 'zh', { label: string; billing: string }>;
  models: Record<string, { id: string; standardId: string }>;
}

export const ofoxHosted: ChannelRoute = {
  slug: 'ofox-hosted',
  name: 'Ofox Hosted',
  seller: 'Ofox',
  standardSlug: 'ofox',
  standardName: 'Ofox Standard',
  website: 'https://ofox.ai',
  catalog: 'https://ofox.ai/hosted',
  docs: 'https://ofox.ai/docs/develop/models#ofox-models',
  modelUrl: 'https://ofox.ai/models/',
  listedRate: {
    en: { label: 'Current listed rate', billing: 'The rate in your account when the request runs determines the charge.' },
    zh: { label: '当前挂牌价', billing: '实际费用以请求执行时账户显示的费率为准。' },
  },
  models: {
    'deepseek-v4-pro-0813': { id: 'ofox/deepseek-v4-pro', standardId: 'deepseek/deepseek-v4-pro-0813' },
    'deepseek-v4.1-flash-1017': { id: 'ofox/deepseek-v4.1-flash', standardId: 'deepseek/deepseek-v4.1-flash-1017' },
    'kimi-k3': { id: 'ofox/kimi-k3', standardId: 'moonshotai/kimi-k3' },
    'moonshotai-kimi-k3-1-pro': { id: 'ofox/kimi-k3.1-pro', standardId: 'moonshotai/kimi-k3.1-pro' },
    'glm-5.3': { id: 'ofox/glm-5.3', standardId: 'z-ai/glm-5.3' },
  },
};

export const channelRoutes: ChannelRoute[] = [ofoxHosted];

export function routeInfo(providerSlug: string | null | undefined, modelSlug: string) {
  for (const route of channelRoutes) {
    const standard = providerSlug === route.standardSlug;
    if (!standard && providerSlug !== route.slug) continue;
    const model = route.models[modelSlug];
    if (!model) continue;
    const id = standard ? model.standardId : model.id;
    return {
      id, source: route.modelUrl + id, seller: route.seller, website: route.website,
      name: standard ? route.standardName : route.name,
      listedRate: standard ? undefined : route.listedRate,
    };
  }
}
