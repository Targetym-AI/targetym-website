/**
 * Assistant de chat du site : tour de conversation (faux modèle), lecture du fil, coordonnées recueillies
 * dans la conversation (jamais inventées) et transmises aussitôt, carte « Être recontacté » (validation, accord, champ piège) et
 * e-mail produit. Faux envoi et faux modèle :
 * aucun e-mail n'est envoyé, ni Resend ni l'API Anthropic ne sont appelés.
 */
import assert from 'node:assert/strict';
import { MESSAGE_INDISPONIBLE, PlafondAtteint, creerFactice, lireFil, repondre, verifierDemande, type Creer, type Formulaire, type Message, type Transmettre } from '../lib/site/assistant/agent';
import { CONSIGNES, contexteOperateur } from '../lib/site/assistant/consignes';
import { buildChat, lireConversation, processChat } from '../lib/site/chatDemande';
import { handleFormRequest, type LeadMail, type SendLead } from '../lib/site/leadForms';

let total = 0;
let echecs = 0;
async function verifier(libelle: string, fn: () => Promise<void> | void): Promise<void> {
  total += 1;
  try {
    await fn();
    console.log(`✓ ${libelle}`);
  } catch (e) {
    echecs += 1;
    console.error(`✗ ${libelle}\n    ${(e as Error).message.split('\n')[0]}`);
  }
}

function fauxEnvoi(): { send: SendLead; envoyes: LeadMail[] } {
  const envoyes: LeadMail[] = [];
  return { envoyes, send: async (mail) => { envoyes.push(mail); return {}; } };
}

/** Envoi direct enregistré au lieu de partir. */
function fausseTransmission(): { transmettre: Transmettre; envois: { demande: Formulaire; correction: boolean }[] } {
  const envois: { demande: Formulaire; correction: boolean }[] = [];
  return { envois, transmettre: async (demande, _fil, correction) => { envois.push({ demande, correction }); } };
}

/** Faux modèle qui appelle l'outil avec `entree` au premier tour, puis répond « ok ». */
const appelOutil = (entree: Record<string, unknown>, nombre = 1): Creer => async ({ messages }) => Array.isArray(messages[messages.length - 1].content)
  ? { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] }
  : { stop_reason: 'tool_use', content: Array.from({ length: nombre }, (_, i) => ({ type: 'tool_use', id: `t${i}`, name: 'transmettre_demande', input: entree })) };

const CHAMPS = { prenom: 'Awa', nom: 'Diop', entreprise: 'Sahel Mines', email: 'awa@exemple.sn', telephone: '', type_demande: 'demo', besoin: 'Je souhaite une démo.', consentement: true, info_supp: '' };
const FIL = [{ role: 'user', content: 'Je voudrais une démo' }, { role: 'assistant', content: 'Remplissez le formulaire ci-dessous.' }];

function requete(corps: unknown, origine = 'https://www.targetym.ai'): Request {
  return new Request('https://www.targetym.ai/api/chat-demande', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: origine, host: 'www.targetym.ai' }, body: JSON.stringify(corps),
  });
}

