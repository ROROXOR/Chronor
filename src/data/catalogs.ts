import type { ActivityVibe, PlatformId } from '../types'

export interface PlatformFeeRule {
  id: PlatformId
  label: string
  ratePct: number
  fixedEur: number
  note: string
}

export const PLATFORM_RULES: Record<PlatformId, PlatformFeeRule> = {
  vinted: {
    id: 'vinted',
    label: 'Vinted',
    ratePct: 0,
    fixedEur: 0,
    note: '0 % côté vendeur (protection acheteur payée par l’acheteur)',
  },
  leboncoin: {
    id: 'leboncoin',
    label: 'Leboncoin',
    ratePct: 0,
    fixedEur: 0,
    note: '0 % particulier en main propre ou paiement sécurisé',
  },
  ebay: {
    id: 'ebay',
    label: 'eBay FR',
    ratePct: 10,
    fixedEur: 0.35,
    note: '≈ 10 % + 0,35 € de frais fixes selon catégorie',
  },
  cardmarket: {
    id: 'cardmarket',
    label: 'Cardmarket',
    ratePct: 5,
    fixedEur: 0,
    note: '5 % de commission standard sur la vente',
  },
  stockx: {
    id: 'stockx',
    label: 'StockX',
    ratePct: 12,
    fixedEur: 0,
    note: '≈ 9 % frais vendeur + 3 % traitement paiement',
  },
  malt: {
    id: 'malt',
    label: 'Malt / Freelance',
    ratePct: 10,
    fixedEur: 0,
    note: '10 % frais plateforme (dégressifs après 3 mois)',
  },
  urssaf_vente: {
    id: 'urssaf_vente',
    label: 'Micro-entreprise (Achat-Revente)',
    ratePct: 12.3,
    fixedEur: 0,
    note: '12,3 % cotisations sociales BIC marchandises',
  },
  urssaf_service: {
    id: 'urssaf_service',
    label: 'Micro-entreprise (Prestation)',
    ratePct: 24.6,
    fixedEur: 0,
    note: '≈ 24,6 % cotisations sociales BNC/prestations',
  },
  direct: {
    id: 'direct',
    label: 'Direct / Cash / Sans frais',
    ratePct: 0,
    fixedEur: 0,
    note: 'Aucune commission intermédiaire',
  },
}

export interface CashIdea {
  id: string
  title: string
  category: 'Revente' | 'Optimisation' | 'Side-Hustle' | 'Cashback'
  minutes: number
  potentialEur: number
  difficulty: 'Facile' | 'Moyen' | 'Avancé'
  steps: string[]
}

