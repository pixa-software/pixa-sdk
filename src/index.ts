// @pixasoftware/sdk — Pixa Public API resmi TypeScript SDK'sı. Giriş noktası.
//
// Kullanım:
//   import { createPixaClient } from '@pixasoftware/sdk';
//   const pixa = createPixaClient({ auth: { email, apiToken } });   // droplet adresi lab session'ından çözülür
//   const { data } = await pixa.system.getCurrentUser();   // data: UserContext
//   const { data, pagination } = await pixa.orders.listOrders({ query: { limit: 5 } });
//   const label = await pixa.orders.getOrderCargoLabel({ path: { id: 123 } }); // data: CargoLabel
//   const seller = pixa.useSeller('S-1');                        // partner: satıcı görünümü
//   await seller.integrations.status(ResourceName.Ticimax);

export const SDK_VERSION = '0.4.0';
/** Bu SDK'nın desteklediği Pixa API yol sürümü (.../api/public/v1). */
export const SUPPORTED_API_VERSION = 'v1' as const;

export { createPixaClient, SESSION_ERROR_CODES } from './client';
export type {
  PixaClient,
  PixaClientConfig,
  PixaAuth,
  PixaResult,
  PixaSellerClient,
} from './client';
export { SELLER_HEADER, PARTNER_ERROR_CODES, ORDER_ERROR_CODES } from './partner';
export type {
  PartnerOrderInput,
  PartnerOrderLine,
  PartnerOrderAddress,
  PartnerOrderResult,
  PixaPartner,
  PixaPartnerSellers,
  PartnerInfo,
  PartnerSeller,
  PartnerUsage,
  PartnerJobStart,
  PartnerResult,
  PartnerJobResult,
  PartnerJobOptions,
  CreateSellerInput,
  ListSellersOptions,
  PartnerUsageOptions,
  PartnerUsageTotals,
  PartnerUsageEndpoint,
  PixaPartnerErrorCode,
  PixaSellerIntegration,
  PixaSellerIntegrations,
  PartnerIntegrationField,
  PartnerIntegrationStatus,
  PartnerAvailableIntegration,
} from './partner';
export { ResourceName } from './resource-name.gen';
export type { ResourceNameLike } from './resource-name.gen';
export { PixaApiError } from './errors';
export type { PixaErrorShape } from './errors';

// Üretilen model tipleri (OrderListItem, CargoLabel, UserContext, …) ve istek/yanıt tipleri.
export type * from '../generated';
