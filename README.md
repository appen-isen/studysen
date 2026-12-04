# Studysen

Studysen est un projet d'application mobile développé en React Native avec Expo et TypeScript par le club Appen. L'objectif de ce projet est de fournir une expérience mobile intuitive pour les étudiants.

## 📲 Télécharger l'application

<a href="https://apps.apple.com/us/app/studysen/id6753770477" target="_blank" rel="noopener noreferrer">
    <img alt="Télécharger sur l'App Store" width="200px" src="https://tools.applemediaservices.com/api/badges/download-on-the-app-store/black/fr-fr?releaseDate=1727654400">
</a>
<br>
<a href="https://play.google.com/store/apps/details?id=fr.appen.studysen" target="_blank" rel="noopener noreferrer">
    <img alt="Disponible sur Google Play" width="200px" src="https://play.google.com/intl/en_us/badges/static/images/badges/fr_badge_web_generic.png">
</a>

## 🎯 Fonctionnalités

- Authentification automatique avec compte WebAurion
- Emploi du temps WebAurion
- Notes WebAurion par semestre avec moyenne générale
- Affichage du cours actuel et à venir sur la page d'accueil
- Sauvegarde du planning et des notes en local - Mode hors ligne et connexion instantanée
- Posts et événements des clubs pour la vie étudiante
- Notifications rappels de cours et pour les nouveaux posts de clubs
- Demande de nouvelles fonctionnalités et rapports de bugs directement depuis l'application

## Espace Clubs (Communication)

Les responsables communication des clubs peuvent gérer leurs événements et leurs posts depuis l'espace dédié:

- https://clubs.studysen.fr

Note: lorsqu'un club est créé, une demande de validation nous est automatiquement envoyée pour confirmer le club avant publication.

## 🚀 Installation et configuration

### Prérequis

- Node.js (>= 16.x recommandé)
- Git

### Étapes d'installation

1. Clonez le dépôt :
    ```bash
    git clone https://github.com/appen-isen/studysen.git
    cd studysen
    ```
2. Installez les dépendances :
    ```bash
    npm install
    ```
3. Build de l'application en mode développement:
    ```bash
    npm run build-dev
    ```
4. Installer l'application (development build) sur votre smartphone.
5. Lancer l'application en mode développement :
    ```bash
    npm start
    ```
Scannez le QR code affiché dans le terminal sur votre smartphone pour tester l'application.

## Version web

La version web réutilise les écrans de l'application mobile : accueil, cours en
liste ou à la semaine, détail des cours, notes, clubs, profil et thème clair/sombre.
Elle nécessite Node.js 22 ou supérieur. Les relais HTTP ne demandent aucune dépendance supplémentaire.

### Développement

```bash
npm install
npm run web
```

Ouvrir l'adresse affichée par Expo. Metro relaie WebAurion et les services
Studysen sur la même origine : aucune extension CORS ni application Tauri n'est nécessaire.
Le bouton de démonstration utilise exclusivement des données fictives.

### Version compilée et hébergement

```bash
npm run build:web
npm run start:web
```

Ouvrir `http://127.0.0.1:3000`. Les liens directs vers `/planning`, `/notes`,
`/rooms` ou `/settings` sont servis par ce même serveur. `GET /healthz` permet de
vérifier qu'il fonctionne. Pour changer l'adresse d'écoute :

```bash
HOST=0.0.0.0 PORT=3000 npm run start:web
```

Le dossier `dist/` seul ne suffit pas : le serveur `server/web.cjs` doit également
être exécuté, car il fournit les relais `/webAurion`, `/_clubs` et `/_api`.
Les hôtes distants sont fixés dans le code et les cookies ISEN ne sont jamais
transmis au backend des clubs.

En production, placer le serveur derrière HTTPS et activer les cookies sécurisés :

```bash
HOST=127.0.0.1 PORT=3000 WEB_SECURE_COOKIES=1 npm run start:web
```

