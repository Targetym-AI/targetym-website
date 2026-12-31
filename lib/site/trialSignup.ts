/* Création du compte d'essai par l'API (TAR-514) depuis la page Essai gratuit. */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.targetym.ai';

export type TrialAccount = {
  company: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  jobTitle: string;
  /** Code ISO du pays choisi, absent pour « Autre » ou sans réponse. */
  countryCode: string | null;
  password: string;
  /** Champ piège du formulaire, transmis tel quel : l'API ignore la demande s'il est rempli. */
  honeypot: string;
  turnstileToken: string;
};

/** Numéro écrit avec l'indicatif du pays (+221 77…) : l'API refuse les autres. */
export function hasCountryCode(phone: string): boolean {
  return /^\+\s*[1-9]/.test(phone.trim());
}

/* L'API renvoie un texte (400), une liste d'erreurs de champ (422) ou un objet { message }. */
function apiMessage(detail: unknown): string | null {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: unknown };
    if (typeof first?.msg === 'string') return first.msg.replace(/^Value error, /, '');
  }
  if (detail && typeof detail === 'object' && typeof (detail as { message?: unknown }).message === 'string') {
    return (detail as { message: string }).message;
  }
  return null;
}

/** Crée l'entreprise et son administrateur. Lève une erreur au message lisible si l'API refuse. */
export async function createTrialAccount(account: TrialAccount): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/auth/register-tenant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company_name: account.company.trim(),
        first_name: account.firstName.trim(),
        last_name: account.lastName.trim(),
        email: account.email.trim(),
        phone: account.phone.trim(),
        job_title: account.jobTitle.trim() || null,
        country_code: account.countryCode,
        password: account.password,
        website: account.honeypot || null,
        turnstile_token: account.turnstileToken || null,
      }),
    });
  } catch {
    throw new Error('Impossible de joindre Targetym. Vérifiez votre connexion puis réessayez.');
  }
  if (res.ok) return;
  if (res.status === 429) throw new Error('Trop de tentatives. Patientez quelques minutes avant de réessayer.');
  const data = await res.json().catch(() => ({}));
  throw new Error(apiMessage((data as { detail?: unknown }).detail) ?? 'La création du compte a échoué. Veuillez réessayer.');
}
