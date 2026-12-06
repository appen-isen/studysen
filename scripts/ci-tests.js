#!/usr/bin/env node
// Sélection des tests Jest à jouer pour une pull request.
//
// Usage : node scripts/ci-tests.js <base>
//   <base> : plage de commits différenciée, ex. "origin/main...HEAD"
//
// Sortie standard :
//   "ALL"                    → jouer toute la suite (npm run test:ci)
//   "NONE"                   → aucun fichier testable modifié (rien à jouer)
//   __tests__/a __tests__/b… → jouer ces fichiers (jest --runTestsByPath)
//
// Règle :
//   1. le noyau CORE est toujours joué (tests les plus importants) ;
//   2. chaque répertoire modifié ajoute les tests de BY_DIR ;
//   3. un fichier de test modifié est joué ;
//   4. jest --findRelatedTests ajoute tous les tests qui importent (directement
//      ou transitivement) les fichiers modifiés — vérifie l'intégration au
//      reste des composants ;
//   5. une config globale ou un fichier non mappé → toute la suite.

const { execSync } = require("child_process");
const { readdirSync } = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const TESTS_DIR = path.join(ROOT, "__tests__");

// ─── Noyau : joués à chaque pull request ─────────────────────────────────────
// Démarrage/connexion (l'app est inutilisable sans), coquille de navigation,
// thème, planning (données principales) et profil étudiant.
const CORE = [
    "startup",
    "aurionLogin",
    "autoLogin",
    "navigation",
    "dock",
    "themeConsumers",
    "planning",
    "studentProfile"
];

// ─── Répertoire modifié → tests en plus du noyau ─────────────────────────────
const BY_DIR = {
    // Scraping et session WebAurion
    "webAurion/": [
        "aurionLogin",
        "sessionQueue",
        "absences",
        "planning",
        "studentProfile"
    ],
    // Synchronisation, auth, démarrage
    "services/": ["startup", "autoLogin", "auth", "season", "absences"],
    // Stores persistés (réglages, profil, absences, synchro)
    "stores/": [
        "auth",
        "dock",
        "profileInfo",
        "seasonalSettings",
        "absences",
        "themeProvider"
    ],
    // Thème et couleurs résolues
    "providers/": ["themeProvider", "themeConsumers"],
    // Hooks (info étudiant, scroll du dock, polices, routage notifications)
    "hooks/": [
        "dock",
        "themeConsumers",
        "profileInfo",
        "fontFallback",
        "fontTimeout"
    ],
    // Composants : dock, menu profil, icônes, avatar, décorations
    "components/": [
        "icons",
        "dock",
        "profile",
        "santaHat",
        "defaultAvatar",
        "navigation"
    ],
    // Écrans et routes
    "app/": ["navigation", "dock", "profile", "startup"],
    // Utilitaires (dates, notes, absences, images, avatar…)
    "utils/": [
        "tokens",
        "season",
        "postImage",
        "planning",
        "absences",
        "studentProfile",
        "icons"
    ],
    // Tokens, couleurs, polices, tracés du logo
    "constants/": ["tokens", "typography", "icons"],
    // Helpers partagés (cn, …)
    "lib/": ["tokens"],
    // Widgets Android (TSX) : test dédié + dépendances via findRelatedTests
    "widgets/": ["widgets"],
    // Pipeline et script de sélection des tests : tout rejouer pour les valider
    ".github/": "ALL",
    "scripts/": "ALL",
    // Code natif / cibles hors Jest : on rejoue tout par sécurité
    "modules/": "ALL",
    "targets/": "ALL",
    "android/": "ALL",
    "ios/": "ALL"
};

// Fichiers racine dont la modification peut tout casser → suite complète
const GLOBAL_FILES = new Set([
    "package.json",
    "package-lock.json",
    "app.json",
    "components.json",
    "babel.config.js",
    "metro.config.js",
    "tsconfig.json",
    "jest.config.js",
    "jest.config.ts",
    "eslint.config.mjs",
    ".eslintrc.js"
]);

