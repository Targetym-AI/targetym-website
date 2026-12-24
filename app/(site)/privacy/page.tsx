import type { Metadata } from 'next';
import LegalPage from '@/components/site/legal/LegalPage';
import { publicPageMetadata } from '@/lib/seo';
import { attributionActive } from '@/lib/site/attribution';
import { configChatwoot } from '@/lib/site/assistant/chatwoot';

export const metadata: Metadata = publicPageMetadata({
  title: 'Politique de Confidentialité - Targetym AI | SIRH en Afrique',
  description:
    "Politique de confidentialité de Targetym AI, le SIRH augmenté par l'IA en Afrique (Sénégal, Côte d'Ivoire, Bénin, Cameroun, Mali). Protection de vos données conforme à la Loi n°2008-12.",
  keywords: [
    'SIRH en Afrique',
    'logiciel RH Afrique',
    'SIRH au Sénégal',
    "SIRH en Côte d'Ivoire",
    'SIRH au Bénin',
    'SIRH au Cameroun',
    'SIRH au Mali',
    'protection des données RH Afrique',
    'confidentialité SIRH',
    'Targetym AI',
  ],
  path: '/privacy',
});

const lastUpdated = 'Décembre 2026';

const toc = [
  { id: 'article-1', k: '1', label: 'Qui traite vos données ?' },
  { id: 'article-2', k: '2', label: 'Quelles données collectons-nous et pourquoi ?' },
  { id: 'article-3', k: '3', label: 'Bases légales des traitements' },
  { id: 'article-4', k: '4', label: 'Intelligence Artificielle et données personnelles' },
  { id: 'article-5', k: '5', label: 'Durée de conservation' },
  { id: 'article-6', k: '6', label: 'Qui accède à vos données ?' },
  { id: 'article-7', k: '7', label: 'Transferts de données hors du Sénégal' },
  { id: 'article-8', k: '8', label: 'Cookies et traceurs' },
  { id: 'article-9', k: '9', label: 'Vos droits sur vos données personnelles' },
  { id: 'article-10', k: '10', label: 'Comment protégeons-nous vos données ?' },
  { id: 'article-11', k: '11', label: 'Personnes mineures' },
  { id: 'article-12', k: '12', label: 'Liens vers des sites tiers' },
  { id: 'article-13', k: '13', label: 'Modifications de la Politique' },
  { id: 'article-14', k: '14', label: 'Nous contacter' },
];

/** Bulle de chat reliée à Chatwoot, comme dans app/(site)/layout.tsx. */
const chatEquipe = process.env.NEXT_PUBLIC_ASSISTANT_ACTIF === 'oui' && configChatwoot() !== null;

