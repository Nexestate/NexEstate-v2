import type { IntegrationProviderAdapter } from './providerAdapter';
import { morningAdapter } from './morningAdapter';

const ADAPTERS: IntegrationProviderAdapter[] = [morningAdapter];

export function getProviderAdapter(slug: string): IntegrationProviderAdapter | undefined {
  return ADAPTERS.find((a) => a.slug === slug);
}