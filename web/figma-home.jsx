import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import './figma-home.css';
import { referenceCauldronWidth, workshopBackgroundBounds } from './workshop-geometry.js';

const decoration = [
  ['fog', 'journal-fog.svg'],
  ['amber', 'journal-amber.svg'],
  ['ripple-outer', 'journal-ripple-outer.svg'],
  ['ripple-inner', 'journal-ripple-inner.svg'],
  ...Array.from({ length: 9 }, (_, i) => [`spark-${String(9 - i).padStart(2, '0')}`, `journal-spark-${String(9 - i).padStart(2, '0')}.svg`]),
];

const cauldronRatio = 494 / 520;

function sizeHomeCauldron(scene) {
  const section = scene.closest('#homeScreen');
  const width = scene.clientWidth;
  const height = scene.clientHeight;
  if (!width || !height) return;

  const mobile = width <= 700;
  const originalWidth = mobile ? Math.min(width * 0.53, 245) : width * 0.1966;
  const originalTop = height * (mobile ? 0.43 : 0.44683);
  const centreY = originalTop + originalWidth * cauldronRatio / 2;
  const desiredWidth = mobile
    ? Math.min(width * 0.75, 340)
    : Math.max(originalWidth, 340 - (width - 701) * (340 - referenceCauldronWidth) / 739);
  const potWidth = Math.min(desiredWidth, height * 0.48);

  section.style.setProperty('--home-pot-width', `${potWidth}px`);
  section.style.setProperty('--home-pot-top', `${centreY - potWidth * cauldronRatio / 2}px`);
}

function placeHomeSideButtons(scene, sceneRect, potRect) {
  const section = scene.closest('#homeScreen');
  if (sceneRect.width > 700) {
    section.style.removeProperty('--home-side-nav-top');
    return;
  }

  const cabinet = section.querySelector('.cabinet-entry').getBoundingClientRect();
  const mailbox = section.querySelector('.workshop-mailbox').getBoundingClientRect();
  const overlapsHorizontally = [cabinet, mailbox].some(button =>
    button.left < potRect.right && button.right > potRect.left,
  );
  const buttonHeight = Math.max(cabinet.height, mailbox.height);
  const originalCentreY = sceneRect.top + sceneRect.height * 0.53;
  const overlapsVertically = originalCentreY - buttonHeight / 2 < potRect.bottom
    && originalCentreY + buttonHeight / 2 > potRect.top;

  if (overlapsHorizontally && overlapsVertically) {
    const potPosition = potRect.bottom - 15;
    let buttonTop = potPosition;
    const counter = scene.querySelector('.figma-home-counter');
    if (counter.complete && counter.naturalWidth) {
      const labelOffset = Math.max(
        section.querySelector('#viewCabinetButton > span:last-child').getBoundingClientRect().bottom - cabinet.top,
        section.querySelector('#mailboxButton > span:last-child').getBoundingClientRect().bottom - mailbox.top,
      );
      const counterPosition = counter.getBoundingClientRect().top - 5 - labelOffset;
      buttonTop = Math.min(potPosition, counterPosition);
    }
    section.style.setProperty('--home-side-nav-top', `${buttonTop - sceneRect.top + buttonHeight / 2}px`);
  } else {
    section.style.removeProperty('--home-side-nav-top');
  }
}

function alignWorkshopBackground(scene) {
  sizeHomeCauldron(scene);
  const cauldron = scene.querySelector('.figma-home-cauldron');
  const background = scene.querySelector('.figma-home-workshop');
  const sceneRect = scene.getBoundingClientRect();
  const potRect = cauldron.getBoundingClientRect();
  if (!sceneRect.width || !sceneRect.height || !potRect.width || !potRect.height) return;

  placeHomeSideButtons(scene, sceneRect, potRect);

  const bounds = workshopBackgroundBounds(sceneRect, potRect);
  background.style.width = `${bounds.width}px`;
  background.style.height = `${bounds.height}px`;
  background.style.left = `${bounds.left}px`;
  background.style.top = `${bounds.top}px`;
}

function HomeScene({ section }) {
  const [palette, setPalette] = useState(() => JSON.parse(section.dataset.homePalette || '[]'));

  useEffect(() => {
    const updatePalette = event => setPalette(event.detail || []);
    section.addEventListener('home-palette-change', updatePalette);
    return () => section.removeEventListener('home-palette-change', updatePalette);
  }, [section]);

  useEffect(() => {
    const scene = section.querySelector('.figma-home-scene');
    const cauldron = scene.querySelector('.figma-home-cauldron');
    const counter = scene.querySelector('.figma-home-counter');
    const update = () => alignWorkshopBackground(scene);
    const observer = new ResizeObserver(update);
    observer.observe(scene);
    cauldron.addEventListener('load', update);
    counter.addEventListener('load', update);
    window.addEventListener('resize', update);
    update();
    return () => {
      observer.disconnect();
      cauldron.removeEventListener('load', update);
      counter.removeEventListener('load', update);
      window.removeEventListener('resize', update);
    };
  }, [section]);

  return (
    <div className="figma-home-scene">
      <img className="figma-home-workshop" src="/candlelit/workshop.webp" alt="" />
      <div className="figma-home-shade" />
      <div className="figma-home-interior-wrap">
        <img className="figma-home-interior" src="/figma-home/cauldron-interior.svg" alt="" />
        {palette.length > 0 && <div className="figma-home-residue" style={{
          '--liquid': palette[0],
          '--liquid-2': palette[1] || palette[0],
          '--liquid-3': palette[2] || palette[1] || palette[0],
        }} />}
      </div>
      <img className="figma-home-cauldron" src="/candlelit/cauldron.webp" alt="" />
      <img className="figma-home-counter" src="/candlelit/counter.webp" alt="" />
    </div>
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
