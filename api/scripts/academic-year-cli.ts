/**
 * MOTAKHARIJIN — Changer l'année universitaire active (CLI d'administration serveur)
 *
 * Rend une année universitaire donnée "courante + ACTIVE", par exemple pour annuler une
 * clôture (rollover) faite par erreur. L'application refuse volontairement de réactiver une
 * année archivée : ce script est l'outil de maintenance prévu pour cela.
 *
 * Il ne supprime JAMAIS d'étudiant ni de document : une année qui contient des étudiants
 * n'est jamais supprimée.
 *
 * Usage :
 *   npm run year:set -- --list
 *   npm run year:set -- --year 2026-2027 [options]
 *   npm run year:set                      (mode interactif)
 *
 * Options :
 *   --year <libellé>          Année à rendre courante et active (ex : 2026-2027)
 *   --list                    Affiche les années (statut, étudiants, règles) et quitte
 *   --others <archive|draft>  Sort des autres années actuellement actives/courantes
 *                             archive (défaut) = ARCHIVED (lecture seule) | draft = DRAFT (inactive)
 *   --delete-empty-later      Supprime les années POSTÉRIEURES à la cible qui ne contiennent
 *                             aucun étudiant (ex : année créée par une clôture faite par erreur)
 *   --create                  Crée l'année cible si elle n'existe pas
 *   --copy-rules              Si l'année cible n'a aucune règle de documents, copie celles de
 *                             l'année actuellement active
 *   --restore-transfers       Remet EN ATTENTE les transferts rejetés automatiquement par la
 *                             clôture qui avait archivé l'année cible
 *   --backup-dir <dossier>    Dossier de la sauvegarde pg_dump (défaut : ./backups)
 *   --no-backup               Ne pas faire de sauvegarde pg_dump avant la modification
 *   --dry-run                 Affiche le plan sans rien modifier
 *   --yes, -y                 Pas de confirmation interactive (sinon il faut retaper le libellé)
 *   --help, -h                Affiche cette aide
 */
import { PrismaClient, Prisma, YearStatus, TransferStatus } from '@prisma/client';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

// ---------------------------------------------------------------- .env
if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

const prisma = new PrismaClient();

// ---------------------------------------------------------------- helpers
function ask(query: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer.trim());
    }),
  );
}

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  return v && !v.startsWith('--') ? v : undefined;
}

/** Sort key of a label such as "2026-2027" (first 4-digit number). */
function yearKey(label: string): number {
  const m = label.match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : 0;
}

const LABEL_RE = /^\d{4}-\d{4}$/;

type YearRow = {
  id: number;
  label: string;
  isCurrent: boolean;
  status: YearStatus;
  archivedAt: Date | null;
  students: number;
  requirements: number;
  importBatches: number;
};

async function loadYears(): Promise<YearRow[]> {
  const years = await prisma.academicYear.findMany({
    include: { _count: { select: { students: true, requirements: true, imports: true } } },
  });
  return years
    .map((y) => ({
      id: y.id,
      label: y.label,
      isCurrent: y.isCurrent,
      status: y.status,
      archivedAt: y.archivedAt,
      students: y._count.students,
      requirements: y._count.requirements,
      importBatches: y._count.imports,
    }))
    .sort((a, b) => yearKey(a.label) - yearKey(b.label) || a.id - b.id);
}

function printYears(years: YearRow[]) {
  console.log('\n  ID   Année        Courante  Statut     Étudiants  Règles docs');
  console.log('  ---  -----------  --------  ---------  ---------  -----------');
  for (const y of years) {
    console.log(
      `  ${String(y.id).padEnd(3)}  ${y.label.padEnd(11)}  ${(y.isCurrent ? 'OUI' : '-').padEnd(8)}  ${y.status.padEnd(9)}  ${String(y.students).padStart(9)}  ${String(y.requirements).padStart(11)}`,
    );
  }
  console.log('');
}

