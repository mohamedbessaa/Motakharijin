'use client';

import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';

export type Language = 'fr' | 'ar';
export type Direction = 'ltr' | 'rtl';

export interface LocalizableEntity {
  nameFr?: string | null;
  nameAr?: string | null;
  labelFr?: string | null;
  labelAr?: string | null;
  titleFr?: string | null;
  titleAr?: string | null;
  code?: string | null;
}

export const translations: Record<string, { fr: string; ar: string }> = {
  // Brand & Institution
  platformName: {
    fr: 'Motakharijin',
    ar: 'المتخرجين',
  },
  institutionName: {
    fr: 'Université de la Formation Continue',
    ar: 'جامعة التكوين المتواصل',
  },
  institutionSub: {
    fr: 'Sous-Direction des Enseignements et des Diplômes (SDED)',
    ar: 'نيابة مديرية التعليم والشهادات (SDED)',
  },
  ministryName: {
    fr: 'Ministère de l’Enseignement Supérieur et de la Recherche Scientifique',
    ar: 'وزارة التعليم العالي والبحث العلمي',
  },
  nationalPortalTitle: {
    fr: 'Plateforme Nationale de Validation & Audit des Diplômes',
    ar: 'المنصة الوطنية للتدقيق والمصادقة على الشهادات',
  },
  nationalPortalSubtitle: {
    fr: 'Contrôle de conformité académique, numérisation et scellement numérique des parchemins L3 & M2',
    ar: 'مراقبة المطابقة الأكاديمية، الرقمنة والتوثيق الرقمي للشهادات الوطنية لطور ليسانس وماستر',
  },

  // Auth / Login Page
  loginPortalTitle: {
    fr: 'Accès Réservé aux Personnels Habilités',
    ar: 'فضاء مخصص للموظفين المخولين',
  },
  loginPortalSubtitle: {
    fr: 'Centres régionaux universitaires et auditeurs de la direction SDED',
    ar: 'المراكز الجامعية الجهوية ومدققو مديرية الشهادات',
  },
  usernameLabel: {
    fr: 'Identifiant / Nom d’utilisateur',
    ar: 'اسم المستخدم / المعرف الرقمي',
  },
  usernamePlaceholder: {
    fr: 'Nom d’utilisateur (ex. auditeur.sded)',
    ar: 'اسم المستخدم (مثال: auditeur.sded)',
  },
  passwordLabel: {
    fr: 'Mot de passe sécurisé',
    ar: 'كلمة المرور المؤمنة',
  },
  passwordPlaceholder: {
    fr: '••••••••••••',
    ar: '••••••••••••',
  },
  signInButton: {
    fr: 'Se connecter au Registre National',
    ar: 'تسجيل الدخول إلى السجل الوطني',
  },
  signingIn: {
    fr: 'Authentification sécurisée en cours…',
    ar: 'جاري التحقق من الهوية والأمان…',
  },
  loginErrorInvalid: {
    fr: 'Identifiants invalides ou compte inactif. Veuillez vérifier vos accès.',
    ar: 'بيانات الاعتماد غير صالحة أو الحساب معطل. يرجى التأكد من صحة الدخول.',
  },
  securityDisclaimer: {
    fr: 'Connexion chiffrée de bout en bout • Certificat d’homologation MESRS / SDED 2026',
    ar: 'اتصال مشفر وشامل • مصادق عليه من طرف وزارة التعليم العالي والبحث العلمي 2026',
  },
  centerRoleBadgeLicence: {
    fr: 'Centre Régional (L3)',
    ar: 'مركز جامعي (ليسانس)',
  },
  centerRoleBadgeMaster: {
    fr: 'Centre Régional (M2)',
    ar: 'مركز جامعي (ماستر)',
  },
  superOperatorRoleBadge: {
    fr: 'Directeur de centre',
    ar: 'مدير المركز',
  },
  auditorRoleBadgeSuper: {
    fr: 'Super-Auditeur SDED',
    ar: 'المشرف العام SDED',
  },
  auditorRoleBadgeCentral: {
    fr: 'Auditeur Central',
    ar: 'مدقق مركزي',
  },
  auditorRoleBadgeSub: {
    fr: 'Sous-Auditeur Délégué',
    ar: 'مدقق منتدب',
  },
  adminRoleBadge: {
    fr: 'Administrateur Central',
    ar: 'المسؤول المركزي',
  },

  collapseSidebar: {
    fr: 'Réduire le menu',
    ar: 'تصغير القائمة الجانبية',
  },
  expandSidebar: {
    fr: 'Agrandir le menu',
    ar: 'توسيع القائمة الجانبية',
  },
  navStudentsList: {
    fr: 'Liste des Étudiants',
    ar: 'قائمة الطلبة',
  },
  navFocusMode: {
    fr: 'Mode Focus (Dépôt Rapide)',
    ar: 'وضع التركيز (الإيداع السريع)',
  },
  navFocusModeAudit: {
    fr: 'Audit Express (Mode Focus)',
    ar: 'التدقيق السريع (وضع التركيز)',
  },
  navRejectedSded: {
    fr: 'À Corriger SDED',
    ar: 'ملفات للتصحيح',
  },
  navDeliberationPv: {
    fr: 'Procès-Verbaux & Bordereaux',
    ar: 'المقررات ومحاضر المداولات',
  },
  navStatsPerformance: {
    fr: 'Statistiques & Performances',
    ar: 'الإحصائيات والأداء',
  },
  navSubAuditors: {
    fr: 'Gestion Sous-Auditeurs',
    ar: 'إدارة المدققين الفرعيين',
  },
  navCustomFolders: {
    fr: 'Dossiers & Favoris',
    ar: 'المجلدات والمفضلة',
  },
  navAdminConsole: {
    fr: 'Console d’Administration',
    ar: 'لوحة التحكم الإدارية',
  },
  navAppearance: {
    fr: 'Apparence',
    ar: 'المظهر',
  },
  navLanguage: {
    fr: 'Langue / اللغة',
    ar: 'اللغة / Langue',
  },
  navMyProfile: {
    fr: 'Mon Profil & Sécurité',
    ar: 'ملفي الشخصي والأمان',
  },
  navLogout: {
    fr: 'Déconnexion',
    ar: 'تسجيل الخروج',
  },

  // Top Bar Search & Filters
  searchPlaceholderStudents: {
    fr: 'Rechercher matricule, nom, prénom, spécialité…',
    ar: 'بحث برقم التسجيل، اللقب، الاسم، التخصص…',
  },
  searchPlaceholderNational: {
    fr: 'Rechercher dans le répertoire national…',
    ar: 'البحث في السجل الوطني للطلبة…',
  },
  academicYear: {
    fr: 'Année Universitaire',
    ar: 'السنة الجامعية',
  },
  allCenters: {
    fr: 'Tous les Centres Régionaux',
    ar: 'كافة المراكز الجهوية',
  },
  allLevels: {
    fr: 'Tous les Paliers (L3 & M2)',
    ar: 'كافة الأطوار (ليسانس وماستر)',
  },
  levelL3: {
    fr: 'Licence (L3)',
    ar: 'طور الليسانس (L3)',
  },
  levelM2: {
    fr: 'Master (M2)',
    ar: 'طور الماستر (M2)',
  },
  allStatuses: {
    fr: 'Tous les statuts',
    ar: 'كافة الوضعيات',
  },
  filterByStatus: {
    fr: 'Filtrer par statut',
    ar: 'تصفية حسب الحالة',
  },
  allSpecialties: {
    fr: 'Toutes les spécialités',
    ar: 'كل التخصصات',
  },
  filterSpecialty: {
    fr: 'Spécialité',
    ar: 'التخصص',
  },
  analyticsCenterTitle: {
    fr: 'Analytiques du Centre',
    ar: 'إحصائيات المركز',
  },
  analyticsCenterSubtitle: {
    fr: 'Suivi de la numérisation par spécialité académique et activité temporelle',
    ar: 'متابعة تقدم الرقمنة حسب التخصص الأكاديمي والنشاط الزمني',
  },
  analyticsTimeActivityTitle: {
    fr: 'Activité de Numérisation',
    ar: 'نشاط الرقمنة',
  },
  analyticsToday: {
    fr: "Aujourd'hui",
    ar: 'اليوم',
  },
  analyticsThisWeek: {
    fr: 'Cette Semaine',
    ar: 'هذا الأسبوع',
  },
  analyticsThisMonth: {
    fr: 'Ce Mois',
    ar: 'هذا الشهر',
  },
  analyticsDocsScanned: {
    fr: 'Documents numérisés',
    ar: 'الوثائق المرقمنة',
  },
  analyticsSpecialtyBreakdown: {
    fr: 'Progression par Spécialité',
    ar: 'تقدم الرقمنة حسب التخصص',
  },
  analyticsSpecialtySubtitle: {
    fr: 'Dossiers numérisés et conformité par filière académique',
    ar: 'الملفات المرقمنة والمطابقة حسب المسار الأكاديمي',
  },
  analyticsDossiersFraction: {
    fr: 'dossiers',
    ar: 'ملف',
  },
  analyticsOverallProgress: {
    fr: 'Progression Globale',
    ar: 'التقدم الإجمالي',
  },
  analyticsBackToDashboard: {
    fr: 'Retour au tableau de bord',
    ar: 'العودة إلى لوحة القيادة',
  },
  analyticsNoSpecialties: {
    fr: 'Aucune donnée de spécialité disponible pour ce centre.',
    ar: 'لا توجد بيانات تخصصات متاحة لهذا المركز حالياً.',
  },
  exportExcel: {
    fr: 'Exporter la liste',
    ar: 'تصدير القائمة',
  },
  importExcel: {
    fr: 'Importer cohorte Excel',
    ar: 'استيراد دفعة من Excel',
  },
  refreshData: {
    fr: 'Actualiser',
    ar: 'تحديث البيانات',
  },

  // KPI Boxes & Cards
  kpiTotalStudents: {
    fr: 'Total Étudiants',
    ar: 'مجموع الطلبة المسجلين',
  },
  kpiCompleteDossiers: {
    fr: 'Dossiers Complets (Verts)',
    ar: 'ملفات مكتملة (خضراء)',
  },
  kpiIncompleteDossiers: {
    fr: 'Dossiers Incomplets (Gris)',
    ar: 'ملفات غير مكتملة (رمادية)',
  },
  kpiRejectedDossiers: {
    fr: 'Dossiers Rejetés (Rouges)',
    ar: 'ملفات مرفوضة للتصحيح (حمراء)',
  },
  kpiPendingAudit: {
    fr: 'En Attente d’Audit',
    ar: 'في انتظار التدقيق',
  },
  kpiValidatedSded: {
    fr: 'Diplômés Validés SDED',
    ar: 'شهادات مصادق عليها',
  },
  kpiCompletionRate: {
    fr: 'Taux de Complétude Numérique',
    ar: 'نسبة الاكتمال الرقمي',
  },
  kpiValidationRate: {
    fr: 'Taux de Validation Nationale',
    ar: 'نسبة المصادقة الوطنية',
  },

  // Completeness & Validation Statuses
  statusGreen: {
    fr: 'Complet (100%)',
    ar: 'مكتمل (100%)',
  },
  statusComplete: {
    fr: 'Complet',
    ar: 'مكتمل',
  },
  statusPartial: {
    fr: 'Partiel',
    ar: 'جزئي',
  },
  statusGrey: {
    fr: 'Incomplet',
    ar: 'غير مكتمل',
  },
  statusIncomplete: {
    fr: 'Incomplet',
    ar: 'غير مكتمل',
  },
  statusRed: {
    fr: 'Rejeté / À Corriger',
    ar: 'مرفوض للتصحيح',
  },
  statusNotReady: {
    fr: 'Non Prêt pour Audit',
    ar: 'غير جاهز للتدقيق',
  },
  statusPendingAudit: {
    fr: 'En attente d’audit',
    ar: 'في انتظار التدقيق',
  },
  statusValidated: {
    fr: 'Validé SDED',
    ar: 'مصادق عليه',
  },
  statusRejected: {
    fr: 'À corriger / Rejeté',
    ar: 'مرفوض للتصحيح',
  },
  statusReAudit: {
    fr: 'Corrigé - Ré-audit',
    ar: 'مصحح - إعادة تدقيق',
  },
  statusRevisionRequired: {
    fr: 'Dossier Re-soumis (Re-audit)',
    ar: 'ملف معاد إيداعه للتدقيق',
  },
  statusNew: {
    fr: 'Nouveau',
    ar: 'جديد',
  },

  // Transfer Workflow
  transferStatusPending: {
    fr: 'En attente',
    ar: 'في الانتظار',
  },
  transferStatusApproved: {
    fr: 'Approuvé',
    ar: 'مقبول',
  },
  transferStatusRejected: {
    fr: 'Rejeté',
    ar: 'مرفوض',
  },

  // Baccalaureate Triage Protocols
  bacProgresTitle: {
    fr: 'Situation 1 PROGRES',
    ar: 'الوضعية 1 - أرضية بروغرس',
  },
  bacProgresBadge: {
    fr: 'PROGRES (Automatisé)',
    ar: 'بروغرس (آلي)',
  },
  bacOnecTitle: {
    fr: 'Situation 2 ONEC',
    ar: 'الوضعية 2 - الديوان الوطني للامتحانات والمسابقات',
  },
  bacOnecBadge: {
    fr: 'ONEC (Vérifié)',
    ar: 'الديوان الوطني ONEC',
  },
  bacVisualTitle: {
    fr: 'Situation 3 Contrôle Visuel',
    ar: 'الوضعية 3 - المراقبة البصرية للبكالوريا',
  },
  bacVisualBadge: {
    fr: 'Contrôle Visuel',
    ar: 'تدقيق بصري يدوي',
  },

  // Table Headers
  colMatricule: {
    fr: 'Matricule / Identifiant',
    ar: 'رقم التسجيل الجامعي',
  },
  colStudentName: {
    fr: 'Nom et Prénom',
    ar: 'اللقب والاسم',
  },
  colSpecialty: {
    fr: 'Spécialité Académique',
    ar: 'التخصص الأكاديمي',
  },
  colCenter: {
    fr: 'Centre Régional',
    ar: 'المركز الجامعي الجهوي',
  },
  colLevel: {
    fr: 'Cycle',
    ar: 'الطور',
  },
  colBacVerification: {
    fr: 'Protocole Baccalauréat',
    ar: 'بروتوكول البكالوريا',
  },
  colCompleteness: {
    fr: 'Complétude',
    ar: 'اكتمال الوثائق',
  },
  colValidation: {
    fr: 'Décision d’Audit',
    ar: 'قرار التدقيق',
  },
  colActions: {
    fr: 'Actions',
    ar: 'الإجراءات',
  },
  colAuditedBy: {
    fr: 'Audité par',
    ar: 'تم التدقيق بواسطة',
  },
  colDate: {
    fr: 'Date & Heure',
    ar: 'التاريخ والتوقيت',
  },

  // Workstation (Mode Focus) Controls
  decisionApprove: {
    fr: 'Valider le Dossier',
    ar: 'المصادقة على الملف',
  },
  decisionReject: {
    fr: 'Rejeter / Demander Correction',
    ar: 'رفض الملف وطلب التصحيح',
  },
  decisionSkip: {
    fr: 'Passer au suivant',
    ar: 'تخطي إلى التالي',
  },
  shortcutApprove: {
    fr: 'Touche Entrée',
    ar: 'مفتاح الإدخال Enter',
  },
  shortcutReject: {
    fr: 'Touche Retour Arrière',
    ar: 'مفتاح الحذف Backspace',
  },
  shortcutSkip: {
    fr: 'Touche Espace',
    ar: 'مفتاح المسافة Space',
  },
  dragDropUpload: {
    fr: 'Glissez-déposez le PDF certifié ici',
    ar: 'اسحب وأفلت ملف PDF الممسوح ضوئياً هنا',
  },
  orSelectFile: {
    fr: 'ou parcourez vos fichiers',
    ar: 'أو استعرض الملفات من جهازك',
  },
  pdfOnlyNotice: {
    fr: 'Format PDF haute résolution exclusivement (max 20 Mo)',
    ar: 'ملفات PDF عالية الدقة فقط (الحد الأقصى 20 Mo)',
  },

  // Rejection Motifs & Codes
  rejectionModalTitle: {
    fr: 'Motif Officiel de Rejet SDED',
    ar: 'السبب الرسمي لرفض الملف من طرف SDED',
  },
  rejectionModalSubtitle: {
    fr: 'Sélectionnez le motif réglementaire et précisez l’observation pour le centre régional',
    ar: 'حدد السبب التنظيمي للرفض واكتب الملاحظة الموجهة إلى المركز الجهوي',
  },
  rejectionCommentLabel: {
    fr: 'Commentaire détaillé à destination de l’opérateur',
    ar: 'ملاحظة تفصيلية موجهة لمشغل المركز',
  },
  rejectionCommentPlaceholder: {
    fr: 'ex : Le relevé de notes du 4ème semestre est coupé et ne comporte pas le cachet du recteur…',
    ar: 'مثال : كشف نقاط السداسي الرابع غير واضح ويفتقر إلى الختم الرسمي للجامعة…',
  },
  confirmRejectButton: {
    fr: 'Notifier le Rejet au Centre Régional',
    ar: 'تأكيد الرفض وإخطار المركز الجهوي',
  },
  reasonIllegible: {
    fr: 'Document illisible ou flou',
    ar: 'وثيقة غير مقروءة أو غير واضحة',
  },
  reasonMissingStamp: {
    fr: 'Cachet ou griffe officiel manquant',
    ar: 'الختم الرسمي أو التوقيع مفقود',
  },
  reasonIdentityMismatch: {
    fr: 'Discordance d’identité (nom, prénom ou date de naissance)',
    ar: 'عدم تطابق بيانات الهوية مع الشهادة',
  },
  reasonInvalidYear: {
    fr: 'Année d’obtention ou cursus invalide',
    ar: 'سنة التخرج أو المسار الدراسي غير متطابق',
  },
  reasonMissingTranscript: {
    fr: 'Relevé de notes officiel manquant',
    ar: 'كشف النقاط الرسمي مفقود',
  },
  reasonForeignBac: {
    fr: 'Baccalauréat étranger sans attestation d’équivalence',
    ar: 'بكالوريا أجنبية تفتقر لشهادة المعادلة الرسمية',
  },
  reasonOther: {
    fr: 'Autre anomalie réglementaire',
    ar: 'سبب تنظيمي آخر',
  },

  // Procès-Verbaux (PV) & Bordereaux
  pvTitle: {
    fr: 'Générateur Officiel de Procès-Verbaux de Délibération (PV)',
    ar: 'المولد الرسمي لمحاضر المداولات والتخرج (PV)',
  },
  pvSubtitle: {
    fr: 'Édition, contrôle contradictoire et scellement des listes de diplômés certifiés conformes',
    ar: 'إصدار، مراجعة وتوثيق القوائم الاسمية للمتخرجين المصادق على شهاداتهم',
  },
  printPv: {
    fr: 'Imprimer le Procès-Verbal',
    ar: 'طباعة محضر المداولات',
  },
  exportPvExcel: {
    fr: 'Exporter le bordereau (XLSX)',
    ar: 'تصدير جدول الإرسال (XLSX)',
  },
  sealPvNotice: {
    fr: 'Certifié conforme à l’original par la Sous-Direction des Enseignements et des Diplômes.',
    ar: 'مصحح ومصادق على مطابقته للأصل من طرف نيابة مديرية التعليم والشهادات.',
  },

  // Admin Governance Console Tabs
  tabUsers: {
    fr: 'Utilisateurs & Rôles',
    ar: 'المستخدمون والأدوار',
  },
  tabSpecialties: {
    fr: 'Catalogue des Spécialités',
    ar: 'دليل التخصصات',
  },
  tabDocuments: {
    fr: 'Règles Documentaires & Exceptions',
    ar: 'قواعد الوثائق والاستثناءات',
  },
  tabCenters: {
    fr: 'Centres Régionaux',
    ar: 'المراكز الجهوية',
  },
  tabYears: {
    fr: 'Années & Archives',
    ar: 'السنوات الجامعية والأرشيف',
  },
  tabReasons: {
    fr: 'Motifs de Non-Conformité',
    ar: 'أسباب عدم المطابقة والرفض',
  },
  tabExcelMapping: {
    fr: "Configuration d'Importation Excel",
    ar: 'إعدادات استيراد Excel',
  },
  excelMappingTitle: {
    fr: "Configuration d'Importation des Cohortes Excel",
    ar: 'إعدادات استيراد أفواج المتخرجين من ملفات Excel',
  },
  excelMappingSubtitle: {
    fr: 'Mappage dynamique entre les en-têtes des fichiers .xlsx et les champs du système',
    ar: 'ربط ديناميكي بين عناوين أعمدة ملفات Excel وحقول النظام المحمية',
  },
  excelMappingDbField: {
    fr: 'Champ Système (Interne)',
    ar: 'حقل النظام (داخلي)',
  },
  excelMappingExcelHeader: {
    fr: 'En-tête Excel Attendu',
    ar: 'عنوان العمود في ملف Excel',
  },
  excelMappingIsRequired: {
    fr: 'Obligatoire',
    ar: 'إلزامي',
  },
  excelMappingLabelFr: {
    fr: 'Libellé (Français)',
    ar: 'التسمية (فرنسية)',
  },
  excelMappingLabelAr: {
    fr: 'Libellé (Arabe)',
    ar: 'التسمية (عربية)',
  },
  excelMappingActions: {
    fr: 'Actions',
    ar: 'الإجراءات',
  },
  excelMappingEditTitle: {
    fr: 'Modifier le Mappage de Colonne',
    ar: 'تعديل إعداد عمود Excel',
  },
  excelMappingEditSubtitle: {
    fr: "L'identifiant de base de données est strictement protégé en lecture seule pour préserver l'intégrité du schéma.",
    ar: 'معرف قاعدة البيانات محمي للقراءة فقط لضمان سلامة هيكل البيانات.',
  },
  excelMappingSavedSuccess: {
    fr: 'Mappage mis à jour avec succès',
    ar: 'تم تحديث إعداد عمود Excel بنجاح',
  },
  excelMappingSaveError: {
    fr: 'Échec de la mise à jour du mappage',
    ar: 'فشل تحديث إعداد عمود Excel',
  },
  excelMappingMandatoryBadge: {
    fr: 'Obligatoire',
    ar: 'إلزامي',
  },
  excelMappingOptionalBadge: {
    fr: 'Optionnel',
    ar: 'اختياري',
  },
  excelMappingRequiredPillsTitle: {
    fr: 'Colonnes obligatoires dans la feuille Excel :',
    ar: 'الأعمدة الإلزامية في ورقة Excel :',
  },
  excelMappingReadOnlyNotice: {
    fr: 'Champ système verrouillé (lecture seule)',
    ar: 'حقل نظام محمي (للقراءة فقط)',
  },
  excelMappingTotalCols: {
    fr: 'colonnes configurées',
    ar: 'أعمدة مهيأة',
  },
  excelMappingSearchPlaceholder: {
    fr: 'Filtrer par champ système ou en-tête...',
    ar: 'تصفية حسب حقل النظام أو العنوان...',
  },
  importErrorTitle: {
    fr: "Erreur lors de l'importation de la cohorte",
    ar: 'خطأ أثناء استيراد دفعة المتخرجين',
  },
  importErrorDismiss: {
    fr: "Fermer l'alerte",
    ar: 'إغلاق التنبيه',
  },
  importErrorConsultRequired: {
    fr: 'Consulter les colonnes requises',
    ar: 'عرض الأعمدة المطلوبة',
  },

  // Custom Context Menu & Notes
  contextAddNote: {
    fr: 'Ajouter une note de rappel',
    ar: 'إضافة ملاحظة تذكيرية',
  },
  contextEditNote: {
    fr: 'Modifier la note',
    ar: 'تعديل الملاحظة',
  },
  contextDeleteNote: {
    fr: 'Supprimer la note',
    ar: 'حذف الملاحظة',
  },
  contextInspectDossier: {
    fr: 'Inspecter les pièces justificatives',
    ar: 'معاينة الوثائق والمستندات',
  },
  noteSavedSuccess: {
    fr: 'Note contextuelle enregistrée avec succès.',
    ar: 'تم حفظ الملاحظة التذكيرية بنجاح.',
  },
  noteDeletedSuccess: {
    fr: 'Note contextuelle supprimée.',
    ar: 'تم حذف الملاحظة بنجاح.',
  },

  // User Profile & Security Sheet
  prefShowImportBanner: {
    fr: "Afficher la zone d'importation Excel",
    ar: "إظهار منطقة استيراد Excel",
  },
  prefShowImportBannerDesc: {
    fr: "Afficher ou masquer la zone de téléversement Excel pour économiser de l'espace",
    ar: "إظهار أو إخفاء مساحة رفع ملفات Excel لتوفير مساحة العرض على الشاشة",
  },
  prefDashboardLayout: {
    fr: "Disposition du Tableau de Bord",
    ar: "تنسيق لوحة القيادة",
  },
  profileTitle: {
    fr: 'Mon Profil & Sécurité',
    ar: 'ملفي الشخصي والأمان',
  },
  profileSubtitle: {
    fr: 'Informations de compte, attribution régionale et gestion de la sécurité',
    ar: 'بيانات الحساب، التعيين الإقليمي وإدارة الأمان',
  },
  accountInfo: {
    fr: 'Informations du Compte',
    ar: 'معلومات الحساب',
  },
  fullName: {
    fr: 'Nom Complet',
    ar: 'الاسم الكامل',
  },
  username: {
    fr: 'Identifiant de Connexion',
    ar: 'اسم المستخدم',
  },
  email: {
    fr: 'Adresse E-mail',
    ar: 'البريد الإلكتروني',
  },
  systemRole: {
    fr: 'Rôle Système Attribué',
    ar: 'الدور في النظام',
  },
  assignedCenter: {
    fr: 'Centre Régional Rattaché',
    ar: 'المركز الجامعي التابع له',
  },
  noCenter: {
    fr: 'Administration Centrale (SDED)',
    ar: 'الإدارة المركزية (SDED)',
  },
  auditScopes: {
    fr: 'Portée & Habilitations d’Audit (Scopes)',
    ar: 'نطاق التدقيق والصلاحيات',
  },
  allCentersScope: {
    fr: 'Accès National Intégral (Tous les 60 centres)',
    ar: 'وصول وطني شامل (كافة المراكز الستين)',
  },
  activeStatus: {
    fr: 'Statut du Compte',
    ar: 'حالة الحساب',
  },
  lastLogin: {
    fr: 'Dernière Connexion',
    ar: 'آخر تسجيل دخول',
  },
  neverLoggedIn: {
    fr: 'Session courante',
    ar: 'الجلسة الحالية',
  },
  securityTitle: {
    fr: 'Sécurité & Mot de Passe',
    ar: 'الأمان وكلمة المرور',
  },
  securitySubtitle: {
    fr: 'Modifiez votre mot de passe pour protéger votre accès au registre national',
    ar: 'قم بتحديث كلمة المرور لحماية وصولك إلى السجل الوطني',
  },
  currentPassword: {
    fr: 'Mot de passe actuel',
    ar: 'كلمة المرور الحالية',
  },
  currentPasswordPlaceholder: {
    fr: 'Entrez votre mot de passe actuel',
    ar: 'أدخل كلمة المرور الحالية',
  },
  newPassword: {
    fr: 'Nouveau mot de passe',
    ar: 'كلمة المرور الجديدة',
  },
  newPasswordPlaceholder: {
    fr: 'Au moins 6 caractères sécurisés',
    ar: '6 أحرف على الأقل',
  },
  confirmPassword: {
    fr: 'Confirmer le nouveau mot de passe',
    ar: 'تأكيد كلمة المرور الجديدة',
  },
  confirmPasswordPlaceholder: {
    fr: 'Retapez le nouveau mot de passe',
    ar: 'أعد إدخال كلمة المرور الجديدة',
  },
  updatePasswordButton: {
    fr: 'Mettre à jour le mot de passe',
    ar: 'تحديث كلمة المرور',
  },
  passwordMismatch: {
    fr: 'Les deux nouveaux mots de passe ne correspondent pas.',
    ar: 'كلمتا المرور الجديدتان غير متطابقتين.',
  },
  passwordTooShort: {
    fr: 'Le nouveau mot de passe doit comporter au moins 6 caractères.',
    ar: 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.',
  },
  passwordSameAsCurrent: {
    fr: 'Le nouveau mot de passe doit être différent de l’ancien.',
    ar: 'يجب أن تختلف كلمة المرور الجديدة عن الحالية.',
  },
  passwordSuccess: {
    fr: 'Votre mot de passe a été modifié avec succès.',
    ar: 'تم تحديث كلمة المرور الخاصة بك بنجاح.',
  },
  myProfile: {
    fr: 'Mon Profil',
    ar: 'ملفي الشخصي',
  },
  appearance: {
    fr: 'Apparence',
    ar: 'المظهر',
  },
  language: {
    fr: 'Langue / اللغة',
    ar: 'اللغة / Langue',
  },

  // Common Controls & Labels
  cancel: {
    fr: 'Annuler',
    ar: 'إلغاء',
  },
  save: {
    fr: 'Enregistrer',
    ar: 'حفظ',
  },
  close: {
    fr: 'Fermer',
    ar: 'إغلاق',
  },
  delete: {
    fr: 'Supprimer',
    ar: 'حذف',
  },
  edit: {
    fr: 'Modifier',
    ar: 'تعديل',
  },
  loading: {
    fr: 'Chargement en cours…',
    ar: 'جاري التحميل…',
  },
  active: {
    fr: 'Actif',
    ar: 'نشط',
  },
  inactive: {
    fr: 'Inactif',
    ar: 'معطل',
  },
  total: {
    fr: 'Total',
    ar: 'المجموع',
  },
  noData: {
    fr: 'Aucune donnée disponible',
    ar: 'لا توجد بيانات متاحة',
  },
  confirm: {
    fr: 'Confirmer',
    ar: 'تأكيد',
  },
  previous: {
    fr: 'Précédent',
    ar: 'السابق',
  },
  next: {
    fr: 'Suivant',
    ar: 'التالي',
  },
  passNext: {
    fr: 'Passer / Suivant',
    ar: 'تخطي / التالي',
  },

  // Additional Data Table Columns & Headers (Bilingual Academic System)
  colMatriculeShort: {
    fr: 'Matricule',
    ar: 'رقم التسجيل',
  },
  colNomPrenom: {
    fr: 'Nom & Prénom',
    ar: 'اللقب والاسم',
  },
  colBirthDate: {
    fr: 'Date de Naissance',
    ar: 'تاريخ الميلاد',
  },
  colGraduationYear: {
    fr: 'Année d’obtention',
    ar: 'سنة الحصول على الشهادة',
  },
  colSpecialite: {
    fr: 'Spécialité',
    ar: 'التخصص',
  },
  colNiveau: {
    fr: 'Niveau (L3/M2)',
    ar: 'المستوى (L3/M2)',
  },
  colCenterRegional: {
    fr: 'Centre Régional',
    ar: 'المركز الجهوي',
  },
  colStatus: {
    fr: 'Statut',
    ar: 'الحالة',
  },
  rankCol: {
    fr: 'Rang',
    ar: 'الرتبة',
  },
  advancementCol: {
    fr: 'Avancement',
    ar: 'نسبة التقدم',
  },
  realTimeBadge: {
    fr: 'Temps réel',
    ar: 'مباشر',
  },

  // Workstation & Mode Focus Controls
  depotExpress: {
    fr: 'Dépôt Express',
    ar: 'الإيداع السريع',
  },
  inspectDocument: {
    fr: 'Inspecter le document',
    ar: 'فحص الوثيقة',
  },
  zoom: {
    fr: 'Zoom',
    ar: 'تكبير وتصغير',
  },
  zoomIn: {
    fr: 'Zoom avant (+)',
    ar: 'تكبير (+)',
  },
  zoomOut: {
    fr: 'Zoom arrière (-)',
    ar: 'تصغير (-)',
  },
  rotation: {
    fr: 'Rotation',
    ar: 'تدوير',
  },
  rotate90: {
    fr: 'Pivoter de 90° (R)',
    ar: 'تدوير بـ 90° (R)',
  },
  fullscreen: {
    fr: 'Plein écran',
    ar: 'شاشة كاملة',
  },
  downloadOriginal: {
    fr: 'Télécharger l’original',
    ar: 'تحميل الوثيقة الأصلية',
  },
  pageNext: {
    fr: 'Page Suivante',
    ar: 'الصفحة التالية',
  },
  pagePrev: {
    fr: 'Page Précédente',
    ar: 'الصفحة السابقة',
  },
  actionValidate: {
    fr: 'Valider',
    ar: 'مصادقة',
  },
  actionReject: {
    fr: 'Rejeter',
    ar: 'رفض',
  },
  actionSkip: {
    fr: 'Passer',
    ar: 'تخطي',
  },
  rejectionReasonLabel: {
    fr: 'Raison du rejet',
    ar: 'سبب الرفض',
  },
  auditorRemarks: {
    fr: 'Remarques de l’auditeur',
    ar: 'ملاحظات المدقق',
  },
  autoAdvance: {
    fr: 'Passage auto',
    ar: 'التقدم التلقائي',
  },
  candidateForDegree: {
    fr: 'Candidat au Diplôme',
    ar: 'المترشح للشهادة',
  },
  documentRequired: {
    fr: 'Obligatoire',
    ar: 'إلزامي',
  },
  documentOptional: {
    fr: 'Facultatif',
    ar: 'اختياري',
  },
  documentMissing: {
    fr: 'Manquant',
    ar: 'ناقص',
  },
  depositPiece: {
    fr: 'Déposer',
    ar: 'إيداع',
  },
  encodingInProgress: {
    fr: 'Encodage…',
    ar: 'جاري التشفير…',
  },
  replacePdfScan: {
    fr: 'Remplacer ce PDF par un nouveau scan',
    ar: 'استبدال ملف PDF بمسح ضوئي جديد',
  },
  browseOrDrop: {
    fr: 'Parcourir ou déposer',
    ar: 'استعراض أو إفلات',
  },
  selectPdfScan: {
    fr: 'Sélectionner le scan PDF',
    ar: 'تحديد ملف PDF الممسوح',
  },
  emptyFocusQueueTitle: {
    fr: 'File de Dépôt Express vide',
    ar: 'قائمة الإيداع السريع فارغة',
  },
  emptyFocusQueueDesc: {
    fr: 'Tous les dossiers de ce filtre sont complets.',
    ar: 'كافة الملفات ضمن هذا الفلتر مكتملة.',
  },
  viewCohortList: {
    fr: 'Consulter la liste de la cohorte',
    ar: 'معاينة قائمة الدفعة',
  },
  loadingCandidate: {
    fr: 'Chargement du dossier candidat…',
    ar: 'جاري تحميل ملف المترشح…',
  },
  dossierRejectedSded: {
    fr: 'Dossier Rejeté par la SDED — À corriger',
    ar: 'ملف مرفوض من طرف SDED — يتطلب التصحيح',
  },
  resubmitForReaudit: {
    fr: 'Renvoyer pour ré-audit',
    ar: 'إعادة الإرسال للتدقيق',
  },
  readyForSdedAudit: {
    fr: 'Dossier Complet • Prêt pour l’audit SDED',
    ar: 'الملف مكتمل • جاهز للتدقيق المركزي',
  },
  incompleteScanRequired: {
    fr: 'Dossier incomplet • Numérisation requise',
    ar: 'ملف غير مكتمل • يتطلب استكمال الرقمنة',
  },
  uploadedOn: {
    fr: 'Téléversé le',
    ar: 'تم الرفع بتاريخ',
  },
  byUser: {
    fr: 'Par',
    ar: 'بواسطة',
  },
  currentVersionBadge: {
    fr: 'Courant',
    ar: 'الحالي',
  },
  splitPreviewBadge: {
    fr: 'Aperçu Scindé',
    ar: 'معاينة منقسمة',
  },
  scannedDocDefault: {
    fr: 'Document numérisé',
    ar: 'وثيقة مرقمنة',
  },

  // Modals, Comments & Context Menus
  addComment: {
    fr: 'Ajouter un commentaire / une note',
    ar: 'إضافة ملاحظة / تعليق',
  },
  editComment: {
    fr: 'Modifier le commentaire',
    ar: 'تعديل الملاحظة',
  },
  deleteComment: {
    fr: 'Supprimer le commentaire',
    ar: 'حذف الملاحظة',
  },
  commentNoteTitle: {
    fr: 'Note & Rappel Contextuel',
    ar: 'ملاحظة وتذكير سياقي',
  },
  commentNoteLabel: {
    fr: 'Texte du rappel (privé à votre compte)',
    ar: 'نص التذكير (خاص بحسابك)',
  },
  commentNotePlaceholder: {
    fr: 'Saisissez une note ou un rappel concernant cet étudiant...',
    ar: 'أدخل ملاحظة أو تذكيراً بخصوص هذا الطالب...',
  },
  commentNotePrivacy: {
    fr: 'Visible uniquement par vous lors de vos sessions.',
    ar: 'مرئي لك وحدك أثناء جلسات العمل الخاصة بك.',
  },
  commentSaving: {
    fr: 'Enregistrement en cours…',
    ar: 'جاري الحفظ…',
  },
  createNewFolder: {
    fr: 'Créer un nouveau dossier',
    ar: 'إنشاء مجلد جديد',
  },
  folderName: {
    fr: 'Nom du dossier',
    ar: 'اسم المجلد',
  },
  folderColor: {
    fr: 'Couleur',
    ar: 'اللون',
  },
  folderNamePlaceholder: {
    fr: 'ex : Dossiers prioritaires, À vérifier...',
    ar: 'مثال : ملفات ذات أولوية، للمراجعة...',
  },
  createFolderBtn: {
    fr: 'Créer le dossier',
    ar: 'إنشاء المجلد',
  },
  hidePassword: {
    fr: 'Masquer le mot de passe',
    ar: 'إخفاء كلمة المرور',
  },
  showPassword: {
    fr: 'Afficher le mot de passe',
    ar: 'إظهار كلمة المرور',
  },

  // Notifications, Alerts & Toasts
  toastUpdateSuccess: {
    fr: 'Mise à jour réussie',
    ar: 'تم التحديث بنجاح',
  },
  toastSaveError: {
    fr: 'Erreur lors de la sauvegarde',
    ar: 'خطأ أثناء الحفظ',
  },
  toastDossierValidated: {
    fr: 'Dossier validé',
    ar: 'تمت المصادقة على الملف',
  },
  toastPasswordUpdated: {
    fr: 'Mot de passe modifié avec succès',
    ar: 'تم تغيير كلمة المرور بنجاح',
  },
  toastDossierRejected: {
    fr: 'Dossier rejeté pour correction',
    ar: 'تم رفض الملف للتصحيح',
  },
  toastCopied: {
    fr: 'Copié dans le presse-papiers',
    ar: 'تم النسخ إلى الحافظة',
  },
  toastDeleteSuccess: {
    fr: 'Suppression effectuée avec succès',
    ar: 'تم الحذف بنجاح',
  },
  toastErrorGeneric: {
    fr: 'Une erreur est survenue lors de l’opération',
    ar: 'حدث خطأ أثناء تنفيذ العملية',
  },

  // Dashboard Analytics & Admin Console Terminology
  studentHeadcount: {
    fr: 'Effectif Étudiant',
    ar: 'تعداد الطلبة',
  },
  digitalCompleteness: {
    fr: 'Complétude Numérique',
    ar: 'اكتمال الرقمنة',
  },
  sdedValidation: {
    fr: 'Validation SDED',
    ar: 'مصادقة التدقيق المركزي',
  },
  averageAge: {
    fr: 'Âge Moyen',
    ar: 'متوسط العمر',
  },
  totalHeadcount: {
    fr: 'Total Effectif',
    ar: 'إجمالي التعداد',
  },
  allEnrolled: {
    fr: 'Tous les inscrits',
    ar: 'كافة المسجلين',
  },
  certifiedCompliant: {
    fr: 'Certifiés Conformes',
    ar: 'شهادات مصادق عليها',
  },
  depositInProgress: {
    fr: 'Dépôt en cours',
    ar: 'الإيداع قيد التنفيذ',
  },
  noScanDeposited: {
    fr: '0 scan déposé',
    ar: 'لا توجد وثائق مرقمنة',
  },
  rejectedByAudit: {
    fr: 'Rejetés par l’audit',
    ar: 'مرفوضة من التدقيق',
  },
  vaultPill: {
    fr: 'Coffre',
    ar: 'الوثائق',
  },
  digitalVault: {
    fr: 'Coffre Numérique',
    ar: 'الخزينة الرقمية',
  },
  correctInFocusMode: {
    fr: 'Corriger en Mode Focus',
    ar: 'تصحيح في وضع التركيز',
  },
  noStudentsMatchingFilters: {
    fr: 'Aucun étudiant ne correspond aux filtres sélectionnés.',
    ar: 'لا يوجد أي طالب يطابق معايير التصفية المحددة.',
  },
  noDossierMatching: {
    fr: 'Aucun dossier ne correspond aux critères de recherche.',
    ar: 'لا يوجد أي ملف يطابق معايير البحث المحددة.',
  },
  recordsTotal: {
    fr: '{total} dossier(s) au total • Page {page} sur {totalPages}',
    ar: 'إجمالي {total} ملف • الصفحة {page} من {totalPages}',
  },
  auditDossier: {
    fr: 'Auditer le dossier',
    ar: 'تدقيق الملف',
  },
  consultDossier: {
    fr: 'Consulter le dossier',
    ar: 'معاينة الملف',
  },
  revokeAndReject: {
    fr: 'Révoquer & Rejeter',
    ar: 'إلغاء المصادقة والرفض',
  },
  rejectWithReasons: {
    fr: 'Rejeter avec motifs',
    ar: 'رفض مع إبداء الأسباب',
  },
  validateDossier: {
    fr: 'Valider le dossier',
    ar: 'المصادقة على الملف',
  },
  dossierAlreadyValidated: {
    fr: 'Dossier déjà validé',
    ar: 'الملف مصادق عليه مسبقاً',
  },
  validationInProgress: {
    fr: 'Validation SDED en cours…',
    ar: 'جاري المصادقة المركزية…',
  },
  rejectionInProgress: {
    fr: 'Rejet SDED en cours…',
    ar: 'جاري تسجيل الرفض…',
  },
  confirmRejectSded: {
    fr: 'Confirmer le Rejet SDED',
    ar: 'تأكيد الرفض من طرف SDED',
  },
  activeSubAuditors: {
    fr: 'Sous-Auditeurs Actifs',
    ar: 'المدققون الفرعيون النشطون',
  },
  noSubAuditorFound: {
    fr: 'Aucun sous-auditeur enregistré',
    ar: 'لا يوجد مدقق فرعي مسجل',
  },
  createSubAuditorPrompt: {
    fr: 'Créez votre premier sous-auditeur pour déléguer les revues de dossiers.',
    ar: 'أنشئ أول حساب مدقق فرعي لتفويض مراجعة الملفات.',
  },
  createAccountBtn: {
    fr: '+ Créer un compte',
    ar: '+ إنشاء حساب',
  },
  loadingSubAuditors: {
    fr: 'Chargement des comptes sous-auditeurs…',
    ar: 'جاري تحميل حسابات المدققين الفرعيين…',
  },
  evaluateTotal: {
    fr: 'Évalués (Total)',
    ar: 'تم تقييمها (المجموع)',
  },
  today: {
    fr: 'Aujourd’hui',
    ar: 'اليوم',
  },
  pendingQueue: {
    fr: 'File en Attente',
    ar: 'قيد الانتظار',
  },
  assignedRegionalScopes: {
    fr: 'Périmètres Régionaux Assignés',
    ar: 'النطاقات الإقليمية المخصصة',
  },
  subAuditorCol: {
    fr: 'Sous-Auditeur',
    ar: 'المدقق الفرعي',
  },
  auditorProductivity: {
    fr: 'Productivité des Auditeurs SDED',
    ar: 'إنتاجية مدققي التدقيق المركزي',
  },
  auditorProductivityDesc: {
    fr: 'Activité, volume traité et ratios de décisions individuels',
    ar: 'النشاط، الحجم المعالج ونسب القرارات الفردية',
  },
  auditorCol: {
    fr: 'Auditeur',
    ar: 'المدقق',
  },
  evaluatedCol: {
    fr: 'Évalués',
    ar: 'تم تقييمها',
  },
  validatedCol: {
    fr: 'Validés',
    ar: 'مصادق عليها',
  },
  rejectedCol: {
    fr: 'Rejetés',
    ar: 'مرفوضة',
  },
  approvalRateCol: {
    fr: 'Taux Appr.',
    ar: 'نسبة القبول',
  },
  recentActivityLog: {
    fr: 'Journal d’Activité Récent (Dernières Évaluations)',
    ar: 'سجل النشاط الأخير (آخر التقييمات)',
  },
  recentActivityDesc: {
    fr: 'Historique horodaté des 20 dernières décisions prises par les auditeurs',
    ar: 'سجل زمني لآخر 20 قراراً تم اتخاذها من قبل المدققين',
  },
  dateTimeCol: {
    fr: 'Date & Heure',
    ar: 'التاريخ والوقت',
  },
  studentCol: {
    fr: 'Étudiant',
    ar: 'الطالب',
  },
  decisionCol: {
    fr: 'Décision',
    ar: 'القرار',
  },
  reasonCommentCol: {
    fr: 'Motif / Commentaire',
    ar: 'السبب / الملاحظة',
  },
  subAuditorsDirectory: {
    fr: 'Répertoire des Sous-Auditeurs',
    ar: 'دليل المدققين الفرعيين',
  },
  noScopeIsolated: {
    fr: 'Aucun périmètre (Isolé)',
    ar: 'بدون نطاق (معزول)',
  },
  modifyScope: {
    fr: 'Modifier le périmètre',
    ar: 'تعديل النطاق',
  },
  inspectAuditedDossiers: {
    fr: 'Consulter les dossiers audités par cet utilisateur',
    ar: 'معاينة الملفات المدققة من قبل هذا المستخدم',
  },
  scopes: {
    fr: 'Périmètres',
    ar: 'النطاقات',
  },
  inspect: {
    fr: 'Inspecter',
    ar: 'معاينة',
  },
  suspended: {
    fr: 'Suspendu',
    ar: 'معلّق',
  },
  // Data Inheritance & Center Vault Decoupling
  centerInheritanceNote: {
    fr: 'En assignant cet utilisateur à un centre existant, il héritera automatiquement de tous les étudiants et documents déjà importés par les précédents opérateurs de ce centre.',
    ar: 'بتعيين هذا المستخدم لمركز موجود، سيرث تلقائياً جميع الطلبة والملفات التي تم استيرادها من قبل المشغلين السابقين لهذا المركز.',
  },
  centerVaultTitle: {
    fr: 'Coffres-forts Régionaux & Découplage des Données',
    ar: 'خزائن المراكز الجهوية وفصل البيانات عن الحسابات',
  },
  centerVaultDesc: {
    fr: 'Architecture d’héritage pérenne : les cohortes d’étudiants, imports Excel et pièces justificatives sont ancrés au centre physique. Le remplacement d’un compte opérateur permet au successeur d’hériter immédiatement de l’intégralité des dossiers.',
    ar: 'هندسة التوريث المستدامة: ترتبط أفواج الطلبة واستيرادات إكسل والوثائق بالمركز الفعلي مباشرة. تغيير أو استبدال حساب المشغل يمنح المشغل الجديد حق الوصول الفوري لكافة الملفات السابقة.',
  },
  centerVaultBadge: {
    fr: 'Coffre-fort Centre Découplé',
    ar: 'خزينة مركز مستقلة',
  },
  centerInheritanceActive: {
    fr: 'Héritage automatique actif',
    ar: 'التوريث التلقائي مفعل',
  },
  totalVaultStudents: {
    fr: 'Total Étudiants Archivés',
    ar: 'إجمالي الطلبة المؤرشفين',
  },
  totalBatchesUploaded: {
    fr: 'Lots d’imports (.xlsx)',
    ar: 'دفعات الاستيراد (.xlsx)',
  },
  selectCenterWithLevel: {
    fr: 'Sélectionner le centre régional',
    ar: 'اختر المركز الجامعي الجهوي',
  },
  // Auditor Governance & Soft-Delete Preservation
  lastAuditorRequiredTooltip: {
    fr: 'Dernier auditeur requis par le système',
    ar: 'آخر مدقق مطلوب من قبل النظام',
  },
  deactivateAuditorConfirm: {
    fr: 'Cet auditeur sera désactivé. Ses audits précédents (validations/rejets) resteront conservés dans le système pour les autres auditeurs.',
    ar: 'سيتم تعطيل هذا المدقق. ستبقى عمليات التدقيق السابقة (المصادقات/الرفض) محفوظة في النظام للمدققين الآخرين.',
  },
  deactivateSubAuditorConfirm: {
    fr: 'Ce sous-auditeur sera désactivé. Tout son travail d’audit préparatoire restera rattaché aux étudiants traités.',
    ar: 'سيتم تعطيل هذا المدقق الفرعي. سيبقى كل عمله التحضيري مرتبطاً بالطلبة المعالجين.',
  },
  deactivateOperatorConfirm: {
    fr: 'Cet opérateur sera désactivé. L’intégralité des cohortes et documents rattachés à son centre reste conservée dans le coffre-fort physique.',
    ar: 'سيتم تعطيل هذا المشغل. ستبقى كافة الأفواج والوثائق الملحقة بمركزه محفوظة بالكامل في الخزينة.',
  },
  deactivateGenericConfirm: {
    fr: 'Cet utilisateur sera désactivé. Toutes ses données et actions antérieures resteront conservées dans le système.',
    ar: 'سيتم تعطيل هذا المستخدم. ستبقى جميع بياناته وإجراءاته السابقة محفوظة في النظام.',
  },
  cannotDeactivateLastAuditor: {
    fr: 'Impossible de désactiver le dernier auditeur central. Le système requiert au moins un auditeur actif.',
    ar: 'لا يمكن تعطيل المدقق المركزي الأخير. يتطلب النظام مدققاً نشطاً واحداً على الأقل.',
  },
  cannotDeactivateAdmin: {
    fr: 'Impossible de désactiver un compte administrateur central. Le compte administrateur doit rester actif.',
    ar: 'لا يمكن تعطيل حساب المشرف المركزي. يجب أن يظل حساب المشرف نشطاً دائماً.',
  },
  cannotDeleteAdmin: {
    fr: 'Impossible de supprimer un compte administrateur central.',
    ar: 'لا يمكن حذف حساب المشرف المركزي.',
  },
  adminAccountProtectedTooltip: {
    fr: 'Les comptes administrateur central sont protégés et ne peuvent pas être désactivés ou supprimés.',
    ar: 'حسابات المشرف المركزي محمية ولا يمكن تعطيلها أو حذفها.',
  },
  confirmDeactivationTitle: {
    fr: 'Confirmer la désactivation du compte',
    ar: 'تأكيد تعطيل حساب المستخدم',
  },
  deactivateUserBtn: {
    fr: 'Désactiver le compte',
    ar: 'تعطيل الحساب',
  },
  softDeletePreservedNote: {
    fr: 'Politique de conservation Soft-Delete active : les historiques d’audit, signatures et métadonnées de décision restent 100% intacts.',
    ar: 'سياسة الحفظ التراكمي مفعلة: سجلات التدقيق والقرارات السابقة تبقى سليمة 100% ويستمر العمل عليها دون انقطاع.',
  },
  // Sub-Auditor Management & Modals
  subAuditorsManagementConsole: {
    fr: 'Console de Gestion des Sous-Auditeurs',
    ar: 'لوحة إدارة وتوجيه المدققين الفرعيين',
  },
  subAuditorsManagementSubtitle: {
    fr: "Supervision hiérarchique, délégation de périmètres régionaux et contrôle d'accès",
    ar: 'الإشراف التسلسلي، تفويض النطاقات الإقليمية ومراقبة صلاحيات الوصول',
  },
  refreshBtn: {
    fr: 'Actualiser',
    ar: 'تحديث',
  },
  newSubAuditorBtn: {
    fr: 'Nouveau Sous-Auditeur',
    ar: 'مدقق فرعي جديد',
  },
  createSubAuditorModalTitle: {
    fr: 'Créer un compte Sous-Auditeur',
    ar: 'إنشاء حساب مدقق فرعي',
  },
  createSubAuditorModalSubtitle: {
    fr: "Délégation d'accès restreinte par centre régional et cycle d'études",
    ar: 'تفويض صلاحية وصول مقيدة حسب المركز الجامعي وطور الدراسة',
  },
  loginCredentialsHeader: {
    fr: '1. Identifiants de connexion',
    ar: '1. بيانات تسجيل الدخول',
  },
  subAuditorUsernameLabel: {
    fr: "Nom d'utilisateur",
    ar: 'اسم المستخدم',
  },
  fullNameLabel: {
    fr: 'Nom complet',
    ar: 'الاسم الكامل',
  },
  tempPasswordLabel: {
    fr: 'Mot de passe temporaire',
    ar: 'كلمة المرور المؤقتة',
  },
  academicEmailOptionalLabel: {
    fr: 'Email académique (optionnel)',
    ar: 'البريد الإلكتروني الجامعي (اختياري)',
  },
  authorizedScopesHeader: {
    fr: '2. Définition des Périmètres Autorisés',
    ar: '2. تحديد نطاق الصلاحيات المعتمدة',
  },
  rulesCountLabel: {
    fr: '{count} règle(s)',
    ar: '{count} نطاق / قاعدة',
  },
  addScopesInstruction: {
    fr: 'Ajoutez les centres et cycles d’études que ce compte pourra inspecter et auditer.',
    ar: 'أضف المراكز والأطوار الدراسية التي سيكون لهذا الحساب صلاحية فحصها وتدقيقها.',
  },
  createSubAuditorActionBtn: {
    fr: 'Créer le Sous-Auditeur',
    ar: 'إنشاء حساب المدقق الفرعي',
  },
  editScopesModalTitle: {
    fr: "Modifier les Périmètres d'Audit",
    ar: 'تعديل نطاقات التدقيق',
  },
  editScopesModalSubtitle: {
    fr: "Ajustez en temps réel les centres régionaux et cycles d'études accessibles pour cet opérateur.",
    ar: 'تعديل المراكز الجامعية الجهوية وأطوار الدراسة المتاحة لهذا المدقق في الوقت الفعلي.',
  },
  saveModificationsBtn: {
    fr: 'Enregistrer les Modifications',
    ar: 'حفظ التعديلات',
  },
  deleteSubAuditorModalTitle: {
    fr: 'Supprimer le compte Sous-Auditeur',
    ar: 'حذف حساب المدقق الفرعي',
  },
  deleteSubAuditorModalSubtitle: {
    fr: 'Suppression définitive ou archivage sécurisé du compte sous-auditeur',
    ar: 'الحذف النهائي أو الأرشفة الآمنة لحساب المدقق الفرعي',
  },
  deleteSubAuditorConfirmText: {
    fr: 'Êtes-vous certain de vouloir supprimer le compte sous-auditeur @{username} ({name}) ?',
    ar: 'هل أنت متأكد من رغبتك في حذف حساب المدقق الفرعي @{username} ({name})؟',
  },
  deleteSubAuditorAuditPreservedNote: {
    fr: "Conformément à la politique de traçabilité, si ce sous-auditeur a déjà validé ou traité des dossiers, l'historique complet et les décisions d'audit restent intégralement préservés.",
    ar: 'وفقاً لسياسة التتبع، إذا كان هذا المدقق الفرعي قد دقق أو صادق على ملفات سابقاً، فإن السجل الكامل وقرارات التدقيق تظل محفوظة بالكامل في النظام.',
  },
  deleteSubAuditorActionBtn: {
    fr: 'Confirmer la suppression',
    ar: 'تأكيد حذف الحساب',
  },
  deletingSubAuditorProgress: {
    fr: 'Suppression en cours…',
    ar: 'جاري الحذف…',
  },
  subAuditorDeletedSuccess: {
    fr: 'Compte sous-auditeur supprimé avec succès.',
    ar: 'تم حذف حساب المدقق الفرعي بنجاح.',
  },
  modifySubAuditorPassword: {
    fr: 'Mot de passe',
    ar: 'كلمة المرور',
  },
  modifySubAuditorPasswordTitle: {
    fr: 'Modifier le mot de passe du sous-auditeur',
    ar: 'تعديل كلمة مرور المدقق الفرعي',
  },
  modifySubAuditorPasswordSubtitle: {
    fr: 'Définir un nouveau mot de passe pour l’accès opérationnel',
    ar: 'تعيين كلمة مرور جديدة لحساب التدقيق الفرعي',
  },
  newPasswordInputLabel: {
    fr: 'Nouveau mot de passe',
    ar: 'كلمة المرور الجديدة',
  },
  newPasswordInputPlaceholder: {
    fr: 'Minimum 6 caractères',
    ar: '6 أحرف على الأقل',
  },
  generatePasswordQuickBtn: {
    fr: 'Générer',
    ar: 'توليد',
  },
  forcePasswordChangeOnLoginLabel: {
    fr: 'Exiger le changement de mot de passe à la prochaine connexion',
    ar: 'إلزام تغيير كلمة المرور عند أول تسجيل دخول',
  },
  updatePasswordSubmitBtn: {
    fr: 'Enregistrer le mot de passe',
    ar: 'حفظ كلمة المرور',
  },
  updatingPasswordProgress: {
    fr: 'Enregistrement…',
    ar: 'جاري الحفظ…',
  },
  passwordUpdatedSuccessToast: {
    fr: 'Mot de passe mis à jour avec succès pour @{username}.',
    ar: 'تم تحديث كلمة المرور بنجاح للمدقق الفرعي @{username}.',
  },
  filterBySubAuditor: {
    fr: 'Filtrer par Sous-Auditeur',
    ar: 'تصفية حسب المدقق الفرعي',
  },
  allCentersL3Quick: {
    fr: '+ Tous les 60 centres en L3',
    ar: '+ جميع المراكز الـ 60 (L3)',
  },
  allCentersM2Quick: {
    fr: '+ Tous les 60 centres en M2',
    ar: '+ جميع المراكز الـ 60 (M2)',
  },
  noScopesConfiguredPlaceholder: {
    fr: 'Aucun périmètre ajouté pour l’instant. Utilisez le formulaire ci-dessus.',
    ar: 'لم تتم إضافة أي نطاق حتى الآن. استخدم النموذج أعلاه.',
  },
  subAuditorsAccountsWidget: {
    fr: 'Comptes Sous-Auditeurs',
    ar: 'حسابات المدققين الفرعيين',
  },
  delegatedOperatorsAssigned: {
    fr: 'Opérateurs délégués assignés',
    ar: 'مشغلون مفوضون معينون',
  },
  auditedBySubAuditorsWidget: {
    fr: 'Audités par Sous-Auditeurs',
    ar: 'تم تدقيقها من المدققين الفرعيين',
  },
  auditedBySubAuditorsTodayDesc: {
    fr: "Dossiers traités aujourd'hui en délégation",
    ar: 'الملفات المعالجة اليوم عبر التفويض',
  },
  myPersonalAuditsWidget: {
    fr: 'Mes Audits Personnels',
    ar: 'تدقيقاتي الشخصية',
  },
  myPersonalAuditsTodayDesc: {
    fr: "Dossiers certifiés directement aujourd'hui",
    ar: 'الملفات المصادق عليها اليوم مباشرة',
  },
  pendingDelegationQueueWidget: {
    fr: 'File Restante Délégation',
    ar: 'الملفات المتبقية في التفويض',
  },
  pendingDelegationQueueDesc: {
    fr: 'Dossiers en attente dans les périmètres',
    ar: 'ملفات في قائمة الانتظار ضمن النطاقات',
  },

  // Danger Zone & Center Administration
  dangerZoneTitle: {
    fr: 'Zone de Danger',
    ar: 'منطقة الخطر',
  },
  dangerZoneSubtitle: {
    fr: 'Actions destructives critiques et irréversibles sur les données du centre régional.',
    ar: 'عمليات حساسة للحذف النهائي وإعادة ضبط بيانات المركز الجهوي غير القابلة للاسترجاع.',
  },
  dangerZoneWarning: {
    fr: 'Attention : Les suppressions effectuées dans cette zone sont définitives et ne peuvent être annulées. Veuillez vérifier vos autorisations avant de procéder.',
    ar: 'تنبيه: عمليات الحذف المنفذة في هذه المنطقة نهائية ولا يمكن التراجع عنها. يرجى التحقق من صلاحياتك قبل المتابعة.',
  },
  clearDocumentsAction: {
    fr: 'Vider le Coffre-Fort Documentaire',
    ar: 'تفريغ الخزينة الوثائقية',
  },
  clearDocumentsDesc: {
    fr: 'Supprime l’ensemble des fichiers PDF et scans numérisés pour ce centre, tout en conservant les fiches étudiants importées.',
    ar: 'يحذف جميع ملفات PDF والوثائق الممسوحة ضوئياً لهذا المركز، مع الحفاظ على سجلات الطلبة المستوردة.',
  },
  deleteCohortAction: {
    fr: 'Supprimer la Cohorte (Excel)',
    ar: 'حذف الدفعة (إكسل)',
  },
  deleteCohortDesc: {
    fr: 'Supprime l’intégralité des étudiants enregistrés pour ce centre ainsi que toutes leurs pièces jointes et commentaires.',
    ar: 'يحذف جميع الطلبة المسجلين لهذا المركز مع كافة مرفقاتهم وتعليقاتهم المرتبطة.',
  },
  resetVaultAction: {
    fr: 'Réinitialisation Totale (Les deux)',
    ar: 'إعادة التهيئة الشاملة (كلاهما)',
  },
  resetVaultDesc: {
    fr: 'Supprime absolument tout pour ce centre : documents numériques, étudiants, commentaires et historique des lots d’importation.',
    ar: 'يحذف كل ما يتعلق بهذا المركز نهائياً: الوثائق الرقمية، سجلات الطلبة، التعليقات وسجل دفعات الاستيراد.',
  },
  securityLockTitle: {
    fr: 'Verrou de Sécurité SDED',
    ar: 'قفل الأمان المشدد SDED',
  },
  securityLockInstructions: {
    fr: 'Pour confirmer cette destruction irréversible, veuillez taper {code} ci-dessous.',
    ar: 'لتأكيد هذا الحذف النهائي، يرجى كتابة {code} أدناه.',
  },
  securityLockPlaceholder: {
    fr: 'Tapez la commande exacte…',
    ar: 'اكتب العبارة المطلوبة بدقة…',
  },
  confirmDestructionBtn: {
    fr: 'Confirmer la Destruction',
    ar: 'تأكيد التدمير النهائي',
  },
  globalDangerZoneBtn: {
    fr: 'Zone de Danger Globale',
    ar: 'منطقة الخطر الشاملة',
  },
  globalDangerZoneTitle: {
    fr: 'Zone de Danger Nationale (Tous les Centres)',
    ar: 'منطقة الخطر الوطنية (كافة المراكز)',
  },
  globalDangerZoneSubtitle: {
    fr: 'Opérations destructives critiques impactant simultanément l’ensemble des 60 centres régionaux.',
    ar: 'عمليات تدميرية حرجة وشاملة تؤثر على كافة المراكز الجامعية الجهوية الـ 60 في آن واحد.',
  },
  globalDangerZoneWarning: {
    fr: 'Avertissement critique : Ces actions sont irréversibles et affectent la totalité de la base de données nationale. Assurez-vous d’avoir exporté vos sauvegardes avant toute validation.',
    ar: 'تحذير أمني مشدد: هذه الإجراءات نهائية وتمس كامل قاعدة البيانات الوطنية لجميع المراكز. يرجى التأكد من إنشاء نسخة احتياطية قبل المتابعة.',
  },
  globalClearDocumentsAction: {
    fr: 'Vider Tous les Coffres Documentaires',
    ar: 'تفريغ كافة الخزائن الوثائقية الوطنية',
  },
  globalClearDocumentsDesc: {
    fr: 'Supprime l’ensemble des fichiers PDF et pièces numérisées pour tous les centres, tout en préservant les fiches étudiants.',
    ar: 'يحذف كافة ملفات PDF والوثائق الممسوحة لجميع المراكز، مع الحفاظ على سجلات الطلبة المستوردة.',
  },
  globalDeleteCohortsAction: {
    fr: 'Supprimer Toutes les Cohortes Étudiantes',
    ar: 'حذف كافة دفعات الطلبة الوطنية',
  },
  globalDeleteCohortsDesc: {
    fr: 'Supprime l’intégralité des étudiants et leurs documents dans l’ensemble des centres régionaux.',
    ar: 'يحذف جميع الطلبة وكافة وثائقهم من جميع المراكز الجهوية.',
  },
  globalResetVaultsAction: {
    fr: 'Réinitialisation Nationale Totale',
    ar: 'إعادة تهيئة وطنية شاملة',
  },
  globalResetVaultsDesc: {
    fr: 'Remise à zéro complète : supprime tous les documents, étudiants, commentaires, transferts et lots d’importation de tous les centres.',
    ar: 'إعادة ضبط شاملة للصفر: حذف جميع الوثائق، الطلبة، التعليقات، التحويلات وسجلات الدفعات لكافة المراكز.',
  },
  globalSecurityLockInstructions: {
    fr: 'Cette action affecte l’intégralité du territoire national ({totalCenters} centres). Pour confirmer cette destruction irréversible, veuillez taper {code} ci-dessous.',
    ar: 'هذه العملية تمس كامل القطر الوطني ({totalCenters} مركزاً). لتأكيد هذا الحذف النهائي الشامل، يرجى كتابة {code} أدناه.',
  },
  cancelAction: {
    fr: 'Annuler',
    ar: 'إلغاء',
  },
  centerManagementTitle: {
    fr: 'Administration du Centre Régional',
    ar: 'إدارة المركز الجهوي',
  },
  centerManagementSubtitle: {
    fr: 'Supervision des effectifs, du coffre-fort documentaire et gouvernance des données.',
    ar: 'الإشراف على التعداد، الخزينة الوثائقية وحوكمة البيانات الأكاديمية.',
  },
  backToCentersList: {
    fr: 'Retour à la liste des centres',
    ar: 'العودة إلى قائمة المراكز',
  },
  centerStatStudents: {
    fr: 'Étudiants Inscrits',
    ar: 'الطلبة المسجلون',
  },
  centerStatDocs: {
    fr: 'Documents en Coffre',
    ar: 'الوثائق المحفوظة',
  },
  centerStatBatches: {
    fr: 'Lots d’Importation',
    ar: 'دفعات الاستيراد',
  },
  centerStatOperators: {
    fr: 'Opérateurs Habilités',
    ar: 'المشغلون المخولون',
  },
  centerCycleLicence: {
    fr: 'Cycle Licence (L3)',
    ar: 'طور الليسانس (L3)',
  },
  centerCycleMaster: {
    fr: 'Cycle Master (M2)',
    ar: 'طور الماستر (M2)',
  },
  centerCycleAll: {
    fr: 'Multi-Cycles (L3 & M2)',
    ar: 'متعدد الأطوار (L3 و M2)',
  },
};

