
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const args = process.argv.slice(2);
  const userFilterIndex = args.indexOf('--user');
  const roleFilterIndex = args.indexOf('--role');
  const centerFilterIndex = args.indexOf('--center');

  const usernameFilter = userFilterIndex !== -1 ? args[userFilterIndex + 1] : null;
  const roleFilter = roleFilterIndex !== -1 ? args[roleFilterIndex + 1] : null;
  const centerFilter = centerFilterIndex !== -1 ? args[centerFilterIndex + 1] : null;

  const where: any = {};
  if (usernameFilter) {
    where.user = { username: { contains: usernameFilter, mode: 'insensitive' } };
  }
  if (roleFilter) {
    where.user = { ...(where.user || {}), role: roleFilter.toUpperCase() };
  }
  if (centerFilter) {
    if (!isNaN(Number(centerFilter))) {
      where.user = { ...(where.user || {}), centerId: Number(centerFilter) };
    } else {
      where.user = {
        ...(where.user || {}),
        center: { code: { contains: centerFilter, mode: 'insensitive' } },
      };
    }
  }

  const credentials = await prisma.itCredentialStore.findMany({
    where,
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          center: {
            select: {
              code: true,
              nameFr: true,
            },
          },
        },
      },
    },
    orderBy: { user: { username: 'asc' } },
  });

  console.log('========================================================================================');
  console.log('MOTAKHARIJIN - IT CREDENTIAL STORE (SECURE CLI RETRIEVAL FOR SYSTEM ADMINISTRATORS)');
  console.log('NOTICE: CLEAR-TEXT PASSWORDS ARE NEVER EXPOSED VIA HTTP API OR WEB DASHBOARDS.');
  console.log('========================================================================================');
  console.log(`Total Records: ${credentials.length}`);
  console.log('----------------------------------------------------------------------------------------');

  if (credentials.length === 0) {
    console.log('No credential records found matching criteria.');
    return;
  }

  const rows = credentials.map((item: any) => ({
    ID: item.user.id,
    Username: item.user.username,
    'Full Name': item.user.fullName,
    Role: item.user.role,
    Center: item.user.center ? item.user.center.code : 'CENTRAL',
    'Clear Password': item.clearPassword,
    'Must Change': item.user.mustChangePassword ? 'YES' : 'NO',
    Active: item.user.isActive ? 'ACTIVE' : 'INACTIVE',
    'Updated At': item.updatedAt ? item.updatedAt.toISOString().slice(0, 19).replace('T', ' ') : '-',
  }));

  console.table(rows);
  console.log('========================================================================================');
}

main()
  .catch((err) => {
    console.error('Fatal CLI Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
