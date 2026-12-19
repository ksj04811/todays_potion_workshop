import React, { useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ShaderEffect } from '@figma/expressive-components';
import { setup, render, manifest } from './figma-home-shader.ts';

// Figma 35:123 uses the same authored cursor light shader as the home scene.
const shaders = [{ setup, render, manifest, params: {} }];

function BrewScene({ section }) {
  const [size, setSize] = useState(() => ({ width: section.clientWidth, height: section.clientHeight }));
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setSize({ width: section.clientWidth, height: section.clientHeight }));
    observer.observe(section);
    return () => observer.disconnect();
  }, [section]);
  return (
    <ShaderEffect className="figma-brew-canvas" width={size.width} height={size.height} shaders={shaders}>
      <div className="figma-brew-scene">
        <img src="/candlelit/workshop.webp" alt="" />
        <div className="figma-brew-shade" />
      </div>
    </ShaderEffect>
  );
}

export function mountFigmaBrew(section) {
  if (section.classList.contains('brew-figma-mounted')) return;
  const host = document.createElement('div');
  host.className = 'figma-brew-host';
  section.prepend(host);
  flushSync(() => createRoot(host).render(<BrewScene section={section} />));
  section.classList.add('brew-figma-mounted');
}
