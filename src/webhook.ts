// Sipariş durumu webhook'unun imza doğrulaması (Node >= 18, ek bağımlılık yok).
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * `order.updated`: durum, takip bilgisi ya da tam iptal. `order.return_requested`: sitede iade talebi açıldı.
 * `order.returned`: sitede iade yapıldı. `order.items_cancelled`: sitede siparişin bir kısmı iptal edildi.
 */
export type OrderWebhookEventName = 'order.updated' | 'order.return_requested' | 'order.returned' | 'order.items_cancelled';

/** Webhook gövdesi. Kişisel veri taşımaz. */
export interface OrderWebhookEvent {
  event: OrderWebhookEventName;
  occurredAt: string;
  data: {
    /** Satıcının hesap kimliği; `pixa.useSeller(accountId)` ile doğrudan kullanılır. */
    accountId: string | null;
    /** Siparişin yazıldığı platform (ör. `Ticimax`). */
    targetPlatform: string | null;
    orderId: number;
    purchaseNumber: string;
    status: number;
    shippingName: string | null;
    shippingNumber: string | null;
    cargoTrackingLink: string | null;
  };
}

/**
 * `X-Pixa-Signature` başlığını doğrular.
 * @param rawBody İstek gövdesinin HAM metni (JSON.parse edilip tekrar yazılmış hali değil)
 * @param signature `X-Pixa-Signature` değeri (`sha256=...`)
 * @param secret Kurulumda verdiğiniz `orderWebhookSecret`
 */
export function verifyWebhookSignature(rawBody: string | Uint8Array, signature: string | null | undefined, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = Buffer.from('sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex'));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
