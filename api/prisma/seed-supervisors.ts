import { PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

function formatSupervisorName(code: string): string {
  const parts = code.toLowerCase().split('_');
  const capitalized = parts
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
  return `Superviseur ${capitalized}`;
}

export async function seedAllSupervisors(prismaClient: PrismaClient = prisma) {
  console.log('[SEED] Starting creation of all Center Supervisors (SUPER_OPERATOR)...');

  const passwordHash = await argon2.hash('Ufc@2026');
  const centers = await prismaClient.center.findMany({
    orderBy: { id: 'asc' },
  });

  if (centers.length === 0) {
    console.warn('[SEED] No centers found in database. Please run main seed first.');
    return { total: 0, created: 0, updated: 0 };
  }

  let createdCount = 0;
  let updatedCount = 0;

  for (const center of centers) {
    const slug = center.code.toLowerCase();
    const username = `superviseur.${slug}`;
    const fullName = formatSupervisorName(center.code);

    const existingUser = await prismaClient.user.findUnique({
      where: { username },
    });

    if (existingUser) {
      await prismaClient.user.update({
        where: { username },
        data: {
          role: Role.SUPER_OPERATOR,
          centerId: center.id,
          isActive: true,
          email: null,
        },
      });
      updatedCount++;
    } else {
      await prismaClient.user.create({
        data: {
          username,
          email: null,
          fullName,
          passwordHash,
          role: Role.SUPER_OPERATOR,
          centerId: center.id,
          isActive: true,
        },
      });
      createdCount++;
    }
  }

  console.log('[SEED] Finished seeding Center Supervisors.');
  console.log(`[SEED] Centers: ${centers.length} | Created: ${createdCount} | Updated: ${updatedCount}`);
  console.log('[SEED] Default credentials: username = superviseur.<center_code> | password = Ufc@2026');

  return { total: centers.length, created: createdCount, updated: updatedCount };
}

seedAllSupervisors()
  .catch((err) => {
    console.error('[SEED] Failed to seed supervisors:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
