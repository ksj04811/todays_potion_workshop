import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ShaderEffect } from '@figma/expressive-components';
import { setup, render, manifest } from './figma-home-shader.ts';
import './figma-home.css';

const homeShader = [{ setup, render, manifest, params: {} }];
const decoration = [
  ['fog', 'journal-fog.svg'],
  ['amber', 'journal-amber.svg'],
  ['ripple-outer', 'journal-ripple-outer.svg'],
  ['ripple-inner', 'journal-ripple-inner.svg'],
  ...Array.from({ length: 9 }, (_, i) => [`spark-${String(9 - i).padStart(2, '0')}`, `journal-spark-${String(9 - i).padStart(2, '0')}.svg`]),
];

function HomeScene({ section }) {
  const [size, setSize] = useState(() => ({ width: section.clientWidth, height: section.clientHeight }));
  const [residue, setResidue] = useState(() => section.dataset.homeResidue || '');

  useEffect(() => {
    const updateResidue = event => setResidue(event.detail || '');
    section.addEventListener('home-residue-change', updateResidue);
    return () => section.removeEventListener('home-residue-change', updateResidue);
  }, [section]);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      setSize({ width: section.clientWidth, height: section.clientHeight });
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, [section]);

  return (
    <ShaderEffect className="figma-home-canvas" width={size.width} height={size.height} shaders={homeShader}>
      <div className="figma-home-scene">
        <img className="figma-home-workshop" src="/candlelit/workshop.webp" alt="" />
        <div className="figma-home-shade" />
        <div className="figma-home-interior-wrap">
          <img className="figma-home-interior" src="/figma-home/cauldron-interior.svg" alt="" />
          {residue && <div className="figma-home-residue" style={{ '--residue-color': residue }} />}
        </div>
        <img className="figma-home-cauldron" src="/candlelit/cauldron.webp" alt="" />
        <img className="figma-home-counter" src="/candlelit/counter.webp" alt="" />
      </div>
    </ShaderEffect>
  );
}

export function mountFigmaHome(section) {
  if (section.classList.contains('figma-home-mounted')) return;
  const host = document.createElement('div');
  host.className = 'figma-home-host';
  section.prepend(host);
  flushSync(() => createRoot(host).render(<HomeScene section={section} />));

  const journalButton = section.querySelector('#startButton');
  for (const [name, file] of decoration) {
    const image = document.createElement('img');
    image.className = `figma-home-decoration figma-${name}`;
    image.src = `/figma-home/${file}`;
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    journalButton.prepend(image);
  }

  section.classList.add('figma-home-mounted');
  section.querySelectorAll(':scope > .home-art, :scope > .home-shade, :scope > .home-cauldron, :scope > .home-counter').forEach(image => image.remove());
}
