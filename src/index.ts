// @pixasoftware/sdk — Pixa Public API resmi TypeScript SDK'sı. Giriş noktası.
//
// Kullanım:
//   import { createPixaClient } from '@pixasoftware/sdk';
//   const pixa = createPixaClient({ baseUrl, auth: { email, apiToken } });
//   const { data } = await pixa.system.getCurrentUser();   // data: UserContext
//   const { data, pagination } = await pixa.orders.listOrders({ query: { limit: 5 } });
//   const label = await pixa.orders.getOrderCargoLabel({ path: { id: 123 } }); // data: CargoLabel

export const SDK_VERSION = '0.2.0';
/** Bu SDK'nın desteklediği Pixa API yol sürümü (.../api/public/v1). */
export const SUPPORTED_API_VERSION = 'v1' as const;

export { createPixaClient } from './client';
export type { PixaClient, PixaClientConfig, PixaAuth, PixaResult } from './client';
export { PixaApiError } from './errors';
export type { PixaErrorShape } from './errors';

// Üretilen model tipleri (OrderListItem, CargoLabel, UserContext, …) ve istek/yanıt tipleri.
export type * from '../generated';
