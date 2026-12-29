import type { IncomingMessage } from 'node:http';
import { FieldValue } from 'firebase-admin/firestore';
import {
  getAdminFirestoreDb,
  hasLikelyAdminWriteCredentials,
} from '../src/server/firebaseAdmin.ts';
import { resolveEffectiveServerEnv } from '../src/server/integrationsStore.ts';
import {
  fulfillStripeDepositInFirestore,
  getStripeConfig,
  verifyStripeWebhookSignature,
  type StripeCheckoutSessionObject,
} from '../src/server/stripeApi.ts';
import type { SendEmailTransports } from './send-email.ts';
import { sendDepositConfirmationEmails } from './stripe-verify.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export interface StripeWebhookExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

export async function executeStripeWebhookPost(params: {
  rawBody: string | Buffer;
  signatureHeader?: string | string[];
  env?: Record<string, string | undefined>;
  nowSec?: number;
  transports?: SendEmailTransports;
}): Promise<StripeWebhookExecutionResult> {
  const env = await resolveEffectiveServerEnv(params.env);
  const stripeCfg = getStripeConfig(env);
  if (!stripeCfg.webhookSecret) {
    return {
      status: 503,
      body: { error: 'STRIPE_WEBHOOK_SECRET is not configured.' },
    };
  }

  const verified = verifyStripeWebhookSignature({
    rawBody: params.rawBody,
    signatureHeader: params.signatureHeader,
    webhookSecret: stripeCfg.webhookSecret,
    nowSec: params.nowSec,
  });

  if (!verified.valid) {
    return {
      status: 400,
      body: { error: verified.reason },
    };
  }

  const eventType = typeof verified.event.type === 'string' ? verified.event.type : '';
  const dataObj = (
    verified.event.data && typeof verified.event.data === 'object'
      ? (verified.event.data as { object?: Record<string, unknown> }).object
      : undefined
  ) as Record<string, unknown> | undefined;

  if (
    (eventType === 'checkout.session.completed' ||
      eventType === 'checkout.session.async_payment_succeeded') &&
    dataObj
  ) {
    const session = dataObj as unknown as StripeCheckoutSessionObject;
    if (session.payment_status === 'paid') {
      const fulfilled = await fulfillStripeDepositInFirestore({ session, env });
      if (!fulfilled.ok) {
        return {
          status: 500,
          body: { received: true, fulfilled: false, error: fulfilled.error },
        };
      }
      await sendDepositConfirmationEmails({
        fulfilled,
        env,
        transports: params.transports,
      });
      return {
        status: 200,
        body: {
          received: true,
          fulfilled: true,
          alreadyConfirmed: fulfilled.alreadyConfirmed,
          appointmentId: fulfilled.appointmentId,
        },
      };
    }
  }

  if (eventType === 'charge.refunded' && dataObj && hasLikelyAdminWriteCredentials(env)) {
    const paymentIntentId =
      typeof dataObj.payment_intent === 'string' ? dataObj.payment_intent.trim() : '';
    if (paymentIntentId) {
      try {
        const db = getAdminFirestoreDb(env);
        const snap = await db
          .collection('appointments')
          .where('stripePaymentIntentId', '==', paymentIntentId)
          .limit(1)
          .get();
        if (!snap.empty) {
          await snap.docs[0].ref.update({
            depositStatus: 'refunded',
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal refund sync
      }
    }
  }

  return {
    status: 200,
    body: { received: true, eventType },
  };
}

async function readRawStreamBuffer(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  return Buffer.concat(chunks);
}

interface ServerlessWebhookRequest extends IncomingMessage {
  body?: unknown;
  rawBody?: Buffer | string;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  setHeader: (name: string, value: string) => void;
  json: (payload: unknown) => void;
  end: () => void;
}

export default async function handler(req: ServerlessWebhookRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method Not Allowed. Use POST /api/stripe-webhook.' });
    return;
  }

  let rawBody: Buffer | string;
  if (Buffer.isBuffer(req.rawBody) || typeof req.rawBody === 'string') {
    rawBody = req.rawBody;
  } else if (Buffer.isBuffer(req.body) || typeof req.body === 'string') {
    rawBody = req.body;
  } else {
    rawBody = await readRawStreamBuffer(req);
  }

  const sigHeader = req.headers?.['stripe-signature'] || req.headers?.['Stripe-Signature'];
  const result = await executeStripeWebhookPost({
    rawBody,
    signatureHeader: sigHeader,
  });
  res.status(result.status).json(result.body);
}
