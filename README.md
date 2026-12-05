<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/branding/logo-light.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/branding/logo-dark.svg">
  <img alt="Studysen" src="assets/branding/logo-dark.svg" width="280">
</picture>

**L'application mobile des étudiants de l'ISEN — planning, notes et vie étudiante, synchronisées avec WebAurion.**

[![CI](https://github.com/appen-isen/studysen/actions/workflows/ci.yml/badge.svg)](https://github.com/appen-isen/studysen/actions/workflows/ci.yml)
[![Expo SDK 58](https://img.shields.io/badge/Expo_SDK-58-000020?logo=expo&logoColor=white)](https://expo.dev)
[![React Native 0.88](https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=white)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/Licence-Apache_2.0-blue)](LICENSE)

<a href="https://apps.apple.com/us/app/studysen/id6753770477"><img alt="Télécharger sur l'App Store" height="50" src="https://tools.applemediaservices.com/api/badges/download-on-the-app-store/black/fr-fr?releaseDate=1727654400"></a>
<a href="https://play.google.com/store/apps/details?id=fr.appen.studysen"><img alt="Disponible sur Google Play" height="50" src="https://play.google.com/intl/en_us/badges/static/images/badges/fr_badge_web_generic.png"></a>

</div>

## Fonctionnalités

- **Connexion WebAurion** automatique — planning, notes par semestre, absences et indisponibilités
- **Accueil intelligent** — cours en cours et à venir, posts et événements des clubs
- **Mode hors ligne** — données sauvegardées en local, connexion instantanée
- **Notifications** — rappels de cours et nouveaux posts de clubs
- **Widgets** Android & iOS — cours du jour et prochain cours sur l'écran d'accueil
- **Rapports de bugs** et demandes de fonctionnalités intégrés à l'app

Les responsables communication des clubs gèrent leurs événements via l'espace dédié : [clubs.studysen.fr](https://clubs.studysen.fr).

## Démarrage rapide

**Prérequis** : Node.js ≥ 20, Git, un compte Expo et [`eas-cli`](https://docs.expo.dev/build/setup/) (`npm i -g eas-cli`).

```bash
# 1. Cloner et installer
git clone https://github.com/appen-isen/studysen.git
cd studysen && npm install

# 2. Créer le development build (une seule fois par appareil)
eas build --platform android --profile development   # ou ios

# 3. Installer le build sur l'appareil, puis lancer Metro
npm start
# → scanner le QR code avec l'app Studysen installée
```

## Commandes

| Commande | Rôle |
|---|---|
| `npm start` | Serveur de dev Expo (Metro) |
| `npm run android` / `npm run ios` | Build & lancement natif local |
| `npm run test:ci` | Suite de tests Jest |
| `npm run lint` | ESLint |
| `npm run pretty` | Formatage Prettier |
| `npm run build-dev` / `build-preview` / `build-prod` | Builds EAS (dev, preview, production) |
| `npm run update-preview` / `update-production` | Mise à jour OTA (EAS Update) |

## Contribution

- `main` → production (stores) · `dev` → intégration
- **Feature** : branche `feat/ma-feature` depuis `dev`, PR vers `dev`
- **Hotfix** : branche `hotfix/mon-fix` depuis `main`, PR vers `main` puis back-merge vers `dev`
- La CI vérifie lint, types (`tsc`) et joue les tests liés aux fichiers modifiés à chaque PR

## Stack

[React Native](https://reactnative.dev) · [Expo](https://expo.dev) · [TypeScript](https://www.typescriptlang.org) · [NativeWind](https://www.nativewind.dev) · [Zustand](https://github.com/pmndrs/zustand) · [Jest](https://jestjs.io) · Backend vie étudiante : [studysen-backend](https://github.com/appen-isen/studysen-backend) (Express + Docker)

---

<div align="center">
Développé par le club <a href="https://github.com/appen-isen">Appen</a> — ISEN Ouest · Licence <a href="LICENSE">Apache 2.0</a>
</div>
