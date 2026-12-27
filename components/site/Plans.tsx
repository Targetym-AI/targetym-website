import Link from 'next/link';
import type { ReactNode } from 'react';
import { CheckIco } from '@/components/site/icons';
import { PLANS, montant } from '@/lib/site/plans';

function PlusIco() {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13" /></svg>;
}

/* Les quatre offres en escalier. Chaque marche repose sur les offres qu'elle contient :
   au pied des cartes, les strates « Tout … » s'alignent d'une colonne à l'autre.
   Même jeu que les cartes modules de l'accueil : blanches, elles s'allument en vert au
   survol, et le lien s'étire sur toute la carte. La flèche loge dans l'encoche.
   Le titre (`children`) occupe le vide au-dessus des premières marches. */
export default function Plans({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="stair">
        <div className="stair-head">{children}</div>
        {PLANS.map((plan, i) => (
          <article key={plan.id} className={`stair-step is-${plan.id}`} aria-labelledby={`plan-${plan.id}`} data-cut>
            <span className="stair-arrow" aria-hidden="true">↗</span>
            <h3 id={`plan-${plan.id}`}>{plan.name}</h3>
            <p className="stair-pitch">{plan.pitch}</p>
            <p className="stair-price"><b>{montant(plan.price)}</b> <span>{plan.unit}</span></p>
            <Link className="btn stair-cta" href={plan.cta.href} aria-describedby={`plan-${plan.id}`}>{plan.cta.label}</Link>
            <ul className="stair-adds" aria-label={i === 0 ? 'Modules compris' : 'Modules ajoutés'}>
              {plan.adds.map((module) => <li key={module}>{i === 0 ? <CheckIco /> : <PlusIco />}{module}</li>)}
            </ul>
            {i > 0 && (
              <ul className="stair-base" aria-label="Offres reprises">
                {PLANS.slice(0, i).reverse().map((below) => <li key={below.id}>Tout {below.name}</li>)}
              </ul>
            )}
          </article>
        ))}
      </div>
      <p className="stair-note">Prix hors taxes, par mois. L&apos;application mobile est comprise dans les quatre offres.</p>
    </>
  );
}