export const CASH_IDEAS_CATALOG: CashIdea[] = [
  {
    id: 'idea-closet-blitz',
    title: 'Blitz 30 min : 3 objets dormants sur Vinted / Leboncoin',
    category: 'Revente',
    minutes: 30,
    potentialEur: 65,
    difficulty: 'Facile',
    steps: [
      'Repère 3 objets non utilisés depuis 6 mois (tech, vêtements, cartes, jeux).',
      'Prends 4 photos en lumière naturelle sur fond neutre.',
      'Fixe le prix 10 % sous la moyenne vendue pour une vente sous 48h.',
    ],
  },
  {
    id: 'idea-telecom-negotiation',
    title: 'Renégocier forfait mobile + box internet en 15 min',
    category: 'Optimisation',
    minutes: 15,
    potentialEur: 180,
    difficulty: 'Facile',
    steps: [
      'Note ton tarif actuel et compare avec les offres sans engagement du moment.',
      'Appelle le service résiliation (ou chat) avec le RIO prêt.',
      'Demande l’alignement tarifaire ou bascule en 5 min sans coupure.',
    ],
  },
  {
    id: 'idea-card-lot-split',
    title: 'Arbitrage de lots (TCG / Sneakers / Vinyles / Lego)',
    category: 'Revente',
    minutes: 45,
    potentialEur: 90,
    difficulty: 'Moyen',
    steps: [
      'Cible les lots mal photographiés ou titres incomplets le soir/week-end.',
      'Vérifie les 5 dernières ventes réussies avant d’enchérir ou négocier.',
      'Revends les pièces maîtresses à l’unité et regroupe le reste en lot.',
    ],
  },
  {
    id: 'idea-bank-fees',
    title: 'Audit frais bancaires & assurance carte',
    category: 'Optimisation',
    minutes: 20,
    potentialEur: 140,
    difficulty: 'Facile',
    steps: [
      'Ouvre ton récapitulatif annuel de frais bancaires.',
      'Supprime les options doublons (assurance moyens de paiement, tenue de compte).',
      'Compare une banque en ligne gratuite avec prime d’ouverture si pertinent.',
    ],
  },
  {
    id: 'idea-micro-service',
    title: 'Pack express IA / Notion / Script automatisé pour PME',
    category: 'Side-Hustle',
    minutes: 90,
    potentialEur: 250,
    difficulty: 'Avancé',
    steps: [
      'Identifie une tâche répétitive que tu sais déjà automatiser (tableur, veille, site).',
      'Crée une démo avant/après de 2 minutes en vidéo.',
      'Propose un forfait clé-en-main à 3 contacts de ton réseau.',
    ],
  },
  {
    id: 'idea-insurance-hamon',
    title: 'Loi Hamon / Lemoine : réviser assurance auto, habitation ou emprunteur',
    category: 'Optimisation',
    minutes: 35,
    potentialEur: 320,
    difficulty: 'Moyen',
    steps: [
      'Récupère tes avis d’échéance actuels.',
      'Fais 2 devis à garanties équivalentes en 10 minutes.',
      'Laisse le nouvel assureur gérer la résiliation automatiquement.',
    ],
  },
  {
    id: 'idea-cashback-stack',
    title: 'Empiler bons d’achat remisés + cashback sur tes courses habituelles',
    category: 'Cashback',
    minutes: 15,
    potentialEur: 120,
    difficulty: 'Facile',
    steps: [
      'Liste tes 3 enseignes récurrentes (supermarché, carburant, bricolage).',
      'Vérifie les bons d’achat à -3 % / -6 % (CE, banques, applis cashback).',
      'N’achète jamais plus que prévu : applique uniquement sur ton budget normal.',
    ],
  },
  {
    id: 'idea-digital-template',
    title: 'Transformer un outil perso en template vendable (19 €)',
    category: 'Side-Hustle',
    minutes: 120,
    potentialEur: 190,
    difficulty: 'Avancé',
    steps: [
      'Nettoie un tableur, script Python ou dashboard qui te fait déjà gagner du temps.',
      'Ajoute un guide de 1 page et 3 captures propres.',
      'Publie sur Gumroad / LemonSqueezy et partage un retour d’expérience concret.',
    ],
  },
  {
    id: 'idea-energy-check',
    title: 'Vérifier ton contrat électricité / gaz (HP/HC vs Base)',
    category: 'Optimisation',
    minutes: 20,
    potentialEur: 160,
    difficulty: 'Facile',
    steps: [
      'Télécharge ta courbe de consommation Linky sur l’espace Enedis.',
      'Compare le coût réel Base vs Heures Creuses sur le médiateur de l’énergie.',
      'Ajuste la puissance kVA si ton pic annuel reste bien en dessous.',
    ],
  },
  {
    id: 'idea-local-repair-flip',
    title: 'Nettoyage & remise à neuf express (Tech / Audio / Mobilier)',
    category: 'Revente',
    minutes: 60,
    potentialEur: 110,
    difficulty: 'Moyen',
    steps: [
      'Repère des objets fonctionnels vendus poussiéreux ou avec câble manquant.',
      'Nettoie impeccablement, teste chaque fonction et ajoute un câble générique neuf.',
      'Publie une annonce transparente, propre et rassurante avec vidéo de test.',
    ],
  },
]

export interface WheelActivity {
  id: string
  title: string
  minutes: 5 | 15 | 30
  vibe: ActivityVibe
  bonusText: string
}