Exemple Nginx (dans un serveur HTTPS déjà configuré) :

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 15m;
}
```

Utiliser `WEB_TRUST_PROXY=1` uniquement si le serveur n'est accessible qu'à travers
un reverse proxy de confiance qui réécrit `X-Forwarded-Proto`.
Ne pas journaliser les mots de passe, corps de requête ou cookies sur le proxy.

### Session et fonctionnalités

- Connexion avec l'identifiant ENT ISEN Ouest, comme sur WebAurion.
- Session restaurée à partir du cookie HttpOnly, sans mot de passe dans le stockage du navigateur.
- Photo personnelle WebAurion affichée dans le profil, conservée uniquement en mémoire pendant la session ; initiales en cas d’absence ou d’erreur.
- Rechargement du mode démo conservé dans le même onglet, sans identifiants enregistrés.
- Déconnexion supprimant le cookie et les cours/notes en cache.
- Les cours et notes sont mis en cache localement ; les erreurs réseau sont signalées.
- Les notifications natives et widgets restent réservés aux applications mobiles.
- L'écran Salles affiche les occupations connues du planning personnel : il ne garantit pas
  la disponibilité globale des salles et n'inclut pas les autres promotions.
- L'accès aux données réelles reste dépendant du service WebAurion et des droits du compte.

### Vérifications

```bash
npm run test:web
npx tsc --noEmit
npm run build:web
```

Les tests couvrent les parcours navigateur/mobile/Tauri, la restauration de session,
les relais, les liens directs, la déconnexion et le refus des requêtes d'origine tierce.
Ils utilisent des données de test ; aucun identifiant réel n'est inclus dans les sources.

## Backend

Le backend de l'application permet de gérer la partie vie étudiante (posts, événements, etc.) et est développé en Express.js. Il est facilement déployable en utilisant Docker. Le code source du backend est disponible dans le dépôt [studysen-backend](https://github.com/appen-isen/studysen-backend)

## 🤝 Contribution

Flux Git:

- **Branches principales:**
    - main: production (version publiée sur les stores)
    - dev: intégration (développement en cours)
- **Features:** partez de dev, nommez `feat/ma-feature`, puis Pull Request vers dev.
- **Hotfixes:** partez de main, nommez `hotfix/mon-correctif`, puis Pull Request vers main et back-merge vers dev.

Exemples de commandes:

```bash
# Nouvelle fonctionnalité
git checkout dev
git pull
git checkout -b feat/ma-feature
# ... commits ...
git push -u origin feat/ma-feature
# Ouvrir une PR vers dev

# Correctif urgent en prod (hotfix)
git checkout main
git pull
git checkout -b hotfix/bug-critique
# ... commits ...
git push -u origin hotfix/bug-critique
# Ouvrir une PR vers main, puis merger main -> dev
```

## 🛠️ Build de l'application

Pour constuire l'application (obtenir un exécutable Android/iOS), vous pouvez utiliser la démarche suivante:

1. Installer les service EAS

    ```bash
    npm install --global eas-cli
    ```

2. Connectez-vous à votre compte Expo (il doit faire parti de l'organisation Appen)

    ```bash
    eas login
    ```

3. Construire l'application
    - En mode 'preview':

        ```bash
        eas build --platform all --profile preview
        ```

    - En mode 'production':

        ```bash
        eas build --platform all --profile production
        ```

4. Faire une mise à jour rapide (quickfix)

    ```bash
    eas update --channel preview --message "[message]"
    ```

    ou

    ```bash
    eas update --channel production --message "[message]"
    ```

5. Déployer une mise à jour sur les stores.

    - Augmenter la version dans le fichier `app.json` et `package.json`
    - Faire une release sur GitHub
    - Lancer la commande suivante pour publier sur les stores:

        ```bash
        eas submit --platform all --profile production
        ```
    - Finir la publication sur les stores (Apple et Google) via les interfaces web.

## 🤖 Technologies utilisées

- **React Native** : Framework pour le développement d'applications mobiles (Android et iOS).
- **Expo** : Outils et services pour développer et déployer l'application.
- **Typescript** : Typage statique pour JavaScript.
- **Express**: Framework pour le backend

## 📚 Bibliothèques utilisées

- **[Zustand](https://github.com/pmndrs/zustand)** : Pour la gestion des variables globales de l'application
- **[WebAurion API](https://github.com/dd060606/WebAurion-API)** : Pour communiquer avec WebAurion

### Ressources utiles

- [Documentation React Native](https://reactnative.dev/docs/getting-started)
- [Documentation Expo](https://docs.expo.dev)
