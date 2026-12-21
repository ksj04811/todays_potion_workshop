import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

function IngredientsScene() {
  return (
    <div className="figma-ingredients-scene">
      <img src="/candlelit/desk.webp" alt="" />
      <div className="figma-ingredients-shade" />
    </div>
  );
}

export function mountFigmaIngredients(section) {
  if (section.classList.contains('figma-ingredients-mounted')) return;
  const host = document.createElement('div');
  host.className = 'figma-ingredients-host';
  section.prepend(host);
  flushSync(() => createRoot(host).render(<IngredientsScene />));
  section.classList.add('figma-ingredients-mounted');
}
