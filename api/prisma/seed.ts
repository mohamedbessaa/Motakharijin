import {
    PrismaClient,
    Role,
    YearStatus,
    DegreeLevel,
} from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const OFFICIAL_CENTERS = [
    { code: 'ADRAR', nameFr: 'Centre Adrar', nameAr: 'مركز أدرار' },
    { code: 'CHLEF', nameFr: 'Chlef Centre', nameAr: 'مركز الشلف' },
    { code: 'LAGHOUAT', nameFr: 'Centre Laghouat', nameAr: 'مركز الاغواط' },
    { code: 'OUM_EL_BOUAGHI', nameFr: 'Centre Oum El Bouaghi', nameAr: 'مركز أم البواقي' },
    { code: 'BATNA', nameFr: 'Centre de Batna', nameAr: 'مركز باتنة' },
    { code: 'BEJAIA', nameFr: 'Béjaïa Centre', nameAr: 'مركز بجاية' },
    { code: 'BISKRA', nameFr: 'Centre de Biskra', nameAr: 'مركز بسكرة' },
    { code: 'BECHAR', nameFr: 'Centre Bechar', nameAr: 'مركز بشار' },
    { code: 'BLIDA', nameFr: 'Centre de Blida', nameAr: 'مركز البليدة' },
    { code: 'BOUIRA', nameFr: 'Centre Bouira', nameAr: 'مركز البويرة' },
    { code: 'TAMANRASSET', nameFr: 'Centre Tamanrasset', nameAr: 'مركز تمنراست' },
    { code: 'TEBESSA', nameFr: 'Centre de Tébessa', nameAr: 'مركز تبسة' },
    { code: 'TLEMCEN', nameFr: 'Centre Tlemcen', nameAr: 'مركز تلمسان' },
    { code: 'TIARET', nameFr: 'Centre Tiaret', nameAr: 'مركز تيارت' },
    { code: 'TIZI_OUZOU', nameFr: 'Centre Tizi Ouzou', nameAr: 'مركز تيزي وزو' },
    { code: 'ALGER_EST', nameFr: 'Alger Centre Est / Université Centrale', nameAr: 'مركز الجزائر شرق / الجامعة المركزية' },
    { code: 'ALGER_NORD', nameFr: 'Nord Alger Centre / Bouzareah', nameAr: 'مركز الجزائر شمال / بوزريعة' },
    { code: 'BAB_EZZOUAR', nameFr: 'Centre Bab Ezzouar, Algérie', nameAr: 'مركز باب الزوار / الجزائر' },
    { code: 'BEN_AKNOUN', nameFr: 'Centre Ben Aknoun / Algérie', nameAr: 'مركز بن عكنون / الجزائر' },
    { code: 'CAROUBIER', nameFr: 'Centre de Caroubier, Algérie', nameAr: 'مركز خروبة / الجزائر' },
    { code: 'DJELFA', nameFr: 'Djelfa Centre', nameAr: 'مركز الجلفة' },
    { code: 'JIJEL', nameFr: 'Centre Jijel', nameAr: 'مركز جيجل' },
    { code: 'SETIF', nameFr: 'Sétif Centre', nameAr: 'مركز سطيف' },
    { code: 'SAIDA', nameFr: 'Centre Saeeda', nameAr: 'مركز سعيدة' },
    { code: 'SKIKDA', nameFr: 'Centre de Skikda', nameAr: 'مركز سكيكدة' },
    { code: 'SIDI_BEL_ABBES', nameFr: 'Centre Sidi Bel Abbès', nameAr: 'مركز سيدي بلعباس' },
    { code: 'ANNABA', nameFr: 'Centre Annaba', nameAr: 'مركز عنابة' },
    { code: 'GUELMA', nameFr: 'Centre Guelma', nameAr: 'مركز قالمة' },
    { code: 'CONSTANTINE', nameFr: 'Centre de Constantine', nameAr: 'مركز قسنطينة' },
    { code: 'MEDEA', nameFr: 'Centre Médéa', nameAr: 'مركز المدية' },
    { code: 'MOSTAGANEM', nameFr: 'Centre Mostaganem', nameAr: 'مركز مستغانم' },
    { code: 'MSILA', nameFr: "Centre de M'sila", nameAr: 'مركز المسيلة' },
    { code: 'MASCARA', nameFr: 'Centre MASCARA', nameAr: 'مركز معسكر' },
    { code: 'OUARGLA', nameFr: 'Centre Ouargla', nameAr: 'مركز ورقلة' },
    { code: 'ORAN', nameFr: "Centre d'Oran", nameAr: 'مركز وهران' },
    { code: 'EL_BAYADH', nameFr: 'Centre El Bayadh', nameAr: 'مركز البيض' },
    { code: 'ILLIZI', nameFr: 'Centre Illizi', nameAr: 'مركز إليزي' },
    { code: 'BORDJ_BOU_ARRERIDJ', nameFr: 'Centre Bordj Bou Arreridj', nameAr: 'مركز برج بوعريريج' },
    { code: 'BOUMERDES', nameFr: 'Centre de Boumerdès', nameAr: 'مركز بومرداس' },
    { code: 'EL_TARF', nameFr: 'Centre Al-Tarf', nameAr: 'مركز الطارف' },
    { code: 'TINDOUF', nameFr: 'Centre Tindouf', nameAr: 'مركز تيندوف' },
    { code: 'TISSEMSILT', nameFr: 'Centre Tissemsilt', nameAr: 'مركز تيسمسيلت' },
    { code: 'EL_OUED', nameFr: 'Centre El Oued', nameAr: 'مركز الوادي' },
    { code: 'KHENCHELA', nameFr: 'Centre Khenchela', nameAr: 'مركز خنشلة' },
    { code: 'SOUK_AHRAS', nameFr: 'Centre Souk Ahras', nameAr: 'مركز سوق أهراس' },
    { code: 'TIPAZA', nameFr: 'Centre Tipaza', nameAr: 'مركز تيبازة' },
    { code: 'MILA', nameFr: 'Centre Mila', nameAr: 'مركز ميلة' },
    { code: 'AIN_DEFLA', nameFr: 'Centre Aïn Defla', nameAr: 'مركز عين الدفلى' },
    { code: 'KHAMIS_MILIANA', nameFr: 'Centre Khamis Miliana / Aïn Defla', nameAr: 'مركز خميس مليانة / عين الدفلى' },
    { code: 'NAAMA', nameFr: 'Centre Naâma', nameAr: 'مركز النعامة' },
    { code: 'AIN_TEMOUCHENT', nameFr: 'Centre Aïn Témouchent', nameAr: 'مركز عين تموشنت' },
    { code: 'GHARDAIA', nameFr: 'Centre de Ghardaïa', nameAr: 'مركز غرداية' },
    { code: 'RELIZANE', nameFr: 'Centre Relizane', nameAr: 'مركز غليزان' },
    { code: 'TOUGGOURT', nameFr: 'Centre Touggourt', nameAr: 'مركز تقرت' },
];