export default function PrivacyPage() {
  return (
    <LegalPage
      current="/privacy"
      eyebrow="Targetym AI · Le SIRH optimisé IA qui fait 50% du travail du DRH"
      title={<>Politique de Protection <span>de la Vie Privée</span></>}
      updated={lastUpdated}
      frame="Loi n°2008-12 du Sénégal"
      contact="privacy@targetym.ai"
      toc={toc}
    >
      <p className="legal-intro">
        La présente Politique a pour objet d&apos;informer toute personne visitant le site www.targetym.ai ou utilisant la plateforme Targetym AI des conditions dans lesquelles <strong>AGILTYM SARL</strong> collecte, traite, conserve et protège ses données à caractère personnel, conformément à la <strong>Loi n°&nbsp;2008-12 du 25 janvier 2008</strong> sur la Protection des données personnelles au Sénégal, sous le contrôle de la <strong>Commission de Protection des Données Personnelles (CDP)</strong>.
      </p>

      <h2 id="article-1"><small>Article 1</small>Qui traite vos données ?</h2>
      <p>
        Le responsable du traitement est :<br />
        <strong>AGILTYM SARL</strong> - RCCM Dakar n°&nbsp;SN.DKR.2025.B.42427<br />
        Immeuble Bidaness Building, Mermoz VDN, 1er étage, Dakar, Sénégal<br />
        Tél. : +221 76 523 57 94 - E-mail : <a href="mailto:support@agiltym.com">support@agiltym.com</a><br />
        DPO : <a href="mailto:privacy@targetym.ai">privacy@targetym.ai</a>
      </p>

      <h2 id="article-2"><small>Article 2</small>Quelles données collectons-nous et pourquoi ?</h2>
      <h3>2.1 Données collectées sur le site www.targetym.ai</h3>
      <p>Lors de votre navigation ou de votre inscription à un essai gratuit, nous collectons : nom, prénom, e-mail, téléphone, nom de l&apos;entreprise, secteur, taille de l&apos;organisation, messages envoyés via les formulaires de contact et données de navigation (adresse IP, navigateur, pages visitées).</p>
      {chatEquipe && (
        <p><strong>Chat du site.</strong> Vous posez votre question, puis vous indiquez votre nom, votre adresse e-mail et, si vous le souhaitez, votre téléphone. Un assistant virtuel vous répond d&apos;abord, puis un membre de l&apos;équipe Targetym peut reprendre la conversation. Vos messages et ces coordonnées sont transmis à notre prestataire d&apos;intelligence artificielle, Anthropic, pour produire les réponses de l&apos;assistant, et conservés dans Chatwoot, l&apos;outil avec lequel l&apos;équipe vous répond. Ils servent à traiter votre demande. L&apos;équipe peut aussi vous écrire par e-mail, par le service d&apos;envoi Resend : prise en charge de la demande, réponse arrivée après votre départ, récapitulatif. Ne communiquez pas d&apos;informations sensibles dans le chat.</p>
      )}

      <h3>2.2 Données traitées dans le cadre de la Plateforme SIRH (en qualité de Sous-traitant)</h3>
      <p>
        Dans le cadre de l&apos;utilisation de la Plateforme par les Clients (employeurs), Targetym AI traite les données RH de leurs Employés <strong>uniquement sur instruction du Client</strong>. Ces données comprennent : identité et coordonnées, poste et département, rémunération et historique salarial, évaluations de performance, congés et absences, données de formation, et tout élément nécessaire aux fonctionnalités souscrites.
      </p>
      <p>La collecte et le traitement de ces données sont effectués sous la responsabilité exclusive du Client, qui doit en informer ses Employés conformément à la Loi n°&nbsp;2008-12.</p>

      <h2 id="article-3"><small>Article 3</small>Bases légales des traitements</h2>
      <p>Targetym AI fonde ses traitements sur les bases suivantes :</p>
      <ul>
        <li><strong>Exécution du contrat</strong> : fourniture des services souscrits, gestion des abonnements</li>
        <li><strong>Consentement</strong> : cookies non essentiels, communications marketing (retrait possible à tout moment)</li>
        <li><strong>Intérêt légitime</strong> : amélioration du produit, sécurité, prévention des fraudes</li>
        <li><strong>Obligation légale</strong> : conservation des données fiscales et comptables</li>
      </ul>

      <h2 id="article-4"><small>Article 4</small>Intelligence Artificielle et données personnelles</h2>
      <p>Targetym AI intègre plus de <strong>30 agents d&apos;intelligence artificielle</strong> spécialisés. La Société s&apos;engage à respecter les principes suivants :</p>
      <ul>
        <li><strong>Finalité limitée</strong> : chaque Agent IA n&apos;accède qu&apos;aux données strictement nécessaires à sa mission</li>
        <li><strong>Transparence algorithmique</strong> : documentation explicative des critères de chaque Agent IA fournie sur demande</li>
        <li><strong>Supervision humaine obligatoire</strong> : aucune décision RH à impact significatif (licenciement, évaluation défavorable, promotion) ne résulte exclusivement d&apos;un Agent IA</li>
        <li><strong>Non-discrimination</strong> : les modèles IA sont régulièrement audités par des tiers indépendants pour détecter et corriger tout biais algorithmique</li>
        <li><strong>Droit à l&apos;explication</strong> : tout Employé concerné par une décision assistée par IA peut en demander l&apos;explication</li>
        <li><strong>Vos données ne servent pas à entraîner nos modèles</strong> : les données RH des Clients ne sont jamais utilisées pour entraîner des modèles IA tiers</li>
      </ul>
      <p>Conformément aux articles 26 à 38 de la Loi n°&nbsp;2008-12, les Agents IA produisent des recommandations et analyses - <strong>jamais des décisions définitives autonomes</strong>.</p>

      <h2 id="article-5"><small>Article 5</small>Durée de conservation</h2>
      <p>Targetym AI applique le principe de minimisation de la durée de conservation :</p>
      <ul>
        <li><strong>Données de compte actif</strong> : pendant toute la durée de la relation contractuelle</li>
        <li><strong>Données après résiliation</strong> : 30 jours pour export, puis suppression sécurisée</li>
        <li><strong>Journaux de connexion</strong> : 12 mois minimum</li>
        <li><strong>Données de facturation</strong> : durée légale applicable (droit OHADA)</li>
        <li><strong>Données de prospection</strong> : 3 ans après le dernier contact</li>
      </ul>
      <p>À l&apos;expiration de ces délais, les données sont supprimées de façon sécurisée et irréversible ou anonymisées à des fins statistiques agrégées.</p>

      <h2 id="article-6"><small>Article 6</small>Qui accède à vos données ?</h2>
      <h3>6.1 Au sein d&apos;AGILTYM SARL</h3>
      <p>L&apos;accès est strictement limité aux collaborateurs ayant besoin d&apos;y accéder dans l&apos;exercice de leurs fonctions, soumis à des obligations de confidentialité contractuelles. Chaque accès est journalisé.</p>

      <h3>6.2 Sous-traitants techniques</h3>
      <p>Des prestataires techniques (hébergement, sécurité, messagerie) peuvent avoir accès aux données. Ils sont contractuellement tenus de respecter des obligations de confidentialité équivalentes et <strong>ne peuvent utiliser vos données pour leurs propres finalités</strong>. La liste des sous-traitants principaux est disponible sur demande à <a href="mailto:Compliance@agiltym.com">Compliance@agiltym.com</a>. Tout changement de sous-traitant est notifié au Client avec un préavis de 14 jours.</p>

      <h3>6.3 Ce que nous ne faisons jamais</h3>
      <ul>
        <li>Nous ne vendons jamais vos données à des tiers</li>
        <li>Nous ne partageons jamais vos données avec des annonceurs publicitaires</li>
        <li>Nous n&apos;utilisons jamais vos données pour entraîner des modèles d&apos;IA externes</li>
        <li>Nous ne transférons jamais vos données sans cadre juridique approprié</li>
      </ul>

      <h2 id="article-7"><small>Article 7</small>Transferts de données hors du Sénégal</h2>
      <p>
        Targetym AI privilégie un hébergement en Afrique de l&apos;Ouest ou dans des zones offrant un niveau de protection équivalent aux exigences de la Loi n°&nbsp;2008-12. Lorsque des transferts vers des pays tiers sont nécessaires, la Société s&apos;assure que ces transferts sont encadrés par des garanties contractuelles appropriées et autorisés par la CDP conformément aux articles 49 à 51 de la Loi n°&nbsp;2008-12.
      </p>
      <p>En cas de modification des destinations d&apos;hébergement, les Clients sont notifiés avec un préavis de 30 jours.</p>

      <h2 id="article-8"><small>Article 8</small>Cookies et traceurs</h2>
      <p>Targetym AI utilise les catégories de cookies suivantes :</p>
      <ul>
        <li><strong>Cookies strictement nécessaires</strong> : fonctionnement du site, authentification, mémorisation de votre choix de cookies pendant six mois - ne peuvent être refusés</li>
        <li><strong>Cookies fonctionnels</strong> : mémorisation de vos préférences de navigation</li>
        <li><strong>Cookies de mesure d&apos;audience et de l&apos;efficacité de nos publicités</strong> : Google Analytics (cookies <code>_ga</code>, <code>_ga_V7K9V9VJ9V</code> et <code>_gcl_au</code>, conservés six mois au plus après votre dernière visite) et, si vous arrivez par l&apos;une de nos annonces Google, l&apos;identifiant de votre clic (<code>_gcl_aw</code>, <code>_gcl_gb</code> ou <code>_gcl_ag</code>, conservé 90 jours) - déposés uniquement si vous cliquez sur &laquo;&nbsp;Accepter&nbsp;&raquo; ou activez la mesure dans &laquo;&nbsp;Gérer mes cookies&nbsp;&raquo;</li>
        {attributionActive() && <li><strong>Mesure des campagnes Targetym</strong> : sans cookie, avec le même accord ; votre visite et le lien qui vous a amené ici (LinkedIn, brochure, e-mail), gardés dans votre navigateur le temps de la session</li>}
        {chatEquipe && <li><strong>Chat du site</strong> : sans cookie ; la conversation en cours est gardée sept jours dans le stockage de votre navigateur, pour pouvoir la reprendre</li>}
      </ul>
      <p><strong>Ce que mesure Google Analytics.</strong> Les visites, les pages vues, les interactions avec le site, le type d&apos;appareil, la zone géographique approximative et l&apos;envoi d&apos;une demande d&apos;essai ou de contact. Pour une demande, seul son type (&laquo;&nbsp;essai&nbsp;&raquo; ou &laquo;&nbsp;contact&nbsp;&raquo;) est transmis&nbsp;: jamais votre nom, votre e-mail, votre téléphone ni votre poste. Google peut traiter ces données hors du Sénégal. Les pages de connexion et de mot de passe ne sont pas mesurées.</p>
      <p><strong>Efficacité de nos publicités.</strong> Avec le même accord, Google peut relier votre visite ou votre demande à l&apos;annonce Google sur laquelle vous avez cliqué, à partir des identifiants contenus dans ces cookies. Nous savons ainsi quelles annonces amènent des demandes. Ces données ne servent pas à vous cibler avec de la publicité&nbsp;: la personnalisation des annonces et les signaux Google sont désactivés.</p>
      <p><strong>Votre choix.</strong> Tant que vous n&apos;avez pas accepté, Google Analytics n&apos;est pas chargé et ne reçoit rien. Refuser ne change rien à votre utilisation du site. Votre choix vaut six mois, puis nous vous le redemandons. Vous pouvez retirer votre consentement à tout moment via le lien &laquo;&nbsp;Gérer mes cookies&nbsp;&raquo; en bas du site&nbsp;: la mesure s&apos;arrête aussitôt et les cookies de Google Analytics sont effacés.</p>

      <h2 id="article-9"><small>Article 9</small>Vos droits sur vos données personnelles</h2>
      <p>Conformément aux articles 26 à 38 de la Loi n°&nbsp;2008-12, vous disposez des droits suivants :</p>
      <ul>
        <li><strong>Droit d&apos;accès</strong> : obtenir une copie de vos données personnelles traitées</li>
        <li><strong>Droit de rectification</strong> : corriger des données inexactes ou incomplètes</li>
        <li><strong>Droit d&apos;opposition</strong> : vous opposer à certains traitements</li>
        <li><strong>Droit d&apos;effacement</strong> : demander la suppression de vos données</li>
        <li><strong>Droit à la portabilité</strong> : recevoir vos données dans un format structuré</li>
        <li><strong>Droit de ne pas faire l&apos;objet d&apos;une décision entièrement automatisée</strong> : particulièrement pertinent dans le contexte des Agents IA</li>
      </ul>
      <h3>9.1 Comment exercer vos droits ?</h3>
      <p>
        Par e-mail : <a href="mailto:privacy@targetym.ai">privacy@targetym.ai</a> (réponse garantie sous 30 jours)<br />
        Par courrier : AGILTYM SARL - À l&apos;attention du DPO - Bidaness Building, Mermoz VDN, 1er étage, Dakar, Sénégal
      </p>
      <p>Nous pourrons vous demander de justifier de votre identité. En cas de demande complexe, le délai de réponse peut être prolongé de 30 jours supplémentaires avec information motivée.</p>
      <h3>9.2 Droit de saisir la CDP</h3>
      <p>Si vous estimez que vos droits ne sont pas respectés après avoir contacté la Société, vous avez le droit de déposer une réclamation auprès de la <strong>Commission de Protection des Données Personnelles (CDP)</strong> du Sénégal - site : <a href="https://www.cdp.sn" target="_blank" rel="noopener noreferrer">www.cdp.sn</a>.</p>

      <h2 id="article-10"><small>Article 10</small>Comment protégeons-nous vos données ?</h2>
      <h3>10.1 Mesures techniques</h3>
      <ul>
        <li>Chiffrement de bout en bout : TLS 1.3+ en transit, AES-256 au repos</li>
        <li>Authentification multi-facteurs (MFA) obligatoire pour les accès administrateurs</li>
        <li>Contrôle d&apos;accès granulaire par rôle (RBAC) configurable par le Client</li>
        <li>Journaux d&apos;audit complets conservés 12 mois minimum</li>
        <li>Tests d&apos;intrusion annuels par prestataire indépendant certifié</li>
        <li>Architecture cloisonnée : environnements production / test / développement strictement séparés</li>
      </ul>
      <h3>10.2 Mesures organisationnelles</h3>
      <ul>
        <li>Formation obligatoire à la sécurité des données pour l&apos;ensemble du personnel</li>
        <li>Politique de &laquo;&nbsp;besoin d&apos;en connaître&nbsp;&raquo; : accès limité aux personnes qui en ont besoin</li>
        <li>Plan de reprise d&apos;activité (PRA) et plan de continuité (PCA) testés semestriellement</li>
        <li>Conformité SOC 2 Type II certifiée par audit tiers indépendant</li>
        <li>Disponibilité garantie à 99,5% mensuel</li>
      </ul>
      <h3>10.3 En cas de violation de données</h3>
      <p>En cas de violation susceptible d&apos;engendrer un risque, la Société s&apos;engage à notifier le Client sous 48 heures et la CDP selon les délais imposés par la Loi n°&nbsp;2008-12, en précisant la nature de la violation, les données concernées et les mesures prises.</p>

      <h2 id="article-11"><small>Article 11</small>Personnes mineures</h2>
      <p>
        Le site et la Plateforme sont exclusivement destinés à des professionnels et entreprises. La Société ne collecte pas sciemment de données concernant des mineurs de moins de 18 ans. Si vous en avez connaissance, contactez-nous à <a href="mailto:privacy@targetym.ai">privacy@targetym.ai</a>.
      </p>

      <h2 id="article-12"><small>Article 12</small>Liens vers des sites tiers</h2>
      <p>Le site www.targetym.ai peut contenir des liens vers des sites tiers. La présente Politique ne s&apos;applique pas à ces sites. La Société n&apos;est pas responsable de leurs pratiques de confidentialité.</p>

      <h2 id="article-13"><small>Article 13</small>Modifications de la Politique</h2>
      <p>
        La Société se réserve le droit de modifier la présente Politique. En cas de modification substantielle, les Clients sont notifiés par e-mail au moins <strong>30 jours</strong> avant l&apos;entrée en vigueur. La version en vigueur est toujours accessible sur <a href="https://targetym.ai/privacy">targetym.ai/privacy</a>.
      </p>

      <h2 id="article-14"><small>Article 14</small>Nous contacter</h2>
      <p>
        <strong>AGILTYM SARL - Targetym AI</strong><br />
        DPO : <a href="mailto:privacy@targetym.ai">privacy@targetym.ai</a><br />
        Immeuble Bidaness Building, Mermoz VDN, 1er étage, Dakar, Sénégal<br />
        Tél. : +221 76 523 57 94
      </p>
    </LegalPage>
  );
}
