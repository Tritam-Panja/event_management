import 'dotenv/config';
import { prisma } from '../src/lib/db.js';

async function main() {
  // Placeholder seed script; domain seed data will be added with schema models.
  await prisma.$queryRaw`SELECT 1`;
  console.log('Seed check completed: database reachable.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
