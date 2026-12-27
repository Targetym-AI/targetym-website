/* Texte sans HTML : seules les adresses http(s) deviennent des liens. Les restes de Markdown éventuels
   (gras, lien « [texte](adresse) ») sont ramenés au texte et à l'adresse. */
export function Texte({ valeur }: { valeur: string }) {
  const propre = valeur
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 : $2');
  const morceaux = propre.split(/(https?:\/\/[^\s<>()"]+[^\s<>()".,;:!?»)])/g);
  return (
    <>
      {morceaux.map((m, i) =>
        i % 2 === 1 ? (
          <a key={i} href={m} target="_blank" rel="noopener noreferrer">{m}</a>
        ) : (
          <span key={i}>{m}</span>
        ),
      )}
    </>
  );
}
