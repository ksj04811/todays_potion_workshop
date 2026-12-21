import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import './figma-cabinet.css';

const decoration = [
  ['fog', 'journal-fog.svg'],
  ['amber', 'journal-amber.svg'],
  ['ripple-outer', 'journal-ripple-outer.svg'],
  ['ripple-inner', 'journal-ripple-inner.svg'],
  ...Array.from({ length: 9 }, (_, i) => [`spark-${String(9 - i).padStart(2, '0')}`, `journal-spark-${String(9 - i).padStart(2, '0')}.svg`]),
];

function CabinetBackdrop() {
  return (
    <div className="figma-cabinet-backdrop">
      <img src="/candlelit/shop.webp" alt="" />
      <div className="figma-cabinet-shade" />
    </div>
  );
}

export function mountFigmaCabinet(section) {
  if (section.classList.contains('figma-cabinet-mounted')) return;
  const host = document.createElement('div');
  host.className = 'figma-cabinet-host';
  section.prepend(host);
  flushSync(() => createRoot(host).render(<CabinetBackdrop />));
  const homeButton = section.querySelector('#cabinetHomeButton');
  homeButton.prepend(...decoration.map(([name, file]) => {
    const image = document.createElement('img');
    image.className = `cabinet-home-decoration cabinet-${name}`;
    image.src = `/figma-home/${file}`;
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    return image;
  }));
  section.classList.add('figma-cabinet-mounted');
}
