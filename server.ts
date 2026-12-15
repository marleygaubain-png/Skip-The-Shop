import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeVinPartsLookup } from './api/vin-parts-lookup.ts';
import {
  executeOwnerAuthPost,
  executeOwnerAuthStatus,
  verifySessionToken,
} from './api/owner-auth.ts';
import { executeAddressSuggest } from './api/address-suggest.ts';
import { executeSendEmailPost, executeSendEmailStatus } from './api/send-email.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';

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
  // In development, always bind to port 3000 even if the container sets PORT=8080 for nginx.
  if (!IS_PROD) {
    return 3000;
  }
  return Number(process.env.PORT) || 3000;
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
  return '0.0.0.0';
}

const PORT = resolveServerPort();
const HOST = resolveServerHost();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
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

  app.get('/api/owner-auth', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = executeOwnerAuthStatus({
      authorizationHeader: req.headers.authorization,
    });
    res.status(result.status).json(result.body);
  });

  app.post('/api/owner-auth', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = executeOwnerAuthPost({
      body: req.body,
      authorizationHeader: req.headers.authorization,
      clientIp,
    });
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
      verifyToken: verifySessionToken,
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
      verifyToken: verifySessionToken,
    });
    res.status(result.status).json(result.body);
  });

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
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Skip The Shop server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Skip The Shop server:', err);
  process.exit(1);
});
