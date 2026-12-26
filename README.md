# Chronor — Transforme ton temps en or

🌐 **Application en ligne (Cloud Run — `europe-west1`)** : https://chronor-yfpgw5jc7a-ew.a.run.app

**Chronor** est une application quotidienne **PWA & synchronisée multi-appareils** (Google Sign-In + Firestore temps réel) conçue pour réunir trois leviers essentiels au même endroit : **optimiser ton temps**, **gagner & garder plus d’argent**, et **t’amuser chaque jour sans culpabilité**.

---

## Les 5 espaces de Chronor

### 1. Aujourd’hui — Le Cadran du Jour *(Temps & Focus)*
- **Sélecteur d’énergie quotidienne** (*Mode Turbo*, *Croisière*, *Économie*) qui calibre ton objectif de Focus et ton multiplicateur d’Écus.
- **Focus Forge** : chronomètre horloger SVG avec calcul en direct de la **valeur créée en euros** selon ton taux horaire + **studio sonore génératif Web Audio API** (*Silence*, *Pluie*, *Bruit brun*, *Onde 174 Hz* — 100 % hors-ligne).
- **Plan Tactique 1-3-5** : 1 Quête Royale (`+90 Écus`), 3 Missions Clés (`+40 Écus`), 5 Actions Express (`+15 Écus`), lançables en 1 clic dans le Focus Forge.
- **Rituel du Soir (60 secondes)** & **Heatmap d’Élan sur 12 semaines**.

### 2. Arbitre Temps ↔ Argent *(Décisions ultra-rapides)*
- **Calibrateur de Taux Horaire Réel (THR)** : calcule ton vrai `€/h` net en incluant trajets, temps cachés et revenus annexes (ou ton taux cible).
- **Test « Est-ce que ça vaut mon temps ? »** : compare le taux horaire implicite d’une tâche ou corvée à ton repère pour savoir s’il faut foncer, regrouper ou déléguer.
- **Test « Coût en Heures de Vie »** : convertit un achat envisagé en heures/jours de vie, `€/heure` d’usage et valeur future investie à 7 % sur 10 ans — avec bouton **« J’ai résisté ! »** qui crédite directement ton objectif et tes Écus.

### 3. L’Atelier Cash *(Gagner & Optimiser)*
- **Studio Achat-Revente & Side-Hustles** : pipeline complet (`Radar → En stock → En vente → Encaissé`) avec presets de commissions françaises (**Vinted**, **Leboncoin**, **eBay FR**, **Cardmarket**, **StockX**, **Malt**, **Micro-entreprise URSSAF vente/services**), calcul net du profit, marge %, ROI %, taux horaire réel et **export CSV**.
- **Chasseur de Fuites & Abonnements** : calcule le coût annuel, le coût en heures de vie et l’impact investi sur 10 ans de chaque prélèvement ; couper une fuite rapporte `+60 Écus`.
- **Objectifs Financés & Effet Boule de Neige** : graphique SVG interactif de projection composée (capital initial, apports mensuels, rendement et horizon).
- **Catalogue d’Actions Cash Concrètes** : 10 plans d’action adaptés à la France (revente, renégociation contrats, cashback, side-hustles) envoyables dans ton Cadran du Jour en 1 clic.

### 4. L’Arène *(S’amuser en 1 à 3 minutes)*
- **Marché Express (60 s)** : mini-jeu de trading/flip nerveux avec 4 actifs collectibles, sparklines en direct, flashs d’actualité et classement de fin de séance.
- **Chrono-Précision** : double épreuve *Horloge Aveugle* (3 s / 5 s à la milliseconde près) et *Éclair Réflexe*.
- **Carillon d’Or** : jeu de mémoire musicale pentatonique synthétisé en Web Audio API.
- **Roue Anti-Ennui (Sérendipité)** : choisis ton temps libre (5 / 15 / 30 min) et ton humeur (*Fun*, *Cash*, *Énergie*, *Culture*) pour tirer une micro-action immédiate (et ajoute tes propres idées).

### 5. Boutique & RPG *(Progression & Sauvegarde)*
- **Profil Alchimiste** : niveaux progressifs, titres horlogers, 4 attributs (*Maîtrise du Temps*, *Flair Financier*, *Vitalité*, *Audace*) et **12 succès** à débloquer.
- **Boutique de Plaisirs Sans Culpabilité** : transforme tes Écus gagnés en vrais bons de plaisir personnalisés (loisir, resto, achat kiff, repos).
- **Synchronisation multi-appareils & Sauvegarde JSON** : connexion Google sécurisée, synchronisation temps réel entre téléphone et ordinateur, règles Firestore strictement isolées par propriétaire (`firestore.rules`), export/import JSON complet, thème clair (*Atelier Papier*) / sombre (*Atelier Nuit*), raccourcis clavier (`1`–`5`, `⌘K` / `Ctrl+K`).

---

## Démarrage rapide (local)

```bash
npm install
npm run dev
```

### Commandes disponibles

```bash
npm run dev      # Serveur de développement Vite
npm test         # Suite de tests unitaires Vitest (finance, arbitrage, RPG, marché, stockage)
npm run lint     # Analyse statique Oxlint
npm run build    # Vérification TypeScript + build de production (dist/)
npm start        # Serveur Node.js/Express (port $PORT ou 8080) servant dist/
```

## Architecture

```text
Chronor/
├── public/                     # Manifeste PWA, Service Worker offline, emblème & icônes
├── server.js                   # Serveur Express léger servant dist/ sur Cloud Run ($PORT)
├── firebase-applet-config.json # Configuration Web SDK Firebase + base nommée chronor-db
├── firebase-blueprint.json     # Modèle de données des 10 collections Firestore
├── firestore.rules             # Règles de sécurité Firestore (accès strict par propriétaire)
├── src/
│   ├── firebase.ts             # Initialisation Auth (Google Sign-In) + Firestore + gestion d’erreurs
│   ├── types.ts                # Modèles TypeScript stricts
│   ├── data/                   # Catalogues FR (plateformes, idées cash, roue, succès) + seeds
│   ├── engine/                 # Moteurs métier purs, sync Firestore, Web Audio API, tests Vitest
│   ├── state/                  # Store React global temps réel + chronomètre Focus persistant
│   ├── components/             # FocusDial, CommandPalette (⌘K), HeatmapChart, ProjectionChart, ToastStack
│   ├── views/                  # TodayView, ArbitrageView, CashView, ArenaView, ProgressView
│   └── styles/                 # Design system CSS modulaire (Atelier Papier / Atelier Nuit)
└── .github/workflows/          # CI automatisée (tests, lint, build)
```

## Licence

MIT
