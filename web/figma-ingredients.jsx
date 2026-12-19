import React, { useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ShaderEffect } from '@figma/expressive-components';
import { setup, render, manifest } from './figma-home-shader.ts';

// Figma 35:55 uses the same authored firefly cursor shader as the home screen.
const shaders = [{ setup, render, manifest, params: {} }];

function IngredientsScene({ section }) {
  const [size, setSize] = useState(() => ({ width: section.clientWidth, height: section.clientHeight }));
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      setSize({ width: section.clientWidth, height: section.clientHeight });
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, [section]);
  return (
    <ShaderEffect className="figma-ingredients-canvas" width={size.width} height={size.height} shaders={shaders}>
      <div className="figma-ingredients-scene">
        <img src="/candlelit/desk.webp" alt="" />
        <div className="figma-ingredients-shade" />
      </div>
    </ShaderEffect>
  );
}

export function mountFigmaIngredients(section) {
  if (section.classList.contains('figma-ingredients-mounted')) return;
  const host = document.createElement('div');
  host.className = 'figma-ingredients-host';
  section.prepend(host);
  flushSync(() => createRoot(host).render(<IngredientsScene section={section} />));
  section.classList.add('figma-ingredients-mounted');
}
