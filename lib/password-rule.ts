// Même règle que `valider_mot_de_passe` côté API. La liste des mots de passe courants
// reste côté serveur : l'écran affiche le message renvoyé par l'API.
export const PASSWORD_MIN_LENGTH = 12;

export const PASSWORD_RULE_FR =
  'Le mot de passe doit faire au moins 12 caractères et contenir au moins 3 des 4 types suivants : minuscule, majuscule, chiffre, caractère spécial.';

export function passwordMeetsRule(password: string): boolean {
  if (password.length < PASSWORD_MIN_LENGTH) return false;
  return [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length >= 3;
}
