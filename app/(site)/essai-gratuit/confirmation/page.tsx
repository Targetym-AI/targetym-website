import type { Metadata } from 'next';
import { LineIco, type LineIcoName } from '@/components/site/icons';
import DoneHead from '@/components/site/trial/DoneHead';

export const metadata: Metadata = {
  title: 'Compte créé — Targetym AI',
  description: 'Votre compte d\'essai gratuit est créé. Confirmez votre adresse e-mail pour y accéder.',
  robots: {
    index: false,
    follow: false,
  },
};

const steps: { icon: LineIcoName; title: string; detail: string }[] = [
  { icon: 'mail', title: 'Confirmation de votre adresse', detail: 'Lien valable 24 h' },
  { icon: 'gift', title: 'Essai gratuit 15 jours', detail: 'Sans carte bancaire' },
  { icon: 'rocket', title: 'Démarrage & intégration', detail: 'Accompagné pas à pas' },
];

export default function ConfirmationPage() {
  return (
    <>
      <DoneHead
        eyebrow="Essai gratuit"
        title={<>Compte créé&nbsp;! <span>confirmez votre adresse e-mail</span></>}
        lead={<>Cliquez sur le lien de l&apos;e-mail que nous venons de vous envoyer, dans les <strong>24 heures</strong>. La page qui s&apos;ouvre vous indique la suite.</>}
      />

      <section className="section sec-anim" aria-labelledby="next-title">
        <h2 className="head-duo left" id="next-title">La suite en 3 étapes <span>on vous accompagne à chacune</span></h2>
        <ol className="uc-steps trial-steps done-steps">
          {steps.map((s, i) => (
            <li key={s.title} className={i === 0 ? 'uc-step is-module' : 'uc-step'}>
              <p className="uc-step-k"><LineIco name={s.icon} />{s.detail}<b>0{i + 1}</b></p>
              <h3>{s.title}</h3>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
