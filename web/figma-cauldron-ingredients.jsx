import React, { useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ShaderEffect } from '@figma/expressive-components';
import { setup, render, manifest } from './figma-home-shader.ts';

// Figma 35:92 uses the authored firefly cursor effect also used on the home screen.
const shaders = [{ setup, render, manifest, params: {} }];

function CauldronIngredientsScene({ section }) {
  const [size, setSize] = useState(() => ({ width: section.clientWidth, height: section.clientHeight }));
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setSize({ width: section.clientWidth, height: section.clientHeight }));
    observer.observe(section);
    return () => observer.disconnect();
  }, [section]);
  return (
    <ShaderEffect className="process-figma-canvas" width={size.width} height={size.height} shaders={shaders}>
      <div className="process-figma-scene">
        <img src="/candlelit/workshop.webp" alt="" />
        <div className="process-figma-shade" />
      </div>
    </ShaderEffect>
  );
}

export function mountFigmaCauldronIngredients(section) {
  if (section.classList.contains('process-figma-mounted')) return;
  const host = document.createElement('div');
  host.className = 'process-figma-host';
  section.prepend(host);
  flushSync(() => createRoot(host).render(<CauldronIngredientsScene section={section} />));
  section.classList.add('process-figma-mounted');
}