export const BUILTIN_WHEEL_ACTIVITIES: WheelActivity[] = [
  {
    id: 'w-1',
    title: 'Défi Inbox Zéro Express : archive ou supprime 15 mails inutiles',
    minutes: 5,
    vibe: 'energie',
    bonusText: 'Allège immédiatement la charge mentale.',
  },
  {
    id: 'w-2',
    title: 'Trouve 1 objet autour de toi à revendre et estime sa cote en 3 min',
    minutes: 5,
    vibe: 'cash',
    bonusText: 'Souvent 15 à 50 € qui dorment à portée de main.',
  },
  {
    id: 'w-3',
    title: 'Lance une partie de Marché Express et tente de battre ton record',
    minutes: 5,
    vibe: 'fun',
    bonusText: '60 secondes de pur adrénaline trading.',
  },
  {
    id: 'w-4',
    title: 'Respiration carrée 4-4-4-4 + grand verre d’eau loin de l’écran',
    minutes: 5,
    vibe: 'energie',
    bonusText: 'Reset neurologique prouvé en 4 minutes.',
  },
  {
    id: 'w-5',
    title: 'Écris un message sympa à un ami ou proche sans raison particulière',
    minutes: 5,
    vibe: 'fun',
    bonusText: 'Le meilleur ROI bonheur par minute.',
  },
  {
    id: 'w-6',
    title: 'Désabonne-toi de 5 newsletters et vérifie 1 prélèvement bancaire',
    minutes: 15,
    vibe: 'cash',
    bonusText: 'Moins de bruit + économies invisibles.',
  },
  {
    id: 'w-7',
    title: 'Prends 3 photos propres d’un objet à vendre et publie l’annonce maintenant',
    minutes: 15,
    vibe: 'cash',
    bonusText: 'Action imparfaite > projet parfait jamais posté.',
  },
  {
    id: 'w-8',
    title: 'Découvre un album inconnu (vinyle/streaming) en marchant 15 minutes',
    minutes: 15,
    vibe: 'culture',
    bonusText: 'Mouvement + curiosité = idées neuves.',
  },
  {
    id: 'w-9',
    title: 'Note 3 idées de projets ou flips fous dans un carnet sans te censurer',
    minutes: 15,
    vibe: 'fun',
    bonusText: 'La quantité produit les pépites.',
  },
  {
    id: 'w-10',
    title: 'Lis un article de fond sur un sujet hors de ton métier (science, histoire, design)',
    minutes: 15,
    vibe: 'culture',
    bonusText: 'Connecte des idées que personne ne relie.',
  },
  {
    id: 'w-11',
    title: 'Sprint Rangement Chronométré : 1 zone complète (bureau, sac ou tiroir)',
    minutes: 15,
    vibe: 'energie',
    bonusText: 'Un espace net fait gagner des heures toute la semaine.',
  },
  {
    id: 'w-12',
    title: 'Session Cuisine Plaisir : prépare un vrai plat ou un dessert maison',
    minutes: 30,
    vibe: 'fun',
    bonusText: 'Meilleur qu’une livraison, 3x moins cher.',
  },
  {
    id: 'w-13',
    title: 'Audit Cash Complet : compare 1 contrat fixe + mets 2 objets en ligne',
    minutes: 30,
    vibe: 'cash',
    bonusText: 'Potentiel 100 à 250 € sur l’année en une demi-heure.',
  },
  {
    id: 'w-14',
    title: 'Micro-aventure locale : explore une rue, un parc ou un café où tu n’es jamais allé',
    minutes: 30,
    vibe: 'culture',
    bonusText: 'Casse le pilotage automatique du quotidien.',
  },
  {
    id: 'w-15',
    title: 'Séance sport express (mobilité, gainage ou footing rythme libre)',
    minutes: 30,
    vibe: 'energie',
    bonusText: 'Double ton niveau d’énergie pour le reste de la journée.',
  },
]

export interface AchievementDef {
  id: string
  title: string
  description: string
  category: 'temps' | 'cash' | 'fun' | 'maitrise'
  rewardEcus: number
}

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  {
    id: 'first-focus',
    title: 'Premier Battement',
    description: 'Terminer ta première session Focus Forge.',
    category: 'temps',
    rewardEcus: 40,
  },
  {
    id: 'deep-craftsman',
    title: 'Horloger du Focus',
    description: 'Cumuler 120 minutes de Focus Forge.',
    category: 'temps',
    rewardEcus: 100,
  },
  {
    id: 'royal-slayer',
    title: 'Quête Royale Accomplie',
    description: 'Valider au moins 3 Quêtes Royales.',
    category: 'temps',
    rewardEcus: 90,
  },
  {
    id: 'first-flip',
    title: 'Première Pépite Encaissée',
    description: 'Clôturer un premier deal rentable dans l’Atelier Cash.',
    category: 'cash',
    rewardEcus: 60,
  },
  {
    id: 'cash-500',
    title: 'Alchimiste des Marges',
    description: 'Dépasser 300 € de bénéfice net cumulé sur tes deals.',
    category: 'cash',
    rewardEcus: 150,
  },
  {
    id: 'leak-hunter',
    title: 'Colmateur de Fuites',
    description: 'Couper au moins 2 abonnements ou fuites récurrentes.',
    category: 'cash',
    rewardEcus: 80,
  },
  {
    id: 'impulse-master',
    title: 'Sang-Froid Stoïcien',
    description: 'Résister à des achats impulsifs pour 100 € ou plus.',
    category: 'cash',
    rewardEcus: 75,
  },
  {
    id: 'market-wolf',
    title: 'Loup du Marché Express',
    description: 'Réaliser +350 € de profit virtuel en 60s dans Marché Express.',
    category: 'fun',
    rewardEcus: 70,
  },
  {
    id: 'chrono-sniper',
    title: 'Métronome Humain',
    description: 'Obtenir une erreur inférieure à 120 ms sur Chrono-Précision.',
    category: 'fun',
    rewardEcus: 70,
  },
  {
    id: 'chime-virtuoso',
    title: 'Oreille d’Or',
    description: 'Atteindre la manche 6 au Carillon d’Or.',
    category: 'fun',
    rewardEcus: 70,
  },
  {
    id: 'guilt-free',
    title: 'Plaisir Mérité',
    description: 'Réclamer une récompense dans la Boutique avec tes Écus.',
    category: 'maitrise',
    rewardEcus: 50,
  },
  {
    id: 'evening-ritual',
    title: 'Gardien du Bilan',
    description: 'Compléter 3 bilans du soir pour suivre ton élan.',
    category: 'maitrise',
    rewardEcus: 80,
  },
]
