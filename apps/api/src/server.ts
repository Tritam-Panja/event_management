import { createApp } from './app.js';
import { getEnv } from './lib/env.js';
import { prisma } from './lib/db.js';
import { logger } from './lib/logger.js';

const env = getEnv();
const app = createApp(env);

const server = app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      nodeEnv: env.NODE_ENV,
      corsMode: env.CORS_ORIGINS.length > 0 ? 'cors' : 'same-origin',
    },
    'API server listening',
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutting down API server');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
