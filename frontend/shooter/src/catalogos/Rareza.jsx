export default function Rareza({ valor }) {
  if (!valor) return null;
  const etiqueta = `Rareza de ${valor} de 4 estrellas`;
  return <span role="img" aria-label={etiqueta} title={etiqueta} className="text-amber-300">{'★'.repeat(valor)}</span>;
}
