# Versions et releases

Les versions de Studysen sont calculées automatiquement par [Release Please](https://github.com/googleapis/release-please) à partir des messages de commit. On publie **une version par release de production**, et non une version par commit.

## Fonctionnement

1. Une branche arrive sur `main` (release depuis `dev` ou hotfix).
2. Le workflow [`release-please.yml`](../.github/workflows/release-please.yml) ouvre une PR de release `chore(main): release X.Y.Z`, ou met à jour celle qui existe déjà. Cette PR modifie :
   - `package.json` → `version`
   - `package-lock.json` → `version` et `packages[""].version`
   - `app.json` → `expo.version`
   - `CHANGELOG.md`
3. Tant que la PR n'est pas fusionnée, rien n'est publié : chaque nouveau push sur `main` l'actualise.
4. À la fusion de la PR, le workflow crée le tag `X.Y.Z` (sans préfixe `v`, comme `1.3.0`) et la GitHub Release, sur le commit de fusion. Ce commit contient les versions à jour. Release Please intitule la Release `vX.Y.Z` (les anciennes s'appelaient « Studysen ») : seul le titre change, le tag garde le format sans `v`.

Fichiers de configuration :

| Fichier | Rôle |
|---|---|
| `release-please-config.json` | Stratégie `node`, tags sans `v`, `app.json` mis à jour via `$.expo.version` |
| `.release-please-manifest.json` | Dernière version publiée (point de départ : `1.3.0`). **Ne pas modifier à la main** : la PR de release s'en charge |

## Règle de numérotation

| Commit | Effet | Exemple |
|---|---|---|
| `fix: …` | patch | 1.4.0 → 1.4.1 |
| `feat: …` | mineure | 1.4.0 → 1.5.0 |
| `feat!: …`, `fix!: …` ou pied de commit `BREAKING CHANGE: …` | majeure | 1.4.0 → 2.0.0 |
| `chore:`, `docs:`, `test:`, `ci:`, `refactor:`… | pas de nouvelle version à elles seules | |

La version prend le plus fort des changements accumulés depuis la dernière release.

> **Fusion `dev` → `main`** : utilise un **merge commit**, pas un squash. Un squash écrase les commits `feat:` et `fix:` en un seul message, et Release Please ne voit alors plus les changements. Pour une PR de fonctionnalité squashée vers `dev`, c'est le titre de la PR qui doit suivre la convention.
>
> Après la fusion de la PR de release, fais un back-merge de `main` vers `dev` pour y récupérer les numéros de version.

## Forcer un numéro une seule fois

Pour imposer une version précise sur **une** release, sans la figer dans la configuration, ajoute un pied `Release-As` dans un commit qui arrive sur `main` :

```bash
git commit --allow-empty -m "chore: release 1.4.0" -m "Release-As: 1.4.0"
```

Le pied ne vaut que pour la prochaine release. Les suivantes reprennent la règle ci-dessus. N'utilise pas l'option `release-as` du fichier de configuration : elle resterait active pour toutes les releases suivantes.

### Première release sur Expo SDK 58 : 1.4.0

Les commits depuis `1.3.0` contiennent des `feat:` et aucun changement incompatible : Release Please proposera donc 1.4.0 sans intervention. Le pied `Release-As: 1.4.0` ne sert qu'en cas d'écart, par exemple si un `feat!:` arrivait avant la release et proposait 2.0.0.

Avant de fusionner la PR de release, vérifie que 1.4.0 n'est pas déjà prise :
- `git ls-remote --tags upstream 1.4.0` ne renvoie rien ;
- aucune version 1.4.0 n'existe dans App Store Connect ni dans la Play Console.

## Nouveautés affichées dans l'app

Au premier lancement après une mise à jour, l'app ouvre la fiche « Nouveautés » ([`app/(modals)/whats-new.tsx`](../app/(modals)/whats-new.tsx)). Le contenu vient de [`constants/releaseNotes.ts`](../constants/releaseNotes.ts), écrit à la main 

**Avant de fusionner la PR de release**, ajoute sur `main` une entrée pour la version qu'elle propose (même numéro que `expo.version`) :

```ts
{
    version: "1.10.0",
    date: "2026-12-15",
    features: ["Ce qui change pour l'étudiant, en une phrase courte."],
    fixes: ["Le problème corrigé, tel qu'il le voyait."]
}
```

## EAS : builds séparés des versions

Release Please gère uniquement la version visible (`expo.version`). EAS reste maître des numéros de build :

- `eas.json` → `cli.appVersionSource: "remote"` et `build.production.autoIncrement: true` : `versionCode` (Android) et `buildNumber` (iOS) sont stockés et incrémentés par EAS. On ne les met jamais dans `app.json`.
- `app.json` → `runtimeVersion.policy: "fingerprint"` : la version runtime est une empreinte du code natif (dépendances natives, plugins, configuration native d'`app.json`), calculée par EAS au build et à la publication. Elle ne dépend **pas** de `expo.version` : une release qui ne touche qu'au JavaScript garde le même runtime, et une mise à jour OTA atteint donc aussi les installations des versions précédentes.
  - Pour voir l'empreinte actuelle : `npx expo-updates fingerprint:generate --platform ios` (ou `android`).
  - Si l'empreinte change (nouveau module natif, montée de SDK, plugin ou configuration native modifiés), une mise à jour OTA n'atteint plus les builds existants : il faut un nouveau build natif et une soumission aux stores.
  - Le passage de `appVersion` à `fingerprint` change lui-même le runtime : les builds publiés avant ce changement (1.5.0 et antérieurs) ne recevront plus aucune mise à jour OTA. Il faut un nouveau build store pour en profiter.

## Mise en production : OTA ou nouvelle version

Le critère est l'empreinte du code natif, jamais le type de commit.

| Ce qui change | Version | Build Expo | Arrivée chez l'utilisateur |
|---|---|---|---|
| JavaScript seulement (écrans, logique, styles) | inchangée, tag `ota-X.Y.Z.n` | aucun | mise à jour OTA **sans action** : appliquée au prochain lancement, ou au retour dans l'app après plus de 10 minutes d'absence |
| Code natif (module natif, SDK, plugin, config native d'`app.json`) | nouvelle version `X.Y.Z` | Android + iOS | notification et bouton « Mettre à jour » dans le menu, jusqu'à l'installation depuis le store |

### Changement JavaScript : OTA à chaque merge sur `main`

[`.eas/workflows/ota.yml`](../.eas/workflows/ota.yml) : vérifications, puis empreinte native. Si les builds de production Android **et** iOS ont la même empreinte, le workflow publie la mise à jour OTA sur la branche `production`, puis pousse le tag `ota-<version>.<n>`. La version de l'app ne change pas. Il faut la variable d'environnement EAS **`G_TAG_T`** (environnement `production`, secrète) : un jeton GitHub avec *Contents: Read and write* sur `appen-isen/studysen`.

### Changement natif : nouvelle version et build store

- [`release-please.yml`](../.github/workflows/release-please.yml) compare d'abord l'empreinte native de `main` à celle de la dernière version `X.Y.Z` (job « Changement natif depuis la dernière version ? »). Si elle est **identique**, Release Please ne tourne pas : pas de PR de release, pas de version, et les commits restent en attente jusqu'au prochain changement natif. Si elle a **changé**, Release Please ouvre ou met à jour la PR de release, qui contient tous les commits depuis la dernière version.
- La fusion de la PR de release crée le tag `X.Y.Z`, qui déclenche [`.eas/workflows/production.yml`](../.eas/workflows/production.yml) : vérifications, builds, puis soumission aux stores. Garde-fou : si un build de production a déjà la même empreinte, la plateforme concernée n'est pas rebuildée, ce qui économise le quota de builds EAS.
- Dans l'app, `expo-in-app-updates` détecte la nouvelle version publiée : Google Play In-App Updates sur Android, `itunes.apple.com/lookup` sur iOS. Il faut donc que la version soit **réellement publiée** sur les stores (Google Play est soumis en *draft* : pense à la publier).

Une mise à jour OTA manuelle reste possible avec `npm run update-production`, sans tag : réserve-la aux urgences.

## PR de release et CI

Une PR ouverte avec le `GITHUB_TOKEN` intégré **ne déclenche pas** les autres workflows (protection anti-boucle de GitHub). Le workflow `CI` ne tourne donc pas sur la PR de release.

État vérifié le 2026-12-05 sur `appen-isen/studysen` :
- Les Actions peuvent créer des PR (`default_workflow_permissions: write`) : le workflow fonctionne sans configuration supplémentaire.
- Le ruleset de `main` exige une PR mais **aucun check obligatoire** : la PR de release peut être fusionnée même sans CI.

Pour que la CI tourne aussi sur la PR de release, ou si un check devient obligatoire, utilise une GitHub App. Le workflow l'utilise automatiquement dès qu'elle est configurée :

1. Crée une GitHub App dans l'organisation `appen-isen` (Settings → Developer settings → GitHub Apps), sans webhook, avec ces permissions de dépôt :
   - Contents : Read and write
   - Pull requests : Read and write
   - Issues : Read and write (étiquettes `autorelease: …`)
   - Metadata : Read-only
2. Installe-la uniquement sur `appen-isen/studysen`.
3. Génère une clé privée pour l'App.
4. Dans le dépôt (Settings → Secrets and variables → Actions) :
   - **variable** `RELEASE_APP_CLIENT_ID` : le Client ID de l'App ;
   - **secret** `RELEASE_APP_PRIVATE_KEY` : le contenu du fichier `.pem`.

Sans ces deux valeurs, le workflow utilise `GITHUB_TOKEN`.

Le workflow ne tourne que sur `appen-isen/studysen`, pas sur les forks (`if: github.repository == …`).
