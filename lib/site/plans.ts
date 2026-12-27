/* Grille tarifaire (« Modules par offre », grille 2027). Source unique des prix affichés
   sur le site : la section Tarifs de l'accueil, la page /pricing et la FAQ de l'accueil.
   Chaque offre reprend la précédente ; `adds` ne liste que ce qu'elle apporte en plus. */

export type PlanId = 'gratuit' | 'essentiel' | 'pro' | 'entreprise';

export type Plan = {
  id: PlanId;
  name: string;
  /** FCFA par mois */
  price: number;
  /** Ligne sous le prix */
  unit: string;
  pitch: string;
  adds: string[];
  cta: { label: string; href: string };
};

export const PLANS: Plan[] = [
  {
    id: 'gratuit',
    name: 'Gratuit',
    price: 0,
    unit: "FCFA, jusqu'à 10 employés",
    pitch: 'Vos dossiers RH au même endroit.',
    adds: ['Administration RH', 'Services', 'Tableau de bord', 'Application mobile'],
    cta: { label: "Demander l'accès", href: '/contact' },
  },
  {
    id: 'essentiel',
    name: 'Essentiel',
    price: 29000,
    unit: 'FCFA par mois',
    pitch: 'Le quotidien RH, paie comprise.',
    adds: ['Présence', 'Recrutement', 'Paie opérationnelle', 'Portail ATS, version limitée'],
    cta: { label: 'Essayer 15 jours', href: '/essai-gratuit' },
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 79000,
    unit: 'FCFA par mois',
    pitch: 'La performance et les rémunérations.',
    adds: ['Rémunération', 'Performance & OKR', 'Copilote IA, version découverte'],
    cta: { label: 'Essayer 15 jours', href: '/essai-gratuit' },
  },
  {
    id: 'entreprise',
    name: 'Entreprise',
    price: 299000,
    unit: 'FCFA par mois',
    pitch: 'Toute la RH, pour plusieurs entités.',
    adds: [
      'Onboarding',
      'Vivier de CV',
      'Talents & Carrière',
      'Pilotage',
      'Copilote IA complet',
      'Portail ATS complet',
      'Multi-entités',
      'Engagement de service (SLA)',
    ],
    cta: { label: "Parler à l'équipe", href: '/contact' },
  },
];

/** 29000 → « 29 000 », avec des espaces insécables */
export const montant = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/** Prix d'une offre pour un texte courant : « 29 000 FCFA » */
export function planPrice(id: PlanId) {
  const plan = PLANS.find((p) => p.id === id);
  if (!plan) throw new Error(`Offre inconnue : ${id}`);
  return `${montant(plan.price)}\u00a0FCFA`;
}
