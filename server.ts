import 'dotenv/config';
import http from 'http';
import path from 'path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { initializeDatabase, UPLOADS_DIR } from './server/db';
import { setupWebSocketServer } from './server/ws';
import { authRouter } from './server/routes/auth';
import { socialRouter } from './server/routes/social';
import { developerRouter } from './server/routes/developer';
import { messagingRouter } from './server/routes/messaging';
import { adminRouter } from './server/routes/admin';

async function startServer() {
  initializeDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Secure static serving for uploaded media
  app.use('/uploads', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  }, express.static(UPLOADS_DIR));

  // API routes
  app.use('/api/auth', authRouter);
  app.use('/api', socialRouter);
  app.use('/api', developerRouter);
  app.use('/api', messagingRouter);
  app.use('/api/admin', adminRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'programmers-hub' });
  });

  const httpServer = http.createServer(app);
  setupWebSocketServer(httpServer);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT || 3000);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PROGRAMMERS HUB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