const OFFICIAL_SPECIALTIES = [
    // L3 Specialties
    { code: 'L3_ANGLAIS', nameFr: 'Anglais technique', nameAr: 'الإنجليزية التقنية', level: DegreeLevel.L3, domainAr: 'آداب و لغات أجنبية' },
    { code: 'L3_COMMUNICATION', nameFr: 'Communication', nameAr: 'اتصال', level: DegreeLevel.L3, domainAr: 'علوم إنسانية و إجتماعية' },
    { code: 'L3_COMPTABILITE', nameFr: 'Comptabilité', nameAr: 'محاسبة', level: DegreeLevel.L3, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'L3_COMPTA_FINANCE', nameFr: 'Comptabilité et finance', nameAr: 'محاسبة ومالية', level: DegreeLevel.L3, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'L3_DROIT_PRIVE', nameFr: 'Droit privé', nameAr: 'قانون خاص', level: DegreeLevel.L3, domainAr: 'حقوق و علوم سياسية' },
    { code: 'L3_DROIT_PUBLIC', nameFr: 'Droit public', nameAr: 'قانون عام', level: DegreeLevel.L3, domainAr: 'حقوق و علوم سياسية' },
    { code: 'L3_GESTION_PUBLIQUE', nameFr: 'Gestion publique', nameAr: 'تسيير عمومي', level: DegreeLevel.L3, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'L3_INFORMATION', nameFr: 'Information', nameAr: 'إعلام', level: DegreeLevel.L3, domainAr: 'علوم إنسانية و إجتماعية' },
    { code: 'L3_LANGUE_ANGLAISE', nameFr: 'Langue anglaise', nameAr: 'اللغة الإنجليزية', level: DegreeLevel.L3, domainAr: 'آداب و لغات أجنبية' },
    { code: 'L3_MANAGEMENT', nameFr: 'Management', nameAr: 'إدارة وتسيير', level: DegreeLevel.L3, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'L3_RH', nameFr: 'Management des ressources humaines', nameAr: 'إدارة الموارد البشرية', level: DegreeLevel.L3, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },

    // M2 Specialties
    { code: 'M2_ANGLAIS_MGMT', nameFr: 'Anglais technique pour le managment', nameAr: 'الإنجليزية التقنية للتسيير', level: DegreeLevel.M2, domainAr: 'آداب و لغات أجنبية' },
    { code: 'M2_COM_PUB', nameFr: 'Communication et relations publiques', nameAr: 'الاتصال والعلاقات العامة', level: DegreeLevel.M2, domainAr: 'علوم إنسانية و إجتماعية' },
    { code: 'M2_COMPTABILITE', nameFr: 'Comptabilité', nameAr: 'محاسبة', level: DegreeLevel.M2, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'M2_DIDACTIQUE', nameFr: 'Didactique des langues étrangères', nameAr: 'تعليمية اللغات الأجنبية', level: DegreeLevel.M2, domainAr: 'آداب و لغات أجنبية' },
    { code: 'M2_DROIT_PENAL', nameFr: 'Droit pénal et des sciences criminelles', nameAr: 'قانون جنائي وعلوم جنائية', level: DegreeLevel.M2, domainAr: 'حقوق و علوم سياسية' },
    { code: 'M2_DROIT_ADMIN', nameFr: 'Droit administratif', nameAr: 'قانون إداري', level: DegreeLevel.M2, domainAr: 'حقوق و علوم سياسية' },
    { code: 'M2_DROIT_AFFAIRES', nameFr: 'Droit des affaires', nameAr: 'قانون الأعمال', level: DegreeLevel.M2, domainAr: 'حقوق و علوم سياسية' },
    { code: 'M2_DROIT_TRAVAIL', nameFr: 'Droit du travail et de la sécurité social', nameAr: 'قانون العمل والضمان الاجتماعي', level: DegreeLevel.M2, domainAr: 'حقوق و علوم سياسية' },
    { code: 'M2_GESTION_PUBLIQUE', nameFr: 'Gestion publique', nameAr: 'تسيير عمومي', level: DegreeLevel.M2, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'M2_MGMT_ORGS', nameFr: 'Management des organisations', nameAr: 'تسيير المؤسسات', level: DegreeLevel.M2, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'M2_MGMT_ELECTRONIQUE', nameFr: 'Management électronique', nameAr: 'التسيير الإلكتروني', level: DegreeLevel.M2, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'M2_MARKETING_DIGITAL', nameFr: 'Marketing digital', nameAr: 'التسويق الرقمي', level: DegreeLevel.M2, domainAr: 'علوم إقتصادية، و التسيير و علوم تجارية' },
    { code: 'M2_PRESSE', nameFr: 'Presse imprimée et électronique', nameAr: 'الصحافة المكتوبة والالكترونية', level: DegreeLevel.M2, domainAr: 'علوم إنسانية و إجتماعية' },
    { code: 'M2_PSYCHO_SCOLAIRE', nameFr: 'Psychologie scolaire', nameAr: 'علم النفس المدرسي', level: DegreeLevel.M2, domainAr: 'علوم إنسانية و إجتماعية' },
    { code: 'M2_RESEAUX_SEC', nameFr: 'Réseaux et sécurité', nameAr: 'الشبكات والأمن', level: DegreeLevel.M2, domainAr: 'رياضيات و إعلام آلي' },
    { code: 'M2_LUTTE_CORRUPTION', nameFr: 'Transparence et lutte contre la corruption', nameAr: 'الشفافية ومكافحة الفساد', level: DegreeLevel.M2, domainAr: 'حقوق و علوم سياسية' },
];

