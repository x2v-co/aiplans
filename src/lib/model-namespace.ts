// SiliconFlow paths can contain a tier before the vendor. The vendor alone
// is never a model ID. Keep real IDs with these prefixes eligible.
export function isBareModelNamespace(slug: string): boolean {
  return /^(?:deepseek-ai|moonshotai)$/i.test(slug);
}
