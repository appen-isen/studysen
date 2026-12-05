# Contribuer à Studysen

Merci de contribuer ! Ce guide décrit le flux de travail et les conventions du projet.

## Flux Git

| Branche | Rôle |
|---|---|
| `main` | Production : version publiée sur les stores |
| `dev` | Intégration : développement en cours |

- **Feature** : `git checkout -b feat/ma-feature` depuis `dev` → Pull Request vers `dev`
- **Hotfix** : `git checkout -b hotfix/mon-fix` depuis `main` → PR vers `main`, puis back-merge vers `dev`
- **Règle d'or** : ouvre **toujours** ta PR vers `dev`. `main` ne reçoit que les releases et les hotfixes validés. Jamais de push direct sur `main` ni `dev`.

> **Conseillé** : [git-flow-next](https://github.com/gittower/git-flow-next), l'outil CLI moderne qui automatise ce flux (`git flow feature start ma-feature`, `git flow hotfix finish mon-fix`…). Documentation : [git-flow.com](https://git-flow.com).

## Commits

- Messages courts et précis, en anglais, préfixés : `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`
- Commits atomiques : une étape logique par commit
- Ces préfixes fixent la version de la prochaine release : `fix:` → patch, `feat:` → mineure, `feat!:` ou `BREAKING CHANGE:` → majeure. Ne modifie jamais les versions à la main : voir [docs/RELEASES.md](docs/RELEASES.md)
- Après toute modification de `package.json`, lance `npm install` pour synchroniser `package-lock.json` (un lock désynchronisé casse `npm ci` en CI et sur EAS)

## Avant de pousser

```bash
npm run lint        # ESLint propre
npx tsc --noEmit    # types OK
npm run test:ci     # tests Jest
```

La CI rejoue ces vérifications à chaque PR : lint + `tsc` sur tout le projet, puis les tests liés aux répertoires modifiés (sélection via `scripts/ci-tests.js` + `jest --findRelatedTests`). Un commentaire de diagnostic est posté sur la PR avec le résultat et un lien vers les logs.

## Pull Requests

- Décris le **pourquoi** du changement, pas seulement le quoi ; le [template de PR](.github/PULL_REQUEST_TEMPLATE.md) se remplit automatiquement
- Garde les PR focalisées : une fonctionnalité ou un correctif à la fois
- Les répertoires ont des propriétaires (voir `.github/CODEOWNERS`) : WebAurion/données → `@dd060606`, natif/widgets → `@BreizhHardware`, app/UI et reste → `@sony-level`

## Conventions de code

- TypeScript strict, ESLint + Prettier (`npm run pretty` avant de committer)
- UI : primitives `components/ui/` + tokens de thème (`tokens/palettes.ts`), pas de couleurs en dur
- Styles via NativeWind/Tailwind ; icônes via le jeu `components/icons` (lucide)
- Tests : un fichier `__tests__/<sujet>.test.ts(x)` par sujet ; les nouveaux fichiers sont automatiquement détectés par le sélecteur CI ; penser à les ajouter au mapping de `scripts/ci-tests.js` s'ils couvrent un répertoire

## Environnement

Node.js ≥ 20, `npm install`, puis dev build EAS (`eas build --platform android --profile development`) et `npm start`. Détails dans le [README](README.md#démarrage-rapide).

## Questions

Ouvre une issue GitHub ou contacte le club Appen. Pour les bugs, l'app intègre aussi un formulaire de signalement (Réglages → Signaler un problème).
