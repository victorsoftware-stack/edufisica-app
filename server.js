import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' https://apis.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: https://lh3.googleusercontent.com",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com wss://*.firebaseio.com",
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // OWASP A02, A03, A05: Security headers
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP_DIRECTIVES);
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    // Required so Firebase signInWithPopup can communicate across popups safely
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  // OWASP A01: Block path traversal and direct access to hidden/config/source files
  app.use((req, res, next) => {
    const rawPath = req.path || '';
    if (
      rawPath.includes('..') ||
      rawPath.includes('\0') ||
      /\/\./.test(rawPath) ||
      /\.(env|json|rules|lock|mjs|cjs|jsx|ts|tsx)$/i.test(rawPath)
    ) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    return next();
  });

  app.use(
    express.static(path.join(__dirname, 'dist'), {
      dotfiles: 'deny',
      etag: true,
      maxAge: '1h',
    })
  );

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Reject unsupported methods on /api/health
  app.all('/api/health', (_req, res) => {
    res.status(405).json({ error: 'Método no permitido' });
  });

  // OWASP A01 / A09: Explicit JSON 404 for unknown API routes (never return HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Recurso no encontrado' });
  });

  // SPA fallback for frontend routes
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });

  // OWASP A09: Safe error handler without leaking stack traces
  app.use((err, _req, res, _next) => {
    console.error('Server error:', err?.message || 'Unknown error');
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const app = createApp();
  const PORT = process.env.PORT || 8080;
  const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
  app.listen(PORT, host, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}
