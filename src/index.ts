// @pixasoftware/sdk — Pixa Public API resmi TypeScript SDK'sı. Giriş noktası.
//
// Kullanım:
//   import { createPixaClient } from '@pixasoftware/sdk';
//   const pixa = createPixaClient({ baseUrl, auth: { email, apiToken } });
//   const { data } = await pixa.system.getCurrentUser();   // data: UserContext
//   const { data, pagination } = await pixa.orders.listOrders({ query: { limit: 5 } });
//   const label = await pixa.orders.getOrderCargoLabel({ path: { id: 123 } }); // data: CargoLabel
//   const seller = pixa.useSeller('1234');                       // partner: X-Pixa-Seller başlıklı görünüm
//   await seller.integration('Ticimax').status();

export const SDK_VERSION = '0.3.0-beta.0';
/** Bu SDK'nın desteklediği Pixa API yol sürümü (.../api/public/v1). */
export const SUPPORTED_API_VERSION = 'v1' as const;

export { createPixaClient } from './client';
export type {
  PixaClient,
  PixaClientConfig,
  PixaAuth,
  PixaResult,
  PixaSellerClient,
  PixaUserContext,
} from './client';
export { SELLER_HEADER, PARTNER_ERROR_CODES } from './partner';
export type {
  PixaPartner,
  PartnerInfo,
  PartnerSeller,
  PartnerJobStart,
  PartnerResult,
  ListSellersOptions,
  PixaPartnerErrorCode,
  PixaSellerIntegration,
  PartnerIntegrationField,
  PartnerIntegrationStatus,
  PartnerAvailableIntegration,
} from './partner';
export { PixaApiError } from './errors';
export type { PixaErrorShape } from './errors';

// Üretilen model tipleri (OrderListItem, CargoLabel, UserContext, …) ve istek/yanıt tipleri.
export type * from '../generated';
