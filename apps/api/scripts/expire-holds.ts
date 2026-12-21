import { prisma } from '../src/lib/db.js';
import { logger } from '../src/lib/logger.js';
import { expireStaleHolds } from '../src/modules/booking/expiry.js';

async function main() {
  let totalExpired = 0;
  while (true) {
    const expired = await expireStaleHolds({ batchSize: 100 });
    totalExpired += expired;
    if (expired < 100) break;
  }
  logger.info({ totalExpired }, 'Expired stale booking holds');
}

main()
  .catch((err) => {
    logger.error({ err }, 'Failed to expire stale booking holds');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
