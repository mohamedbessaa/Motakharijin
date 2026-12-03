# Ajout complémentaire — Comment le système reconnaît un nouvel étudiant

Page : **Importation Nationale → onglet « Ajout complémentaire »**
Code : `api/src/import/excel.service.ts` → `importSupplementaryCohort()`
API : `POST /api/students/import/supplementary` (`dryRun=true` = analyse, `dryRun=false` = ajout)

---

## Principe

Chaque ligne du fichier Excel passe par **5 contrôles, dans cet ordre**.
Dès qu'un contrôle échoue, la ligne est classée et **n'est pas ajoutée**.
Seules les lignes qui passent les 5 contrôles sont des **nouveaux étudiants**.

| # | Contrôle | Si échoue → catégorie | Effet |
|---|---|---|---|
| 1 | La ligne est-elle lisible ? | **Erreurs** | Ignorée |
| 2 | L'étudiant apparaît-il déjà plus haut dans le même fichier ? | **Répétés dans le fichier** | Ignorée (la 1re apparition est gardée) |
| 3 | Existe-t-il déjà dans la campagne (même matricule + même cycle) ? | **Déjà inscrits** | Ignorée, l'étudiant existant **n'est jamais modifié** |
| 4 | Est-ce la même personne sous un autre matricule (même NIN) ? | **Doublons probables (NIN)** | Ignorée, affichée à côté de l'inscrit pour vérification |
| 5 | Aucun des cas ci-dessus | **Nouveaux** | **Ajoutée** |

---

## Détail des contrôles

### 1. Ligne lisible
La ligne doit avoir :
- un **matricule** ;
- un **centre reconnu** par le système (même règle de routage que l'import national : code, nom FR/AR, avec ou sans préfixe « Centre de… ») ;
- si un cycle a été choisi (L3 ou M2), le **bon cycle**.

Les en-têtes de colonnes sont ceux définis dans **Configuration des Colonnes** (comme l'import national).

### 2. Doublon à l'intérieur du fichier
Le fichier est lu de haut en bas. Une ligne est « répétée » si une ligne précédente a :
- le **même matricule + même cycle**, ou
- le **même NIN**.

### 3. Déjà inscrit (comparaison avec la base)
Recherche dans la base, **pour l'année universitaire sélectionnée**, d'un étudiant avec le
**même matricule ET le même cycle (L3/M2)**.
C'est exactement la clé d'unicité de la base de données (`matricule + année + cycle`).

### 4. Doublon probable (NIN)
Recherche dans la base, pour la même année, d'un étudiant avec le **même NIN** (numéro d'identification national),
même si son matricule ou son cycle est différent → très probablement la même personne saisie deux fois.

Le NIN n'est comparé que s'il contient **au moins 8 chiffres**, pour éviter les faux doublons
causés par des valeurs vides ou fictives (« 0 », « - », etc.).

### 5. Nouveau
Tout ce qui reste est un nouvel étudiant. Il est créé avec le statut **Incomplet** (rouge) et **Non prêt**,
comme lors du premier import.

---

## Ce qui n'est PAS comparé (volontairement)

- **Les noms et prénoms** : deux étudiants peuvent porter le même nom, et l'orthographe varie
  (Mohamed / Mohammed, accents, arabe). Comparer les noms créerait de faux doublons ;
  le contrôle par NIN détecte les vrais.
- **Les autres années universitaires** : un étudiant présent dans la liste 2025-2026 est nouveau
  pour 2026-2027 (chaque campagne est une liste distincte).
- **Le même matricule dans l'autre cycle** : un matricule en L3 et le même matricule en M2
  sont deux dossiers distincts, comme dans l'import national.

---

## Sécurités

1. **L'analyse ne fait que lire** : rien n'est enregistré tant qu'on ne clique pas sur
   « Ajouter les N nouveaux étudiants ».
2. Au clic sur « Ajouter », **toutes les vérifications sont refaites** au même instant
   (au cas où quelqu'un aurait ajouté des étudiants entre l'analyse et la confirmation).
3. La base de données **refuse physiquement** un deuxième étudiant avec le même
   matricule + cycle + année (insertion avec `skipDuplicates`), même si deux personnes cliquent en même temps.
4. Seuls les comptes **Auditeur Central** et **Administrateur Central** y ont accès,
   et uniquement sur une **campagne active** (pas sur une année archivée).
5. Chaque ajout est tracé : un lot d'import (`ImportBatch`) et une entrée du journal d'audit
   `SUPPLEMENTARY_COHORT_IMPORTED` (nombre d'ajoutés, déjà inscrits, doublons, erreurs).

---

## Différence avec l'import national (onglet « Téléversement & Ingestion »)

| | Import national | Ajout complémentaire |
|---|---|---|
| Étudiant nouveau | Créé | Créé |
| Étudiant déjà inscrit | **Mis à jour / écrasé** (nom, spécialité, centre…) | **Jamais modifié** |
| Même personne, autre matricule (NIN) | Créée en double | Bloquée (doublon probable) |
| Ligne répétée dans le fichier | Traitée deux fois | Ignorée |
| Aperçu avant enregistrement | Non | Oui (analyse) |
