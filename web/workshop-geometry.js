// Fireplace point behind the cauldron in workshop.webp (1280 × 720).
export const workshopFireplace = { x: 640, y: 429.3, width: 1280, height: 720 };
export const referenceCauldronWidth = 1440 * 0.1966;

export function workshopBackgroundBounds(sceneRect, potRect) {
  const potX = potRect.left - sceneRect.left + potRect.width / 2;
  const potY = potRect.top - sceneRect.top + potRect.height / 2;
  // Keep the reference proportions where possible, then fill the viewport.
  const scale = Math.max(
    1.25 * potRect.width / referenceCauldronWidth,
    potX / workshopFireplace.x,
    (sceneRect.width - potX) / (workshopFireplace.width - workshopFireplace.x),
    potY / workshopFireplace.y,
    (sceneRect.height - potY) / (workshopFireplace.height - workshopFireplace.y),
  );

  return {
    width: workshopFireplace.width * scale,
    height: workshopFireplace.height * scale,
    left: potX - workshopFireplace.x * scale,
    top: potY - workshopFireplace.y * scale,
  };
}
