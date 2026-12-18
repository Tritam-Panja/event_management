import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getEnv } from '../src/lib/env.js';
import { prisma } from '../src/lib/db.js';

const DISALLOWED_PROD_PASSWORDS = new Set([
  'changeme123!',
  'password1234',
  'admin1234567',
  'admin12345678',
  '123456789012',
]);

function readArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

async function main() {
  const env = getEnv();

  const rawEmail = readArg('--email') ?? env.ADMIN_EMAIL;
  const rawPassword = readArg('--password') ?? env.ADMIN_PASSWORD;
  const name = (readArg('--name') ?? 'Platform Admin').trim();

  const email = z.string().trim().email('Invalid email address').parse(rawEmail).toLowerCase();
  const password = z
    .string()
    .min(12, 'Admin password must be at least 12 characters')
    .parse(rawPassword);

  if (
    env.NODE_ENV === 'production' &&
    DISALLOWED_PROD_PASSWORDS.has(password.trim().toLowerCase())
  ) {
    throw new Error('Refusing to use a placeholder or default password in production');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      role: 'ADMIN',
      name,
      passwordHash,
      isActive: true,
    },
    create: {
      role: 'ADMIN',
      name,
      email,
      passwordHash,
      isActive: true,
    },
  });

  console.log(`Admin user ready: ${admin.email} (id: ${admin.id})`);
}

main()
  .catch((error) => {
    console.error('create-admin failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
