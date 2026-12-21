import { prisma } from '../src/lib/db.js';
import { generateSlotsForRange } from '../src/modules/availability/service.js';

async function main() {
  const daysArgIdx = process.argv.indexOf('--days');
  const days =
    daysArgIdx !== -1 && process.argv[daysArgIdx + 1]
      ? Number(process.argv[daysArgIdx + 1])
      : undefined;

  const result = await generateSlotsForRange({ days });
  console.log(`[slots:generate] Created ${result.createdCount} new slot(s).`);
}

main()
  .catch((err) => {
    console.error('slots:generate failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