function printHelp() {
  const src = fs.readFileSync(new URL(import.meta.url), 'utf-8');
  const header = src.slice(src.indexOf('/**'), src.indexOf('*/') + 2);
  console.log(header.replace(/^\/\*\*|\*\/$/g, '').replace(/^ \* ?/gm, ''));
}

function backupDatabase(dir: string): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL introuvable (fichier .env).');
  // pg_dump refuse les paramètres propres à Prisma (?schema=…&connection_limit=…)
  const cleanUrl = url.split('?')[0];
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  const file = path.resolve(dir, `motakharijin-before-year-change-${stamp}.dump`);
  const r = spawnSync('pg_dump', ['-Fc', '-f', file, cleanUrl], { stdio: ['ignore', 'inherit', 'pipe'] });
  if (r.error || r.status !== 0) {
    throw new Error(
      `Échec de la sauvegarde pg_dump (${r.error?.message || r.stderr?.toString().trim() || 'code ' + r.status}). ` +
        'Corrigez le problème ou relancez avec --no-backup en connaissance de cause.',
    );
  }
  return file;
}

// ---------------------------------------------------------------- main
async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }

  const yes = args.includes('--yes') || args.includes('-y');
  const dryRun = args.includes('--dry-run');
  const deleteEmptyLater = args.includes('--delete-empty-later');
  const create = args.includes('--create');
  const copyRules = args.includes('--copy-rules');
  const restoreTransfers = args.includes('--restore-transfers');
  const noBackup = args.includes('--no-backup');
  const backupDir = argValue(args, '--backup-dir') || './backups';
  const othersMode = (argValue(args, '--others') || 'archive').toLowerCase();
  if (othersMode !== 'archive' && othersMode !== 'draft') {
    throw new Error(`--others doit valoir "archive" ou "draft" (reçu : "${othersMode}").`);
  }

  console.log('============================================================');
  console.log('   MOTAKHARIJIN - CHANGEMENT DE L\'ANNÉE UNIVERSITAIRE ACTIVE ');
  console.log('============================================================');

  let years = await loadYears();
  printYears(years);
  if (args.includes('--list')) return;

  // ---------------------------------------------------------- target
  let targetLabel = argValue(args, '--year');
  if (!targetLabel) {
    if (yes) throw new Error('--year <libellé> est obligatoire avec --yes.');
    targetLabel = await ask('Année à rendre courante et active (ex : 2026-2027) : ');
  }
  if (!LABEL_RE.test(targetLabel)) {
    throw new Error(`Libellé invalide "${targetLabel}" : format attendu AAAA-AAAA (ex : 2026-2027).`);
  }
  const [y1, y2] = targetLabel.split('-').map(Number);
  if (y2 !== y1 + 1) throw new Error(`Libellé incohérent "${targetLabel}" (la 2e année doit suivre la 1re).`);

  let target = years.find((y) => y.label === targetLabel);
  if (!target && !create) {
    throw new Error(`L'année "${targetLabel}" n'existe pas. Ajoutez --create pour la créer.`);
  }
  const currentActive = years.find((y) => y.isCurrent && y.label !== targetLabel) || null;

  // ---------------------------------------------------------- plan
  const plan: string[] = [];
  if (!target) plan.push(`CRÉER l'année ${targetLabel}`);
  if (!target || !target.isCurrent || target.status !== YearStatus.ACTIVE || target.archivedAt) {
    plan.push(`RENDRE ${targetLabel} courante + ACTIVE (lecture/écriture)`);
  }

  const others = years.filter(
    (y) => y.label !== targetLabel && (y.isCurrent || y.status === YearStatus.ACTIVE),
  );
  const laterEmpty = years.filter((y) => y.label !== targetLabel && yearKey(y.label) > y1 && y.students === 0);
  const toDelete = deleteEmptyLater ? laterEmpty : [];
  const toDeleteIds = new Set(toDelete.map((y) => y.id));

  for (const y of others) {
    if (toDeleteIds.has(y.id)) continue;
    plan.push(
      othersMode === 'archive'
        ? `ARCHIVER ${y.label} (non courante, lecture seule) — ${y.students} étudiant(s)`
        : `PASSER ${y.label} en DRAFT (non courante, inactive) — ${y.students} étudiant(s)`,
    );
  }
  for (const y of toDelete) {
    plan.push(`SUPPRIMER ${y.label} (0 étudiant, ${y.requirements} règle(s), ${y.importBatches} lot(s) d'import)`);
  }
  if (!deleteEmptyLater && laterEmpty.length > 0) {
    console.log(
      `ℹ️  Année(s) postérieure(s) vide(s) conservée(s) : ${laterEmpty.map((y) => y.label).join(', ')} ` +
        '(ajoutez --delete-empty-later pour les supprimer).',
    );
  }

  const targetNeedsRules = !target || target.requirements === 0;
  const rulesSource = currentActive && currentActive.requirements > 0 ? currentActive : null;
  if (copyRules && targetNeedsRules) {
    if (rulesSource) plan.push(`COPIER les ${rulesSource.requirements} règle(s) de documents de ${rulesSource.label}`);
    else console.log('ℹ️  --copy-rules : aucune année active avec des règles à copier.');
  } else if (targetNeedsRules) {
    console.log(
      `⚠️  ${targetLabel} n'a aucune règle de documents : les dossiers ne pourront pas être complétés. ` +
        'Ajoutez --copy-rules ou configurez-les dans l\'administration.',
    );
  }

  // Transfers rejected automatically by the rollover that archived the target year
  let transfersToRestore: { id: number }[] = [];
  if (restoreTransfers && target) {
    const rollover = await prisma.auditLog.findFirst({
      where: {
        action: 'ACADEMIC_YEAR_ROLLOVER',
        metadata: { path: ['previousYear', 'id'], equals: target.id },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (rollover) {
      const t = rollover.createdAt.getTime();
      transfersToRestore = await prisma.transfer.findMany({
        where: {
          status: TransferStatus.REJECTED,
          student: { academicYearId: target.id },
          updatedAt: { gte: new Date(t - 120_000), lte: new Date(t + 120_000) },
        },
        select: { id: true },
      });
      plan.push(
        `REMETTRE EN ATTENTE ${transfersToRestore.length} transfert(s) rejeté(s) par la clôture du ${rollover.createdAt.toISOString()}`,
      );
    } else {
      console.log(`ℹ️  --restore-transfers : aucune clôture enregistrée ayant archivé ${targetLabel}.`);
    }
  }

  if (plan.length === 0) {
    console.log(`✅ ${targetLabel} est déjà l'année courante et active. Rien à faire.`);
    return;
  }

  console.log('PLAN :');
  plan.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
  console.log('  Aucun étudiant, document ni décision ne sera supprimé.\n');

  if (dryRun) {
    console.log('--dry-run : aucune modification effectuée.');
    return;
  }

  // ---------------------------------------------------------- confirmation
  if (!yes) {
    const typed = await ask(`Pour confirmer, retapez le libellé de l'année cible (${targetLabel}) : `);
    if (typed !== targetLabel) {
      console.log('Annulé : le libellé ne correspond pas. Aucune modification.');
      return;
    }
  }

  // ---------------------------------------------------------- backup
  if (!noBackup) {
    console.log('Sauvegarde de la base (pg_dump)…');
    const file = backupDatabase(backupDir);
    console.log(`✅ Sauvegarde : ${file}`);
  } else {
    console.log('⚠️  --no-backup : aucune sauvegarde effectuée.');
  }

  // ---------------------------------------------------------- execute (single transaction)
  const result = await prisma.$transaction(
    async (tx) => {
      // Same lock as the application's archival/rollover (FOR UPDATE on AcademicYear rows)
      await tx.$queryRawUnsafe('SELECT id FROM "AcademicYear" FOR UPDATE');

      // Re-read inside the lock and re-check the safety rule
      const fresh = await tx.academicYear.findMany({
        include: { _count: { select: { students: true } } },
      });
      for (const y of toDelete) {
        const f = fresh.find((x) => x.id === y.id);
        if (f && f._count.students > 0) {
          throw new Error(`Abandon : ${y.label} contient maintenant ${f._count.students} étudiant(s).`);
        }
      }

      for (const y of toDelete) {
        await tx.requirement.deleteMany({ where: { academicYearId: y.id } });
        await tx.importBatch.deleteMany({ where: { academicYearId: y.id } });
        await tx.academicYear.delete({ where: { id: y.id } });
      }

      for (const y of others) {
        if (toDeleteIds.has(y.id)) continue;
        await tx.academicYear.update({
          where: { id: y.id },
          data:
            othersMode === 'archive'
              ? { isCurrent: false, status: YearStatus.ARCHIVED, archivedAt: y.archivedAt ?? new Date() }
              : { isCurrent: false, status: YearStatus.DRAFT, archivedAt: null },
        });
      }

      let targetRow = fresh.find((x) => x.label === targetLabel);
      if (!targetRow) {
        targetRow = { ...(await tx.academicYear.create({ data: { label: targetLabel!, isCurrent: false, status: YearStatus.DRAFT } })), _count: { students: 0 } };
      }

      if (copyRules && targetNeedsRules && rulesSource) {
        const rules = await tx.requirement.findMany({ where: { academicYearId: rulesSource.id } });
        for (const r of rules) {
          await tx.requirement.create({
            data: {
              academicYearId: targetRow.id,
              level: r.level,
              specialty: r.specialty,
              documentTypeId: r.documentTypeId,
              isRequired: r.isRequired,
            },
          });
        }
      }

      // Exactly one current year: clear any remaining flag, then set the target
      await tx.academicYear.updateMany({ where: { isCurrent: true, id: { not: targetRow.id } }, data: { isCurrent: false } });
      await tx.academicYear.update({
        where: { id: targetRow.id },
        data: { isCurrent: true, status: YearStatus.ACTIVE, archivedAt: null },
      });

      let restored = 0;
      if (transfersToRestore.length > 0) {
        const r = await tx.transfer.updateMany({
          where: { id: { in: transfersToRestore.map((t) => t.id) }, status: TransferStatus.REJECTED },
          data: { status: TransferStatus.PENDING },
        });
        restored = r.count;
      }

      const currentCount = await tx.academicYear.count({ where: { isCurrent: true } });
      if (currentCount !== 1) throw new Error(`Abandon : ${currentCount} année(s) courante(s) au lieu d'une.`);

      await tx.auditLog.create({
        data: {
          action: 'ACADEMIC_YEAR_SET_BY_CLI',
          entityType: 'AcademicYear',
          entityId: String(targetRow.id),
          metadata: {
            targetYear: targetLabel,
            othersMode,
            deletedYears: toDelete.map((y) => y.label),
            otherYearsChanged: others.filter((y) => !toDeleteIds.has(y.id)).map((y) => y.label),
            restoredTransfers: restored,
            plan,
            executedAt: new Date().toISOString(),
          } as Prisma.InputJsonValue,
        },
      });
      return { restored };
    },
    { timeout: 60_000 },
  );

  years = await loadYears();
  printYears(years);
  console.log(`✅ ${targetLabel} est maintenant l'année courante et active.`);
  if (result.restored > 0) console.log(`✅ ${result.restored} transfert(s) remis en attente.`);
  console.log('Opération enregistrée dans le journal d\'audit (ACADEMIC_YEAR_SET_BY_CLI).');
}

main()
  .catch((err) => {
    console.error(`\n❌ ${err?.message || err}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
