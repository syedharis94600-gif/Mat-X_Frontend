import { apiRequest, resolvePath, type ApiClientConfig } from './client';
import type { InvestigationRecommendationResult } from '@/src/types';

export async function recommendInvestigation(
  config: ApiClientConfig,
  payload: Record<string, unknown>,
  persist = false
): Promise<{
  endpoint: string;
  data: InvestigationRecommendationResult;
}> {
  const endpoint = persist
    ? resolvePath(
        config.openapiPaths,
        '/api/v1/investigation/recommend/persist',
        [
          '/api/v1/investigation/recommend/persist/',
          '/api/v1/investigations/recommend/persist',
        ],
        'POST'
      )
    : resolvePath(
        config.openapiPaths,
        '/api/v1/investigation/recommend',
        ['/api/v1/investigation/recommend/', '/api/v1/investigations/recommend'],
        'POST'
      );

  const data = await apiRequest<InvestigationRecommendationResult>(
    'POST',
    endpoint,
    config,
    { body: payload }
  );

  return { endpoint, data };
}
