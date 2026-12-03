import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Behind a reverse proxy (Apache mod_proxy on the same VM), every request reaches Node from
  // 127.0.0.1. Trusting the loopback proxy makes req.ip the real client IP taken from the
  // X-Forwarded-For header Apache appends, so rate limiting and the login brute-force lock
  // apply per client instead of to the whole platform at once.
  // Override with TRUST_PROXY (e.g. "loopback, 10.0.0.5") if the proxy runs on another host.
  app.getHttpAdapter().getInstance().set('trust proxy', process.env.TRUST_PROXY || 'loopback');

  // Security HTTP Response Headers
  app.use((req: any, res: any, next: any) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const isDocFileStream = req.url && (req.url.includes('/documents/') && (req.url.includes('/file') || req.url.endsWith('/file')));
    if (!isDocFileStream) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  // Development / LAN origins (frontend on another port during development)
  const isDevOrigin = (origin: string) =>
    /^https?:\/\/localhost(:\d+)?$/.test(origin) ||
    /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin) ||
    /^https?:\/\/192\.168\.\d+\.\d+(:\d+)?$/.test(origin) ||
    /^https?:\/\/10\.\d+\.\d+\.\d+(:\d+)?$/.test(origin);
  const isProduction = process.env.NODE_ENV === 'production';

  // CSRF protection for cookie-based authentication: browsers send an Origin header on every
  // cross-origin request and on same-origin POST/PATCH/DELETE. A state-changing request coming
  // from another site (including sibling *.ufc.dz applications, which SameSite=Lax does not
  // separate) is refused. Requests without Origin (scripts, server-to-server) are unaffected.
  app.use((req: any, res: any, next: any) => {
    const method = String(req.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
    const origin = req.headers?.origin as string | undefined;
    if (!origin) return next();
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = '';
    }
    const requestHost = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '');
    if (originHost && originHost === requestHost) return next();
    if (!isProduction && isDevOrigin(origin)) return next();
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(
      JSON.stringify({ statusCode: 403, message: 'Origine de la requête non autorisée.', error: 'Forbidden' }),
    );
  });

  // Strict CORS policy for frontend client communication
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin) return callback(null, true);
      const isAllowed = isDevOrigin(origin);
      if (isAllowed) {
        return callback(null, true);
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
  });

  // Global validation pipe with whitelisting and type coercion
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Global API prefix
  app.setGlobalPrefix('api');

  const port = process.env.PORT || 4000;
  // HOST=127.0.0.1 in production: only the local reverse proxy (Apache) can reach the API
  const host = process.env.HOST || '0.0.0.0';
  await app.listen(port, host);
  console.log(`[Motakharijin] Backend API running on: http://localhost:${port}/api`);
}
void bootstrap();