// Fichiers sans incidence sur les tests (ignorés)
const IGNORED_EXT = /\.(md|txt|png|jpe?g|svg|gif|webp|ico|ttf|otf|json|yml|yaml|gitignore|lockb?)$/i;

// Fichiers réellement présents dans __tests__ : nom sans extension → nom complet
// (évite les noms obsolètes et gère .test.ts comme .test.tsx)
function availableTests() {
    const map = new Map();
    for (const f of readdirSync(TESTS_DIR)) {
        const m = f.match(/^(.+)\.test\.tsx?$/);
        if (m) map.set(m[1], f);
    }
    return map;
}

function main() {
    const base = process.argv[2];
    if (!base) {
        console.error("Usage: node scripts/ci-tests.js <base|HEAD|--files f1 f2 …>");
        process.exit(2);
    }

    // "--files f1 f2 …" : liste explicite (test local), sinon diff git
    const changed =
        base === "--files"
            ? process.argv.slice(3)
            : execSync(`git diff --name-only ${base}`, {
                  cwd: ROOT,
                  encoding: "utf8"
              })
                  .split("\n")
                  .map((f) => f.trim())
                  .filter(Boolean);

    console.error(`Fichiers modifiés (${changed.length}) :`);
    for (const f of changed) console.error(`  ${f}`);

    const available = availableTests();
    const selected = new Set();
    let all = false;
    // Au moins un fichier qui peut changer le résultat des tests
    let testable = false;

    for (const file of changed) {
        // Un fichier de test modifié est joué tel quel
        const testMatch = file.match(/^__tests__\/(.+)\.test\.tsx?$/);
        if (testMatch) {
            testable = true;
            if (available.has(testMatch[1])) selected.add(testMatch[1]);
            continue;
        }
        if (GLOBAL_FILES.has(file)) {
            all = true;
            break;
        }
        const dir = Object.keys(BY_DIR).find((prefix) =>
            file.startsWith(prefix)
        );
        // Pipeline (.github/*.yml) : rejouée même si l'extension est ignorée
        if (IGNORED_EXT.test(file) && !(dir && BY_DIR[dir] === "ALL")) continue;
        testable = true;
        if (!dir) {
            // Fichier de code hors des répertoires connus : suite complète
            if (/\.(tsx?|jsx?)$/.test(file)) {
                all = true;
                break;
            }
            continue;
        }
        const mapped = BY_DIR[dir];
        if (mapped === "ALL") {
            all = true;
            break;
        }
        for (const t of mapped) if (available.has(t)) selected.add(t);
    }

    if (all) {
        console.error("→ Changement global ou non mappé : suite complète");
        console.log("ALL");
        return;
    }

    if (!testable) {
        console.error("→ Aucun fichier testable modifié : pas de tests");
        console.log("NONE");
        return;
    }
    // Noyau : joué dès qu'un fichier testable change
    for (const t of CORE) if (available.has(t)) selected.add(t);

    const paths = new Set(
        [...selected].sort().map((t) => `__tests__/${available.get(t)}`)
    );

    // Intégration : tout test qui dépend (directement ou transitivement) d'un
    // fichier modifié est joué, même hors du mapping (jest --findRelatedTests)
    const codeFiles = changed.filter((f) => /\.(tsx?|jsx?)$/.test(f));
    if (codeFiles.length) {
        try {
            const related = execSync(
                `npx --no-install jest --listTests --findRelatedTests ${codeFiles
                    .map((f) => `"${f}"`)
                    .join(" ")}`,
                { cwd: ROOT, encoding: "utf8" }
            );
            for (const line of related.split("\n")) {
                const m = line.trim().match(/__tests__\/(.+\.test\.tsx?)$/);
                if (m) paths.add(`__tests__/${m[1]}`);
            }
        } catch {
            // Graphe de dépendances illisible : prudence, suite complète
            console.error("→ findRelatedTests impossible : suite complète");
            console.log("ALL");
            return;
        }
    }

    const list = [...paths];

    console.error(`→ ${list.length} fichier(s) de test :`);
    for (const p of list) console.error(`  ${p}`);
    console.log(list.join(" "));
}

main();