async function main() {
    console.log('[SEED] Seeding Motakharijin Reference Data (Centers + Specialties)...');

    // 1. Academic Year
    const academicYear = await prisma.academicYear.upsert({
        where: { label: '2026-2027' },
        update: { isCurrent: true, status: YearStatus.ACTIVE },
        create: { label: '2026-2027', isCurrent: true, status: YearStatus.ACTIVE },
    });

    // 2. Centers
    for (const c of OFFICIAL_CENTERS) {
        await prisma.center.upsert({
            where: { nameAr: c.nameAr },
            update: { code: c.code, nameFr: c.nameFr },
            create: c,
        });
    }

    // 3. Specialties Catalog
    for (const s of OFFICIAL_SPECIALTIES) {
        await prisma.specialty.upsert({
            where: { code: s.code },
            update: {
                nameFr: s.nameFr,
                nameAr: s.nameAr,
                domainAr: s.domainAr,
                level: s.level,
            },
            create: {
                code: s.code,
                nameFr: s.nameFr,
                nameAr: s.nameAr,
                domainAr: s.domainAr,
                level: s.level,
            },
        });
    }
    console.log(`[SEED] ${OFFICIAL_SPECIALTIES.length} Official Specialties seeded.`);

    // 4. Document Types
    const documentTypesData = [
        { code: 'BAC_DIPLOMA', nameFr: 'Diplôme du Baccalauréat', nameAr: 'شهادة البكالوريا', displayOrder: 1 },
        { code: 'LICENCE_DIPLOMA', nameFr: 'Diplôme de Licence', nameAr: 'شهادة الليسانس', displayOrder: 2 },
        { code: 'TRANSCRIPT_L1', nameFr: 'Relevé de notes L1 (1ère année)', nameAr: 'كشف نقاط السنة الأولى ليسانس (L1)', displayOrder: 3 },
        { code: 'TRANSCRIPT_L2', nameFr: 'Relevé de notes L2 (2ème année)', nameAr: 'كشف نقاط السنة الثانية ليسانس (L2)', displayOrder: 4 },
        { code: 'TRANSCRIPT_L3', nameFr: 'Relevé de notes L3 (3ème année)', nameAr: 'كشف نقاط السنة الثالثة ليسانس (L3)', displayOrder: 5 },
        { code: 'TRANSCRIPT_M1', nameFr: 'Relevé de notes M1 (Master 1)', nameAr: 'كشف نقاط السنة الأولى ماستر (M1)', displayOrder: 6 },
        { code: 'TRANSCRIPT_M2', nameFr: 'Relevé de notes M2 (Master 2)', nameAr: 'كشف نقاط السنة الثانية ماستر (M2)', displayOrder: 7 },
        { code: 'WORK_ATTESTATION', nameFr: 'Attestation de travail', nameAr: 'شهادة عمل', displayOrder: 8 },
    ];

    const docMap: Record<string, number> = {};
    for (const dt of documentTypesData) {
        const saved = await prisma.documentType.upsert({
            where: { code: dt.code },
            update: { nameFr: dt.nameFr, nameAr: dt.nameAr, displayOrder: dt.displayOrder },
            create: dt,
        });
        docMap[dt.code] = saved.id;
    }

    // 5. Requirements
    const requirementsData = [
        { level: DegreeLevel.L3, specialty: 'ALL', docCode: 'BAC_DIPLOMA', isRequired: true },
        { level: DegreeLevel.L3, specialty: 'ALL', docCode: 'TRANSCRIPT_L1', isRequired: true },
        { level: DegreeLevel.L3, specialty: 'ALL', docCode: 'TRANSCRIPT_L2', isRequired: true },
        { level: DegreeLevel.L3, specialty: 'ALL', docCode: 'TRANSCRIPT_L3', isRequired: true },
        { level: DegreeLevel.L3, specialty: 'Management', docCode: 'WORK_ATTESTATION', isRequired: true },

        { level: DegreeLevel.M2, specialty: 'ALL', docCode: 'BAC_DIPLOMA', isRequired: true },
        { level: DegreeLevel.M2, specialty: 'ALL', docCode: 'LICENCE_DIPLOMA', isRequired: true },
        { level: DegreeLevel.M2, specialty: 'ALL', docCode: 'TRANSCRIPT_L1', isRequired: true },
        { level: DegreeLevel.M2, specialty: 'ALL', docCode: 'TRANSCRIPT_L2', isRequired: true },
        { level: DegreeLevel.M2, specialty: 'ALL', docCode: 'TRANSCRIPT_L3', isRequired: true },
        { level: DegreeLevel.M2, specialty: 'ALL', docCode: 'TRANSCRIPT_M1', isRequired: true },
        { level: DegreeLevel.M2, specialty: 'ALL', docCode: 'TRANSCRIPT_M2', isRequired: true },
    ];

    for (const req of requirementsData) {
        await prisma.requirement.upsert({
            where: {
                academicYearId_level_specialty_documentTypeId: {
                    academicYearId: academicYear.id,
                    level: req.level,
                    specialty: req.specialty,
                    documentTypeId: docMap[req.docCode],
                },
            },
            update: { isRequired: req.isRequired },
            create: {
                academicYearId: academicYear.id,
                level: req.level,
                specialty: req.specialty,
                documentTypeId: docMap[req.docCode],
                isRequired: req.isRequired,
            },
        });
    }

    // 6. Rejection Reasons
    const rejectionReasonsData = [
        { code: 'DOCUMENT_ILLEGIBLE', labelFr: 'Document illisible (scan flou ou coupé)', labelAr: 'وثيقة غير مقروءة (مسح ضوئي غير واضح أو مقطوع)', displayOrder: 1 },
        { code: 'IDENTITY_MISMATCH', labelFr: 'Informations d’identité ou matricule non conformes', labelAr: 'معلومات الهوية أو رقم التسجيل غير مطابقة', displayOrder: 2 },
        { code: 'MISSING_OFFICIAL_STAMP', labelFr: 'Cachet officiel ou signature manquant(e)', labelAr: 'الختم الرسمي أو الإمضاء غير موجود', displayOrder: 3 },
        { code: 'ONEC_AUTH_REQUIRED', labelFr: 'Authentification Office du Baccalauréat (ONEC) requise', labelAr: 'مطلوب مصادقة الديوان الوطني للامتحانات والمسابقات (ONEC)', displayOrder: 4 },
        { code: 'WRONG_DOCUMENT', labelFr: 'Mauvaise pièce déposée dans cet emplacement', labelAr: 'تم إيداع وثيقة خاطئة في هذه الخانة', displayOrder: 5 },
        { code: 'INCOMPLETE_TRANSCRIPT', labelFr: 'Relevé de notes incomplet (pages manquantes)', labelAr: 'كشف نقاط غير مكتمل (صفحات ناقصة)', displayOrder: 6 },
    ];

    for (const reason of rejectionReasonsData) {
        await prisma.rejectionReason.upsert({
            where: { code: reason.code },
            update: { labelFr: reason.labelFr, labelAr: reason.labelAr, displayOrder: reason.displayOrder },
            create: reason,
        });
    }

    // 7. Default Users
    const passwordHash = await argon2.hash('Ufc@2026');
    const algerEst = await prisma.center.findUnique({ where: { code: 'ALGER_EST' } });

    await prisma.user.upsert({
        where: { username: 'admin.sded' },
        update: { passwordHash, mustChangePassword: false },
        create: { username: 'admin.sded', email: 'sded.admin@ufc.dz', passwordHash, fullName: 'Direction SDED — Dely Ibrahim', role: Role.CENTRAL_ADMIN, mustChangePassword: false },
    });

    await prisma.user.upsert({
        where: { username: 'auditeur.sded' },
        update: { passwordHash, mustChangePassword: false },
        create: { username: 'auditeur.sded', email: 'sded.audit@ufc.dz', passwordHash, fullName: 'Poste Audit Central — SDED', role: Role.CENTRAL_AUDITOR, mustChangePassword: false },
    });

    await prisma.user.upsert({
        where: { username: 'super.auditeur' },
        update: { passwordHash, mustChangePassword: false },
        create: { username: 'super.auditeur', email: 'super.audit@ufc.dz', passwordHash, fullName: 'Auditeur Central SDED (2)', role: Role.CENTRAL_AUDITOR, mustChangePassword: false },
    });

    const blidaCenter = await prisma.center.findUnique({ where: { code: 'BLIDA' } });
    const subAuditor = await prisma.user.upsert({
        where: { username: 'sub.blida.l3' },
        update: { passwordHash },
        create: { username: 'sub.blida.l3', email: 'sub.blida@ufc.dz', passwordHash, fullName: 'Sous-Auditeur Blida (L3)', role: Role.SUB_AUDITOR },
    });

    if (blidaCenter && subAuditor) {
        await prisma.auditorScope.upsert({
            where: {
                userId_centerId_level: {
                    userId: subAuditor.id,
                    centerId: blidaCenter.id,
                    level: DegreeLevel.L3,
                },
            },
            update: {},
            create: {
                userId: subAuditor.id,
                centerId: blidaCenter.id,
                level: DegreeLevel.L3,
            },
        });
    }

    if (algerEst) {
        await prisma.user.upsert({
            where: { username: 'l3.alger_est' },
            update: { passwordHash, centerId: algerEst.id },
            create: { username: 'l3.alger_est', passwordHash, fullName: 'Responsable L3 — Alger Est', role: Role.CENTER_LICENCE, centerId: algerEst.id },
        });
        await prisma.user.upsert({
            where: { username: 'm2.alger_est' },
            update: { passwordHash, centerId: algerEst.id },
            create: { username: 'm2.alger_est', passwordHash, fullName: 'Responsable M2 — Alger Est', role: Role.CENTER_MASTER, centerId: algerEst.id },
        });
    }

    // 7.1 All Center Supervisors (SUPER_OPERATOR)
    const allCenters = await prisma.center.findMany({ orderBy: { id: 'asc' } });
    for (const c of allCenters) {
        const slug = c.code.toLowerCase();
        const username = 'superviseur.' + slug;

        const parts = c.code.toLowerCase().split('_');
        const formatted = parts.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const fullName = 'Superviseur ' + formatted;

        const existing = await prisma.user.findUnique({ where: { username } });
        if (existing) {
            await prisma.user.update({
                where: { username },
                data: {
                    role: Role.SUPER_OPERATOR,
                    centerId: c.id,
                    isActive: true,
                    email: null,
                },
            });
        } else {
            await prisma.user.create({
                data: {
                    username,
                    email: null,
                    fullName,
                    passwordHash,
                    role: Role.SUPER_OPERATOR,
                    centerId: c.id,
                    isActive: true,
                },
            });
        }
    }
    console.log(`[SEED] ${allCenters.length} Regional Center Supervisors (SUPER_OPERATOR) seeded.`);

    // 8. Dynamic Excel Column Mappings
    const defaultExcelMappings = [
        { dbField: 'matricule', excelHeader: 'matricul', isRequired: true, labelFr: 'Matricule UFC', labelAr: 'رقم التسجيل' },
        { dbField: 'nin', excelHeader: 'NIN', isRequired: false, labelFr: 'NIN National', labelAr: 'الرقم التعريفي الوطني' },
        { dbField: 'matBac', excelHeader: 'Mat. BAC', isRequired: true, labelFr: 'Matricule Bac', labelAr: 'رقم البكالوريا' },
        { dbField: 'bacYear', excelHeader: 'Année du bac', isRequired: true, labelFr: 'Année du Bac', labelAr: 'سنة البكالوريا' },
        { dbField: 'lastNameFr', excelHeader: 'Nom', isRequired: true, labelFr: 'Nom (Français)', labelAr: 'اللقب (فرنسية)' },
        { dbField: 'firstNameFr', excelHeader: 'Prénom', isRequired: true, labelFr: 'Prénom (Français)', labelAr: 'الاسم (فرنسية)' },
        { dbField: 'lastNameAr', excelHeader: 'اللقب', isRequired: true, labelFr: 'Nom (Arabe)', labelAr: 'اللقب (عربية)' },
        { dbField: 'firstNameAr', excelHeader: 'الإسم', isRequired: true, labelFr: 'Prénom (Arabe)', labelAr: 'الاسم (عربية)' },
        { dbField: 'dob', excelHeader: 'Date de naiss.', isRequired: false, labelFr: 'Date de Naissance', labelAr: 'تاريخ الميلاد' },
        { dbField: 'level', excelHeader: 'Code niveau', isRequired: true, labelFr: 'Code Niveau (L3 / M2)', labelAr: 'طور الدراسة (L3 / M2)' },
        { dbField: 'specialty', excelHeader: 'specialité', isRequired: true, labelFr: 'Spécialité', labelAr: 'التخصص' },
        { dbField: 'domainAr', excelHeader: 'الفرع', isRequired: false, labelFr: 'Domaine / Filière', labelAr: 'الفرع الأكاديمي' },
        { dbField: 'center', excelHeader: 'centre', isRequired: true, labelFr: 'Code / Nom du Centre', labelAr: 'رمز أو اسم المركز' },
    ];

    for (const mapping of defaultExcelMappings) {
        await prisma.excelColumnMapping.upsert({
            where: { dbField: mapping.dbField },
            update: {
                labelFr: mapping.labelFr,
                labelAr: mapping.labelAr,
            },
            create: mapping,
        });
    }

    console.log('[SEED] Excel Column Mappings seeded successfully.');
    console.log('[SEED] Seed completed successfully.');
}

main()
    .catch((e) => {
        console.error('[SEED] Seed failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });