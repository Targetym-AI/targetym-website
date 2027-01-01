import type { LineIcoName } from '@/components/site/icons';

/* Données du parcours d'essai gratuit : la personne crée son compte elle-même (TAR-514). */
export const steps: { number: string; icon: LineIcoName; title: string; duration: string; description: string }[] = [
  {
    number: '01',
    icon: 'mail',
    title: 'Créez votre compte',
    duration: 'Cinq étapes courtes',
    description:
      'Remplissez le formulaire, puis confirmez votre adresse avec le lien reçu par e-mail : votre espace s\'ouvre aussitôt.',
  },
  {
    number: '02',
    icon: 'gift',
    title: "Profitez de 15 jours d'essai",
    duration: '15 jours gratuits',
    description:
      "Toutes les fonctionnalités de la plateforme pendant 15 jours, jusqu'à 5 utilisateurs, sans carte bancaire et sans engagement.",
  },
  {
    number: '03',
    icon: 'rocket',
    title: 'Mettez en place votre espace',
    duration: "Et c'est parti !",
    description:
      'À la première connexion, un guide vous aide à régler votre entreprise, ajouter vos employés et inviter votre équipe.',
  },
];

/* Ce qui suit l'envoi du formulaire, comme sur la page de confirmation */
export const nextSteps: { icon: LineIcoName; title: string; detail: string }[] = [
  { icon: 'mail', title: 'Confirmez votre adresse', detail: 'Lien valable 24 h' },
  { icon: 'gift', title: 'Essai gratuit 15 jours', detail: 'Sans carte bancaire' },
  { icon: 'rocket', title: 'Mise en place guidée', detail: 'À la première connexion' },
];

export const sectors = [
  'Finance & Assurance', 'Banque', 'Commerce & Distribution', 'Industrie & Manufacturing',
  'Santé & Pharmaceutique', 'Télécommunications', 'Mines & Énergie', 'BTP & Immobilier',
  'Agroalimentaire', 'Transport & Logistique', 'Services & Consulting', 'ONG & Secteur public',
  'Enseignement & Formation', 'Technologie & Startups', 'Autre',
];

export const companySizes = [
  '1 – 10 employés', '11 – 50 employés', '51 – 100 employés',
  '101 – 250 employés', '251 – 500 employés', '501 – 1 000 employés', 'Plus de 1 000 employés',
];

export const countries = [
  'Sénégal', "Côte d'Ivoire", 'Cameroun', 'Mali', 'Burkina Faso', 'Guinée', 'Guinée-Bissau',
  'Togo', 'Bénin', 'Niger', 'Gabon', 'Congo-Brazzaville', 'RDC', 'Madagascar',
  'Maroc', 'Tunisie', 'Algérie', 'France', 'Autre',
];

/* Code ISO envoyé à l'API : elle ne garde que les pays qu'elle couvre. */
export const countryCodes: Record<string, string> = {
  'Sénégal': 'SN', "Côte d'Ivoire": 'CI', 'Cameroun': 'CM', 'Mali': 'ML', 'Burkina Faso': 'BF',
  'Guinée': 'GN', 'Guinée-Bissau': 'GW', 'Togo': 'TG', 'Bénin': 'BJ', 'Niger': 'NE', 'Gabon': 'GA',
  'Congo-Brazzaville': 'CG', 'RDC': 'CD', 'Madagascar': 'MG', 'Maroc': 'MA', 'Tunisie': 'TN',
  'Algérie': 'DZ', 'France': 'FR',
};

export const challenges = [
  'Gestion administrative chronophage',
  'Suivi des congés et absences',
  'Recrutement difficile',
  'Évaluations de performance',
  'Gestion de la paie',
  'Formation et montée en compétences',
  'Conformité légale',
  'Reporting RH & tableau de bord',
];

export const objectives = [
  'Automatiser les tâches répétitives',
  "Améliorer l'expérience employé",
  'Réduire les coûts RH',
  'Centraliser les données RH',
  'Mieux piloter la performance',
  'Digitaliser les processus RH',
  'Gagner du temps sur les recrutements',
  'Améliorer la conformité légale',
];

export const sources = [
  'Réseaux sociaux (LinkedIn, Facebook…)',
  "Recommandation d'un collègue / partenaire",
  'Google / moteur de recherche',
  'Événement ou conférence',
  'Publicité en ligne',
  'Article de blog ou presse',
  'Autre',
];
