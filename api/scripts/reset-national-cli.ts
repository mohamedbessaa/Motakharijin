import { PrismaClient, YearStatus } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

// 1. Auto-load .env configuration if present
if (fs.existsSync('.env')) {
  const envContent = fs.readFileSync('.env', 'utf-8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

const prisma = new PrismaClient();

// Configure base storage directory
const configuredStorage = process.env.LOCAL_STORAGE_PATH || './uploads/documents';
const baseStorageDir = path.isAbsolute(configuredStorage)
  ? configuredStorage
  : path.resolve(process.cwd(), configuredStorage);

function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans.trim());
    }),
  );
}

interface TargetOptions {
  deleteStudents: boolean;
  deleteDocuments: boolean;
  deleteComments: boolean;
  deleteTransfers: boolean;
}

async function main() {
  const args = process.argv.slice(2);
  const isForce = args.includes('--force') || args.includes('--yes') || args.includes('-y');
  const isDryRun = args.includes('--dry-run');
  const isAllYears = args.includes('--all-years');
  const yearArgIdx = args.indexOf('--year');
  const specifiedYearLabel = yearArgIdx !== -1 ? args[yearArgIdx + 1] : null;

  // Granular deletion flags
  const hasStudentsFlag = args.includes('--students');
  const hasDocumentsFlag = args.includes('--documents') || args.includes('--docs');
  const hasCommentsFlag = args.includes('--comments');
  const hasTransfersFlag = args.includes('--transfers');
  const hasAllFlag = args.includes('--all') || args.includes('--total');

  console.log('============================================================');
  console.log('   MOTAKHARIJIN - REINITIALISATION MODULAIRE & NATIONALE    ');
  console.log('============================================================');

  // Fetch available academic years
  const availableYears = await prisma.academicYear.findMany({
    orderBy: { createdAt: 'desc' },
    select: { id: true, label: true, isCurrent: true, status: true },
  });

  if (availableYears.length === 0) {
    console.error('Erreur: Aucune campagne academique trouvee dans la base de donnees.');
    process.exit(1);
  }

  // Determine target academic year(s)
  let targetYearIds: number[] = [];
  let targetYearLabels: string[] = [];

  if (isAllYears) {
    targetYearIds = availableYears.map((y) => y.id);
    targetYearLabels = availableYears.map((y) => y.label);
  } else if (specifiedYearLabel) {
    const foundYear = availableYears.find((y) => y.label.toLowerCase() === specifiedYearLabel.toLowerCase());
    if (!foundYear) {
      console.error(`Erreur: La campagne academique "${specifiedYearLabel}" est introuvable.`);
      console.log('Annees disponibles : ' + availableYears.map((y) => y.label).join(', '));
      process.exit(1);
    }
    targetYearIds = [foundYear.id];
    targetYearLabels = [foundYear.label];
  } else if (isForce) {
    // If running with --yes/--force and no year given, default to active year
    const active = availableYears.find((y) => y.isCurrent && y.status === YearStatus.ACTIVE) || availableYears[0];
    targetYearIds = [active.id];
    targetYearLabels = [active.label];
  } else {
    // Interactive selection of academic year
    console.log('\nCampagnes academiques disponibles :');
    availableYears.forEach((y, idx) => {
      const tag = y.isCurrent ? ' [ACTIVE / COURANTE]' : ` [${y.status}]`;
      console.log(`  [${idx + 1}] ${y.label}${tag}`);
    });

    const activeIdx = availableYears.findIndex((y) => y.isCurrent && y.status === YearStatus.ACTIVE);
    const defaultIdx = activeIdx !== -1 ? activeIdx + 1 : 1;

    const chosen = await askQuestion(`\nChoisissez l'annee academique a cibler (1-${availableYears.length}) [defaut: ${defaultIdx}]: `);
    const selectedNum = chosen ? parseInt(chosen, 10) : defaultIdx;

    if (isNaN(selectedNum) || selectedNum < 1 || selectedNum > availableYears.length) {
      console.error('Choix invalide. Annulation.');
      process.exit(1);
    }

    const selectedYear = availableYears[selectedNum - 1];
    targetYearIds = [selectedYear.id];
    targetYearLabels = [selectedYear.label];
  }

  // Determine targets to delete
  let targets: TargetOptions = {
    deleteStudents: false,
    deleteDocuments: false,
    deleteComments: false,
    deleteTransfers: false,
  };

  const hasAnyFlag = hasStudentsFlag || hasDocumentsFlag || hasCommentsFlag || hasTransfersFlag || hasAllFlag;

  if (hasAnyFlag) {
    if (hasAllFlag) {
      targets.deleteStudents = true;
      targets.deleteDocuments = true;
      targets.deleteComments = true;
      targets.deleteTransfers = true;
    } else {
      targets.deleteStudents = hasStudentsFlag;
      targets.deleteDocuments = hasDocumentsFlag;
      targets.deleteComments = hasCommentsFlag;
      targets.deleteTransfers = hasTransfersFlag;
    }
  } else {
    // Interactive menu of what to delete
    console.log('\nQue souhaitez-vous reinitialiser / supprimer ?');
    console.log('  [1] Documents uniquement (fichiers physiques scans + liaisons)');
    console.log('  [2] Commentaires d\'audit uniquement');
    console.log('  [3] Demandes de transfert uniquement');
    console.log('  [4] Dossiers etudiants (inclut documents, commentaires et transferts)');
    console.log('  [5] Tout supprimer (Reinitialisation Totale de la campagne)');
    console.log('  [6] Combinaison personnalisee (ex: documents et commentaires)');

    const choice = await askQuestion('\nVotre choix (1-5 ou 6) [defaut: 5]: ');
    const chosenOption = choice || '5';

    if (chosenOption === '1') {
      targets.deleteDocuments = true;
    } else if (chosenOption === '2') {
      targets.deleteComments = true;
    } else if (chosenOption === '3') {
      targets.deleteTransfers = true;
    } else if (chosenOption === '4') {
      targets.deleteStudents = true;
      targets.deleteDocuments = true;
      targets.deleteComments = true;
      targets.deleteTransfers = true;
    } else if (chosenOption === '5') {
      targets.deleteStudents = true;
      targets.deleteDocuments = true;
      targets.deleteComments = true;
      targets.deleteTransfers = true;
    } else if (chosenOption === '6') {
      console.log('Entrez les numeros separes par des virgules (1=Documents, 2=Commentaires, 3=Transferts, 4=Etudiants)');
      const custom = await askQuestion('Selection : ');
      const parts = custom.split(',').map((p) => p.trim());
      targets.deleteDocuments = parts.includes('1') || parts.includes('4');
      targets.deleteComments = parts.includes('2') || parts.includes('4');
      targets.deleteTransfers = parts.includes('3') || parts.includes('4');
      targets.deleteStudents = parts.includes('4');
    } else {
      console.error('Choix non reconnu. Annulation.');
      process.exit(1);
    }
  }

  // If students are deleted, documents, comments, and transfers must be purged to maintain clean state
  if (targets.deleteStudents) {
    targets.deleteDocuments = true;
    targets.deleteComments = true;
    targets.deleteTransfers = true;
  }

  const studentWhere = { academicYearId: { in: targetYearIds } };
  const batchWhere = { academicYearId: { in: targetYearIds } };

  console.log('\n------------------------------------------------------------');
  console.log(`Campagne academique ciblee   : ${targetYearLabels.join(', ')}`);
  console.log('Elements selectionnes pour suppression :');
  console.log(`  - Documents & Scans        : ${targets.deleteDocuments ? 'OUI' : 'NON'}`);
  console.log(`  - Commentaires d'audit     : ${targets.deleteComments ? 'OUI' : 'NON'}`);
  console.log(`  - Demandes de transfert    : ${targets.deleteTransfers ? 'OUI' : 'NON'}`);
  console.log(`  - Dossiers etudiants       : ${targets.deleteStudents ? 'OUI (Suppression complete)' : 'NON (Dossiers conserves)'}`);
  console.log('------------------------------------------------------------');

  // Count existing records
  const [
    totalStudents,
    validatedStudents,
    rejectedStudents,
    totalDocuments,
    totalComments,
    totalTransfers,
    totalBatches,
  ] = await Promise.all([
    prisma.student.count({ where: studentWhere }),
    prisma.student.count({ where: { ...studentWhere, validationStatus: 'VALIDATED' } }),
    prisma.student.count({ where: { ...studentWhere, validationStatus: 'REJECTED' } }),
    prisma.studentDocument.count({ where: { student: studentWhere } }),
    prisma.studentComment.count({ where: { student: studentWhere } }),
    prisma.transfer.count({ where: { student: studentWhere } }),
    (prisma as any).importBatch?.count({ where: batchWhere }).catch(() => 0),
  ]);

  console.log('Impact evalue :');
  if (targets.deleteStudents) {
    console.log(`  - Etudiants a supprimer    : ${totalStudents} (dont ${validatedStudents} valides, ${rejectedStudents} rejetes)`);
    console.log(`  - Lots d'importation Excel : ${totalBatches}`);
  }
  if (targets.deleteDocuments) {
    console.log(`  - Documents a supprimer    : ${totalDocuments}`);
  }
  if (targets.deleteComments) {
    console.log(`  - Commentaires a purger    : ${totalComments}`);
  }
  if (targets.deleteTransfers) {
    console.log(`  - Transferts a purger      : ${totalTransfers}`);
  }

  if (isDryRun) {
    console.log('\n[MODE DRY-RUN] Simulation achevee : Aucune donnee n\'a ete modifiee.');
    await prisma.$disconnect();
    return;
  }

  // Safety confirmation prompt
  if (!isForce) {
    console.log('\nAVERTISSEMENT : Cette operation est irreversible.');
    const answer = await askQuestion('Pour executer la suppression, tapez "CONFIRMER" : ');
    if (answer !== 'CONFIRMER') {
      console.log('Operation annulee par l\'utilisateur.');
      await prisma.$disconnect();
      return;
    }
  }

  console.log('\nExecution en cours...');

  // 1. Delete physical documents if requested
  let deletedPhysicalFiles = 0;
  if (targets.deleteDocuments) {
    const docs = await prisma.studentDocument.findMany({
      where: { student: studentWhere },
      select: { storagePath: true },
    });

    for (const doc of docs) {
      if (!doc.storagePath) continue;
      try {
        const normalizedKey = doc.storagePath.replace(/\\/g, '/');
        const segments = normalizedKey.split('/').filter((s) => s && s !== '.' && s !== '..');
        const absoluteFilePath = path.resolve(baseStorageDir, ...segments);

        if (fs.existsSync(absoluteFilePath)) {
          fs.unlinkSync(absoluteFilePath);
          deletedPhysicalFiles++;
        }
      } catch {
        // Continue if file already removed
      }
    }

    const deletedDocsDb = await prisma.studentDocument.deleteMany({
      where: { student: studentWhere },
    });
    console.log(`  -> Documents supprimes : ${deletedDocsDb.count} base de donnees, ${deletedPhysicalFiles} fichiers disques.`);

    // If students are not deleted, update their completenessStatus to RED
    if (!targets.deleteStudents) {
      await prisma.student.updateMany({
        where: studentWhere,
        data: { completenessStatus: 'RED' },
      });
      console.log('  -> Statut de completude des etudiants reinitialise a ROUGE.');
    }
  }

  // 2. Delete comments if requested
  if (targets.deleteComments) {
    const deletedCommentsDb = await prisma.studentComment.deleteMany({
      where: { student: studentWhere },
    });
    console.log(`  -> Commentaires supprimes : ${deletedCommentsDb.count}`);
  }

  // 3. Delete transfers if requested
  if (targets.deleteTransfers) {
    const deletedTransfersDb = await prisma.transfer.deleteMany({
      where: { student: studentWhere },
    });
    console.log(`  -> Transferts supprimes : ${deletedTransfersDb.count}`);
  }

  // 4. Delete students if requested
  let deletedStudentsCount = 0;
  let deletedBatchesCount = 0;
  if (targets.deleteStudents) {
    const [deletedStudentsDb, deletedBatchesDb] = await Promise.all([
      prisma.student.deleteMany({ where: studentWhere }),
      (prisma as any).importBatch?.deleteMany({ where: batchWhere }).catch(() => ({ count: 0 })),
    ]);
    deletedStudentsCount = deletedStudentsDb.count;
    deletedBatchesCount = deletedBatchesDb?.count || 0;
    console.log(`  -> Etudiants supprimes : ${deletedStudentsCount}`);
    console.log(`  -> Lots d'import supprimes : ${deletedBatchesCount}`);
  }

  // 5. Audit Trail
  await prisma.auditLog.create({
    data: {
      action: targets.deleteStudents ? 'GLOBAL_VAULT_RESET_TOTAL' : 'GLOBAL_VAULT_RESET_PARTIAL',
      entityType: 'AcademicYear',
      entityId: targetYearIds.join(','),
      metadata: {
        campaigns: targetYearLabels,
        targets,
        deletedStudentsCount,
        deletedDocumentsCount: targets.deleteDocuments ? totalDocuments : 0,
        deletedPhysicalFilesCount: deletedPhysicalFiles,
        deletedBatchesCount,
        executedBy: 'CLI_ADMIN_SCRIPT',
        executedAt: new Date().toISOString(),
      },
    },
  });

  console.log('\n============================================================');
  console.log('               SUPPRESSION TERMINEE AVEC SUCCES             ');
  console.log('============================================================\n');

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error('Erreur fatale:', e);
  await prisma.$disconnect();
  process.exit(1);
});
