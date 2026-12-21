import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

function CauldronIngredientsScene() {
  return (
    <div className="process-figma-scene">
      <img src="/candlelit/workshop.webp" alt="" />
      <div className="process-figma-shade" />
    </div>
  );
}

export function mountFigmaCauldronIngredients(section) {
  if (section.classList.contains('process-figma-mounted')) return;
  const host = document.createElement('div');
  host.className = 'process-figma-host';
  section.prepend(host);
  flushSync(() => createRoot(host).render(<CauldronIngredientsScene />));
  section.classList.add('process-figma-mounted');
}
