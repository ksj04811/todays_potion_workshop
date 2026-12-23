import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { workshopBackgroundBounds } from './workshop-geometry.js';

function BrewScene({ section }) {
  useEffect(() => {
    const scene = section.querySelector('.figma-brew-scene');
    const background = scene.querySelector('.figma-brew-workshop');
    const cauldron = section.querySelector('#cauldron');
    const status = section.querySelector('#brewStatus');
    const finishButton = section.querySelector('#finishButton');
    const intro = section.querySelector('.brew-stage > .scene-intro');
    const stage = section.querySelector('.brew-stage');
    const update = () => {
      const sceneRect = scene.getBoundingClientRect();
      cauldron.style.transform = '';
      status.style.transform = '';
      let potRect = cauldron.getBoundingClientRect();
      if (!sceneRect.width || !sceneRect.height || !potRect.width || !potRect.height) return;

      if (window.matchMedia('(min-width: 701px) and (max-width: 850px) and (max-height: 760px)').matches) {
        const wasHidden = finishButton.hidden;
        if (wasHidden) finishButton.hidden = false;
        const buttonRect = finishButton.getBoundingClientRect();
        if (wasHidden) finishButton.hidden = true;
        const potCenter = potRect.top + potRect.height / 2;
        const buttonCenter = buttonRect.top + buttonRect.height / 2;
        const shift = Math.max(0, Math.min(
          (buttonCenter - potCenter) / 2,
          buttonRect.top - potRect.bottom - 12,
        ));
        const zoom = parseFloat(getComputedStyle(stage).zoom) || 1;
        cauldron.style.transform = `translateY(${shift / zoom}px)`;

        const statusRect = status.getBoundingClientRect();
        const introBottom = intro.getBoundingClientRect().bottom;
        const statusCenter = statusRect.top + statusRect.height / 2;
        const targetCenter = (introBottom + potRect.top + shift) / 2;
        status.style.transform = `translateY(${(targetCenter - statusCenter) / zoom}px)`;
        potRect = cauldron.getBoundingClientRect();
      }

      const bounds = workshopBackgroundBounds(sceneRect, potRect);
      background.style.width = `${bounds.width}px`;
      background.style.height = `${bounds.height}px`;
      background.style.left = `${bounds.left}px`;
      background.style.top = `${bounds.top}px`;
    };
    const observer = new ResizeObserver(update);
    observer.observe(scene);
    observer.observe(cauldron);
    window.addEventListener('resize', update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [section]);

  return (
    <div className="figma-brew-scene">
      <img className="figma-brew-workshop" src="/candlelit/workshop.webp" alt="" />
      <div className="figma-brew-shade" />
    </div>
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
