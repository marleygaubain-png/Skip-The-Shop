import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeAddressSuggest } from './api/address-suggest.ts';
import { executeNotifyBookingPost } from './api/notify-booking.ts';
import { executeSendEmailPost, executeSendEmailStatus } from './api/send-email.ts';
import {
  executeStripeCheckoutPost,
  executeStripeCheckoutStatus,
} from './api/stripe-checkout.ts';
import { executeStripeVerifyPost } from './api/stripe-verify.ts';
import { executeStripeWebhookPost } from './api/stripe-webhook.ts';
import {
  executeOwnerIntegrationsGet,
  executeOwnerIntegrationsPost,
} from './api/owner-integrations.ts';
import { executeVinPartsLookup } from './api/vin-parts-lookup.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD =
  process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

function resolveServerPort(): number {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' || arg === '-p') {
      const next = Number(argv[i + 1]);
      if (Number.isFinite(next) && next > 0) return next;
    } else if (arg.startsWith('--port=')) {
      const val = Number(arg.slice('--port='.length));
      if (Number.isFinite(val) && val > 0) return val;
    }
  }
  return Number(process.env.PORT) || 8080;
}

function resolveServerHost(): string {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--host' && argv[i + 1]) {
      return argv[i + 1];
    }
    if (arg.startsWith('--host=')) {
      const val = arg.slice('--host='.length).trim();
      if (val) return val;
    }
  }
  return process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
}

const PORT = resolveServerPort();
const HOST = resolveServerHost();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  // Raw-body Stripe webhook route MUST be registered before express.json()
  app.post(
    '/api/stripe-webhook',
    express.raw({ type: 'application/json', limit: '512kb' }),
    async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
      const result = await executeStripeWebhookPost({
        rawBody,
        signatureHeader: req.headers['stripe-signature'],
      });
      res.status(result.status).json(result.body);
    }
  );

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/address-suggest', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const zipHint = typeof req.query.zip === 'string' ? req.query.zip : '';
    const result = await executeAddressSuggest({
      query,
      zipHint,
      clientIp,
    });
    if (result.status === 200) {
      res.setHeader('Cache-Control', 'public, max-age=300');
    }
    res.status(result.status).json(result.body);
  });

  app.post('/api/vin-parts-lookup', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = await executeVinPartsLookup({
      body: req.body,
      clientIp,
    });
    res.status(result.status).json(result.body);
  });

  app.get('/api/send-email', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await executeSendEmailStatus({
      authorizationHeader: req.headers.authorization,
      firebaseIdTokenHeader: req.headers['x-firebase-id-token'],
    });
    res.status(result.status).json(result.body);
  });

  app.post('/api/send-email', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = await executeSendEmailPost({
      body: req.body,
      authorizationHeader: req.headers.authorization,
      firebaseIdTokenHeader: req.headers['x-firebase-id-token'],
      clientIp,
    });
    res.status(result.status).json(result.body);
  });

  app.get('/api/stripe-checkout', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await executeStripeCheckoutStatus();
    res.status(result.status).json(result.body);
  });

  app.post('/api/stripe-checkout', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
    const requestOrigin =
      (typeof req.headers.origin === 'string' && req.headers.origin) ||
      `${Array.isArray(proto) ? proto[0] : proto}://${Array.isArray(hostHeader) ? hostHeader[0] : hostHeader}`;

    const result = await executeStripeCheckoutPost({
      body: req.body,
      authorizationHeader: req.headers.authorization,
      firebaseIdTokenHeader: req.headers['x-firebase-id-token'],
      requestOrigin,
      clientIp,
    });
    res.status(result.status).json(result.body);
  });

  app.post('/api/stripe-verify', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await executeStripeVerifyPost({
      body: req.body,
      authorizationHeader: req.headers.authorization,
      firebaseIdTokenHeader: req.headers['x-firebase-id-token'],
    });
    res.status(result.status).json(result.body);
  });

  app.post('/api/notify-booking', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = await executeNotifyBookingPost({
      body: req.body,
      authorizationHeader: req.headers.authorization,
      firebaseIdTokenHeader: req.headers['x-firebase-id-token'],
      clientIp,
    });
    res.status(result.status).json(result.body);
  });

  app.get('/api/owner-integrations', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await executeOwnerIntegrationsGet({
      authorizationHeader: req.headers.authorization,
      firebaseIdTokenHeader: req.headers['x-firebase-id-token'],
    });
    res.status(result.status).json(result.body);
  });

  app.post('/api/owner-integrations', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await executeOwnerIntegrationsPost({
      body: req.body,
      authorizationHeader: req.headers.authorization,
      firebaseIdTokenHeader: req.headers['x-firebase-id-token'],
    });
    res.status(result.status).json(result.body);
  });

  const distDir = path.resolve(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));

  if (!IS_PROD && !hasBuiltDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (IS_PROD || hasBuiltDist) {
    if (!IS_PROD) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`Skip The Shop server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Skip The Shop server:', err);
  process.exit(1);
});