export interface LanguageContextType {
  lang: Language;
  language: Language; // Alias for backward compatibility
  dir: Direction;
  isRtl: boolean;
  setLang: (lang: Language) => void;
  setLanguage: (lang: Language) => void; // Alias for backward compatibility
  toggleLanguage: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  localizeField: (entity?: LocalizableEntity | null) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  lang: 'fr',
  language: 'fr',
  dir: 'ltr',
  isRtl: false,
  setLang: () => {},
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key) => key,
  localizeField: () => '',
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>('fr');

  function applyDocumentAttributes(targetLang: Language) {
    if (typeof document === 'undefined') return;
    const targetDir: Direction = targetLang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = targetLang;
    document.documentElement.dir = targetDir;
    document.documentElement.setAttribute('data-lang', targetLang);
    document.documentElement.setAttribute('data-dir', targetDir);
  }

  useEffect(() => {
    try {
      const stored = localStorage.getItem('motakharijin_lang') as Language | null;
      if (stored === 'fr' || stored === 'ar') {
        setLangState(stored);
        applyDocumentAttributes(stored);
      } else {
        applyDocumentAttributes('fr');
      }
    } catch {
      applyDocumentAttributes('fr');
    }
  }, []);

  const setLang = (nextLang: Language) => {
    setLangState(nextLang);
    try {
      localStorage.setItem('motakharijin_lang', nextLang);
    } catch {
      // Ignore
    }
    applyDocumentAttributes(nextLang);
  };

  const toggleLanguage = () => {
    const next: Language = lang === 'fr' ? 'ar' : 'fr';
    setLang(next);
  };

  const dir: Direction = lang === 'ar' ? 'rtl' : 'ltr';
  const isRtl = lang === 'ar';

  const t = useMemo(
    () =>
      (key: string, params?: Record<string, string | number>): string => {
        const item = translations[key];
        let text = item ? item[lang] || item.fr || key : key;
        if (params) {
          Object.entries(params).forEach(([k, v]) => {
            text = text.replace(new RegExp(`{${k}}`, 'g'), String(v));
          });
        }
        return text;
      },
    [lang],
  );

  const localizeField = useMemo(
    () =>
      (entity?: LocalizableEntity | null): string => {
        if (!entity) return '';
        if (lang === 'ar') {
          return (
            entity.nameAr ||
            entity.labelAr ||
            entity.titleAr ||
            entity.nameFr ||
            entity.labelFr ||
            entity.titleFr ||
            entity.code ||
            ''
          );
        }
        return (
          entity.nameFr ||
          entity.labelFr ||
          entity.titleFr ||
          entity.nameAr ||
          entity.labelAr ||
          entity.titleAr ||
          entity.code ||
          ''
        );
      },
    [lang],
  );

  return (
    <LanguageContext.Provider
      value={{
        lang,
        language: lang,
        dir,
        isRtl,
        setLang,
        setLanguage: setLang,
        toggleLanguage,
        t,
        localizeField,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

/**
 * Standard Algerian academic document title resolver for Arabic UI.
 */
export function localizeDocumentTypeName(code?: string | null, nameFr?: string | null): string {
  const c = code || '';
  const fr = (nameFr || '').toLowerCase();
  if (c === 'BAC_DIPLOMA' || fr.includes('baccalauréat') || fr.includes('baccalaureat') || fr.includes('bac')) return 'شهادة البكالوريا';
  if (c === 'TRANSCRIPT_L1' || fr.includes('l1') || fr.includes('1ère') || fr.includes('première')) return 'كشف نقاط السنة الأولى ليسانس (L1)';
  if (c === 'TRANSCRIPT_L2' || fr.includes('l2') || fr.includes('2ème') || fr.includes('deuxième')) return 'كشف نقاط السنة الثانية ليسانس (L2)';
  if (c === 'TRANSCRIPT_L3' || fr.includes('l3') || fr.includes('3ème') || fr.includes('troisième')) return 'كشف نقاط السنة الثالثة ليسانس (L3)';
  if (c === 'LICENCE_DIPLOMA' || fr.includes('licence')) return 'شهادة الليسانس';
  if (c === 'TRANSCRIPT_M1' || fr.includes('m1') || fr.includes('master 1')) return 'كشف نقاط السنة الأولى ماستر (M1)';
  if (c === 'TRANSCRIPT_M2' || fr.includes('m2') || fr.includes('master 2')) return 'كشف نقاط السنة الثانية ماستر (M2)';
  if (c === 'WORK_ATTESTATION' || fr.includes('travail') || fr.includes('attestation')) return 'شهادة عمل';
  return nameFr || '';
}

/**
 * Localizes SDED rejection reasons from internal codes or French descriptions to Arabic.
 */
export function localizeRejectionReason(reason: string | null | undefined, lang: string = 'ar'): string {
  if (!reason) return '';
  if (lang !== 'ar') return reason;

  let translated = reason;
  const mapping: [RegExp, string][] = [
    [/WRONG_DOCUMENT:\s*Mauvaise pièce déposée dans cet emplacement/gi, 'تم إيداع وثيقة خاطئة في هذه الخانة'],
    [/WRONG_DOCUMENT/gi, 'تم إيداع وثيقة خاطئة في هذه الخانة'],
    [/Mauvaise pièce déposée dans cet emplacement/gi, 'تم إيداع وثيقة خاطئة في هذه الخانة'],
    [/DOCUMENT_ILLEGIBLE:\s*Document illisible \(scan flou ou coupé\)/gi, 'وثيقة غير مقروءة (مسح ضوئي غير واضح أو مقطوع)'],
    [/DOCUMENT_ILLEGIBLE/gi, 'وثيقة غير مقروءة (مسح ضوئي غير واضح أو مقطوع)'],
    [/Document illisible \(scan flou ou coupé\)/gi, 'وثيقة غير مقروءة (مسح ضوئي غير واضح أو مقطوع)'],
    [/IDENTITY_MISMATCH:\s*Informations d’identité ou matricule non conformes/gi, 'معلومات الهوية أو رقم التسجيل غير مطابقة'],
    [/IDENTITY_MISMATCH:\s*Informations d'identité ou matricule non conformes/gi, 'معلومات الهوية أو رقم التسجيل غير مطابقة'],
    [/IDENTITY_MISMATCH/gi, 'معلومات الهوية أو رقم التسجيل غير مطابقة'],
    [/Informations d’identité ou matricule non conformes/gi, 'معلومات الهوية أو رقم التسجيل غير مطابقة'],
    [/Informations d'identité ou matricule non conformes/gi, 'معلومات الهوية أو رقم التسجيل غير مطابقة'],
    [/MISSING_OFFICIAL_STAMP:\s*Cachet officiel ou signature manquant\(e\)/gi, 'الختم الرسمي أو الإمضاء غير موجود'],
    [/MISSING_OFFICIAL_STAMP/gi, 'الختم الرسمي أو الإمضاء غير موجود'],
    [/Cachet officiel ou signature manquant\(e\)/gi, 'الختم الرسمي أو الإمضاء غير موجود'],
    [/ONEC_AUTH_REQUIRED:\s*Authentification Office du Baccalauréat \(ONEC\) requise/gi, 'مطلوب مصادقة الديوان الوطني للامتحانات والمسابقات (ONEC)'],
    [/ONEC_AUTH_REQUIRED/gi, 'مطلوب مصادقة الديوان الوطني للامتحانات والمسابقات (ONEC)'],
    [/Authentification Office du Baccalauréat \(ONEC\) requise/gi, 'مطلوب مصادقة الديوان الوطني للامتحانات والمسابقات (ONEC)'],
    [/INCOMPLETE_TRANSCRIPT:\s*Relevé de notes incomplet \(pages manquantes\)/gi, 'كشف نقاط غير مكتمل (صفحات ناقصة)'],
    [/INCOMPLETE_TRANSCRIPT/gi, 'كشف نقاط غير مكتمل (صفحات ناقصة)'],
    [/Relevé de notes incomplet \(pages manquantes\)/gi, 'كشف نقاط غير مكتمل (صفحات ناقصة)'],
    [/CUSTOM_REASON/gi, 'سبب مخصص'],
    [/AUTRE/gi, 'سبب مخصص'],
  ];

  for (const [pattern, replacement] of mapping) {
    translated = translated.replace(pattern, replacement);
  }
  return translated;
}

/**
 * Detects whether a rejection reason represents a custom auditor note or empty reason.
 */
export function isCustomRejectionReason(reason: string | null | undefined): boolean {
  if (!reason || !reason.trim()) return true;
  const upper = reason.toUpperCase().trim();
  return (
    upper === 'CUSTOM_REASON' ||
    upper === 'AUTRE' ||
    upper.startsWith('CUSTOM_REASON') ||
    upper.startsWith('AUTRE')
  );
}

/**
 * Returns the primary rejection reason text to display in badges and cards.
 * If the reason is custom or empty, returns the typed comment as the primary reason.
 */
export function formatPrimaryRejectionReason(
  reason: string | null | undefined,
  comment: string | null | undefined,
  lang: string = 'ar'
): string {
  if (isCustomRejectionReason(reason)) {
    if (comment && comment.trim().length > 0) {
      return comment.trim();
    }
    return lang === 'ar' ? 'سبب مخصص من طرف المدقق' : 'Motif personnalisé';
  }
  return localizeRejectionReason(reason, lang);
}

/**
 * Formats a generic date cleanly as DD/MM/YYYY with zero BiDi scrambling characters.
 */
export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '—';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Formats a student date of birth (DOB) safely as DD/MM/YYYY.
 * Normalizes UTC midnight edge cases (e.g. 23:00 UTC previous day due to local offset).
 */
export function formatBirthDate(date: string | Date | null | undefined): string {
  if (!date) return '—';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '—';
  let dateObj = d;
  if (d.getUTCHours() >= 22) {
    dateObj = new Date(d.getTime() + 4 * 3600 * 1000);
  }
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  return `${day}/${month}/${year}`;
}

