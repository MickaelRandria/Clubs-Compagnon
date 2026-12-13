/**
 * Fond de page « tribune » : la photo du stade qui glisse lentement de droite à gauche
 * (effet « Stade + relief » de la maquette). Figée si l'appareil réduit les animations.
 */
export function Wall() {
  return (
    <div className="fc-wall tb-wall" aria-hidden="true">
      <div className="tb-panorama" />
    </div>
  );
}
