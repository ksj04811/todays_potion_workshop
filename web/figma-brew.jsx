import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

function BrewScene() {
  return (
    <div className="figma-brew-scene">
      <img src="/candlelit/workshop.webp" alt="" />
      <div className="figma-brew-shade" />
    </div>
  );
}

export function mountFigmaBrew(section) {
  if (section.classList.contains('brew-figma-mounted')) return;
  const host = document.createElement('div');
  host.className = 'figma-brew-host';
  section.prepend(host);
  flushSync(() => createRoot(host).render(<BrewScene />));
  section.classList.add('brew-figma-mounted');
}
