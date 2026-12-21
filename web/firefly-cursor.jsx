import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ShaderEffect } from '@figma/expressive-components';
import { setup, render, manifest } from './figma-home-shader.ts';
import './firefly-cursor.css';

const shaders = [{ setup, render, manifest, params: {} }];

function FireflyCursor() {
  const [size, setSize] = useState(() => ({ width: innerWidth, height: innerHeight }));

  useEffect(() => {
    const resize = () => setSize({ width: innerWidth, height: innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  return (
    <ShaderEffect className="firefly-cursor-canvas" width={size.width} height={size.height} shaders={shaders}>
      <div className="firefly-cursor-input" />
    </ShaderEffect>
  );
}

export function mountFireflyCursor(initialPointer) {
  if (document.getElementById('fireflyCursor')) return;

  const host = document.createElement('div');
  host.id = 'fireflyCursor';
  host.className = 'firefly-cursor';
  host.setAttribute('aria-hidden', 'true');
  const shaderRoot = document.createElement('div');
  shaderRoot.className = 'firefly-cursor-shader';
  const fallback = document.createElement('div');
  fallback.className = 'firefly-cursor-fallback';
  host.append(shaderRoot, fallback);
  document.body.append(host);
  createRoot(shaderRoot).render(<FireflyCursor />);

  let shaderHasPointer = false;
  const updateShaderState = () => {
    host.classList.toggle('has-shader', shaderHasPointer && Boolean(shaderRoot.querySelector('canvas')));
  };
  const observer = new MutationObserver(updateShaderState);
  observer.observe(shaderRoot, { childList: true, subtree: true });

  const hide = () => host.classList.remove('is-visible');
  const position = ({ x, y }) => {
    host.style.setProperty('--firefly-x', `${x - 101}px`);
    host.style.setProperty('--firefly-y', `${y - 101}px`);
    host.classList.add('is-visible');
  };
  const onMove = event => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') { hide(); return; }
    position({ x: event.clientX, y: event.clientY });
    shaderHasPointer = true;
    updateShaderState();
  };
  const onOut = event => { if (!event.relatedTarget) hide(); };

  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerout', onOut, { passive: true });
  window.addEventListener('blur', hide);
  if (initialPointer) position(initialPointer);
}