async function main() {
  await verifier('consignes : fiche incluse, coordonnées recopiées sans rien inventer', () => {
    assert.ok(CONSIGNES.includes('# Fiche du produit Targetym') && CONSIGNES.includes('transmettre_demande'));
    assert.match(CONSIGNES, /n'invente, ne complète et ne corrige aucune coordonnée/i);
    assert.ok(!CONSIGNES.includes('reprend la conversation'));
    assert.ok(!CONSIGNES.includes('relue par'), "la fiche n'a pas été relue par l'équipe : ne pas l'affirmer au modèle");
  });

  await verifier('tour : une question simple donne une réponse, sans formulaire', async () => {
    const r = await repondre([{ role: 'user', content: 'Que fait Targetym ?' }], creerFactice);
    assert.ok(r.reponse.length > 0 && r.formulaire === null);
  });

  await verifier('tour : une demande de démo fait demander les coordonnées, sans carte', async () => {
    const r = await repondre([{ role: 'user', content: 'Je voudrais une démo' }], creerFactice);
    assert.equal(r.formulaire, null);
    assert.match(r.reponse, /prénom/);
  });

  await verifier('tour : coordonnées données -> demande transmise aussitôt, sans carte', async () => {
    const fil: Message[] = [
      { role: 'user', content: 'Je voudrais une démo' },
      { role: 'assistant', content: 'Quel est votre prénom, et votre email ?' },
      { role: 'user', content: "Je suis Awa, awa@sahel-mines.sn" },
    ];
    const { transmettre, envois } = fausseTransmission();
    const r = await repondre(fil, creerFactice, new Date(), { transmettre });
    assert.equal(r.demandeTransmise, true);
    assert.equal(r.formulaire, null);
    assert.equal(envois.length, 1);
    assert.equal(envois[0].demande.prenom, 'Awa');
    assert.equal(envois[0].demande.email, 'awa@sahel-mines.sn');
    assert.equal(envois[0].correction, false);
  });

  await verifier('tour : sans envoi possible, outil non proposé au modèle', async () => {
    let outils = -1;
    const espion: Creer = async ({ tools }) => { outils = tools.length; return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] }; };
    await repondre([{ role: 'user', content: 'x' }], espion);
    assert.equal(outils, 0);
  });

  await verifier('tour : demande déjà transmise -> contexte du service, renvoi marqué « correction »', async () => {
    assert.match(contexteOperateur(new Date(), { demandeTransmise: true }), /déjà été transmise/);
    assert.doesNotMatch(contexteOperateur(new Date()), /transmise/);
    const { transmettre, envois } = fausseTransmission();
    await repondre([{ role: 'user', content: 'Pardon : awa.diop@exemple.sn' }], appelOutil({ type_demande: 'demo', besoin: 'x', email: 'awa.diop@exemple.sn' }), new Date(), { transmettre, demandeTransmise: true });
    assert.equal(envois[0]?.correction, true);
  });

  await verifier('tour : un seul envoi par tour, même si le modèle appelle deux fois', async () => {
    const { transmettre, envois } = fausseTransmission();
    const r = await repondre([{ role: 'user', content: 'awa@exemple.sn' }], appelOutil({ type_demande: 'demo', besoin: 'x', email: 'awa@exemple.sn' }, 2), new Date(), { transmettre });
    assert.equal(envois.length, 1);
    assert.equal(r.demandeTransmise, true);
  });

  await verifier("tour : envoi en échec -> carte pré-remplie en secours ; plafond -> rien d'envoyé, pas de carte", async () => {
    const panne: Transmettre = async () => { throw new Error('Resend 500'); };
    const erreur = console.error;
    console.error = () => {};
    const r = await repondre([{ role: 'user', content: 'Awa, awa@exemple.sn' }], appelOutil({ type_demande: 'demo', besoin: 'x', prenom: 'Awa', email: 'awa@exemple.sn' }), new Date(), { transmettre: panne });
    console.error = erreur;
    assert.equal(r.demandeTransmise, false);
    assert.equal(r.formulaire?.email, 'awa@exemple.sn');
    const plafond: Transmettre = async () => { throw new PlafondAtteint(); };
    const p = await repondre([{ role: 'user', content: 'awa@exemple.sn' }], appelOutil({ type_demande: 'demo', besoin: 'x', email: 'awa@exemple.sn' }), new Date(), { transmettre: plafond });
    assert.equal(p.demandeTransmise, false);
    assert.equal(p.formulaire, null);
  });

  await verifier('coordonnées : inventées ou invalides -> erreur rendue au modèle ; prénom, nom, entreprise inventés retirés', () => {
    const fil: Message[] = [{ role: 'user', content: 'Je suis Awa Diop, de Sahel Mines : awa@sahel-mines.sn ou 77 123 45 67' }];
    const base = { type_demande: 'demo', besoin: 'Démo', prenom: 'Awa', email: 'awa@sahel-mines.sn' };
    assert.ok(verifierDemande(base, fil).ok);
    const prenomInvente = verifierDemande({ ...base, prenom: 'Fatou' }, fil);
    assert.ok(prenomInvente.ok && prenomInvente.demande.prenom === '');
    assert.ok(verifierDemande({ ...base, prenom: '' }, fil).ok, 'un email suffit, sans prénom');
    assert.equal(verifierDemande({ ...base, email: 'awa.diop@sahel-mines.sn' }, fil).ok, false);
    assert.equal(verifierDemande({ ...base, email: '', telephone: '+221 77 999 99 99' }, fil).ok, false);
    assert.ok(verifierDemande({ ...base, email: '', telephone: '771234567' }, fil).ok);
    assert.equal(verifierDemande({ ...base, email: '' }, fil).ok, false);
    const incomplet: Message[] = [{ role: 'user', content: 'Awa, awa@sahel' }];
    assert.equal(verifierDemande({ ...base, email: 'awa@sahel' }, incomplet).ok, false);
    const r = verifierDemande({ ...base, nom: 'Ndiaye', entreprise: 'Sahel Mines' }, fil);
    assert.ok(r.ok && r.demande.nom === '' && r.demande.entreprise === 'Sahel Mines');
  });

  await verifier('tour : refus du modèle ou panne -> message de repli, jamais de silence', async () => {
    const refus: Creer = async () => ({ stop_reason: 'refusal', content: [] });
    assert.equal((await repondre([{ role: 'user', content: 'x' }], refus)).reponse, MESSAGE_INDISPONIBLE);
    const vide: Creer = async () => ({ stop_reason: 'end_turn', content: [] });
    assert.equal((await repondre([{ role: 'user', content: 'x' }], vide)).reponse, MESSAGE_INDISPONIBLE);
  });

  await verifier('tour : type de demande inconnu ramené à « autre »', async () => {
    const { transmettre, envois } = fausseTransmission();
    await repondre([{ role: 'user', content: 'Awa, awa@exemple.sn' }], appelOutil({ type_demande: 'piratage', besoin: 'x', prenom: 'Awa', email: 'awa@exemple.sn' }), new Date(), { transmettre });
    assert.equal(envois[0]?.demande.type_demande, 'autre');
  });

  await verifier("e-mail : demande venue de la conversation, correction signalée dans l'objet", () => {
    const d = { prenom: 'Awa', nom: '', entreprise: '', email: 'awa@exemple.sn', telephone: '', type_demande: 'demo', besoin: 'x' };
    const mail = buildChat(d, [], { origine: 'conversation', correction: true });
    assert.match(mail.subject, /^\[Chat Targetym\] Correction, Démo : Awa/);
    assert.match(mail.html, /données par le visiteur dans la conversation/);
    assert.match(buildChat(d, []).html, /avec son accord/);
  });

  await verifier('fil : alterné, finit par le visiteur, borné', () => {
    assert.ok(lireFil([{ role: 'user', content: 'a' }]));
    assert.equal(lireFil([{ role: 'assistant', content: 'a' }]), null);
    assert.equal(lireFil([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]), null);
    assert.equal(lireFil([{ role: 'user', content: 'x'.repeat(2001) }]), null);
    assert.equal(lireFil([{ role: 'system', content: 'a' }]), null);
    assert.equal(lireFil('x'), null);
  });

  await verifier('formulaire : demande complète -> un e-mail, objet et réponse vers le visiteur', async () => {
    const { send, envoyes } = fauxEnvoi();
    const r = await processChat({ champs: CHAMPS, conversation: FIL }, send);
    assert.equal(r.status, 200);
    assert.equal(envoyes[0].subject, '[Chat Targetym] Démo : Awa Diop (Sahel Mines)');
    assert.equal(envoyes[0].replyTo, 'awa@exemple.sn');
    assert.ok(envoyes[0].html.includes('Je voudrais une démo'));
  });

  await verifier('formulaire : téléphone seul accepté, sans adresse de réponse', async () => {
    const { send, envoyes } = fauxEnvoi();
    assert.equal((await processChat({ champs: { ...CHAMPS, email: '', telephone: '+225 07 00 00 00 01' } }, send)).status, 200);
    assert.equal(envoyes[0].replyTo, undefined);
  });

  await verifier('formulaire : refus sans accord, sans prénom, sans contact, e-mail invalide', async () => {
    const { send, envoyes } = fauxEnvoi();
    for (const champs of [
      { ...CHAMPS, consentement: false },
      { ...CHAMPS, consentement: 'true' },
      { ...CHAMPS, prenom: '' },
      { ...CHAMPS, email: '', telephone: '' },
      { ...CHAMPS, email: 'pas-une-adresse' },
    ]) {
      assert.equal((await processChat({ champs }, send)).status, 400);
    }
    assert.equal(envoyes.length, 0);
  });

  await verifier('formulaire : champ piège rempli -> succès apparent, aucun envoi', async () => {
    const { send, envoyes } = fauxEnvoi();
    assert.equal((await processChat({ champs: { ...CHAMPS, info_supp: 'robot' } }, send)).status, 200);
    assert.equal(envoyes.length, 0);
  });

  await verifier('route : origine étrangère refusée, origine du site acceptée', async () => {
    const { send, envoyes } = fauxEnvoi();
    assert.equal((await handleFormRequest(requete({ champs: CHAMPS }, 'https://pirate.example'), processChat, send, 'x')).status, 403);
    assert.equal((await handleFormRequest(requete({ champs: CHAMPS, conversation: FIL }), processChat, send, 'x')).status, 200);
    assert.equal(envoyes.length, 1);
  });

  await verifier("e-mail : HTML neutralisé, pas de retour à la ligne dans l'objet, fil mal formé écarté", () => {
    const mail = buildChat({ ...CHAMPS, prenom: 'Awa\r\nBcc: x@y.z', besoin: '<script>alert(1)</script>' } as unknown as Record<string, string>, [{ role: 'user', content: '<img src=x onerror=1>' }]);
    assert.ok(!/[\r\n]/.test(mail.subject));
    assert.ok(!mail.html.includes('<script>') && !mail.html.includes('<img'));
    assert.deepEqual(lireConversation([{ role: 'hacker' }]), []);
  });

  console.log(`\n${total - echecs}/${total} vérifications réussies`);
  if (echecs) process.exit(1);
}

main();
