import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { workshopFireplace as fireplace, referenceCauldronWidth } from './workshop-geometry.js';

function CauldronIngredientsScene({ section }) {
  useEffect(() => {
    const scene = section.querySelector('.process-figma-scene');
    const background = scene.querySelector('.process-figma-workshop');
    const cauldron = section.querySelector('.process-cauldron');
    const stage = section.querySelector('.process-stage-layout');
    const layout = section.querySelector('.cauldron-ingredients-layout');
    const ingredientPanel = section.querySelector('.process-right');
    const panel = section.querySelector('.process-panel');
    const boilButton = section.querySelector('.process-boil');

    const placeBoilButton = () => {
      if (boilButton.hidden) {
        if (boilButton.parentElement !== ingredientPanel) ingredientPanel.append(boilButton);
        return;
      }

      const panelBottom = panel.getBoundingClientRect().bottom;
      const buttonHeight = boilButton.getBoundingClientRect().height;
      const gap = window.innerWidth <= 850 ? 10 : 18;
      const fitsBelow = panelBottom + gap + buttonHeight + 12 <= window.innerHeight;
      const parent = fitsBelow ? ingredientPanel : section;
      if (boilButton.parentElement !== parent) parent.append(boilButton);
    };

    const placeTabletPanel = (sceneRect, potRect) => {
      if (sceneRect.width <= 700 || sceneRect.width > 850) {
        for (const property of ['position', 'left', 'top', 'width', 'transform', 'transform-origin']) {
          ingredientPanel.style.removeProperty(property);
        }
        return;
      }

      const stageRect = stage.getBoundingClientRect();
      const layoutRect = layout.getBoundingClientRect();
      const stageScale = stageRect.width / stage.offsetWidth;
      const panelWidth = Math.min(612, sceneRect.width - 32);
      const panelLeft = sceneRect.left + (sceneRect.width - panelWidth) / 2;
      const panelTop = potRect.bottom + 16;
      ingredientPanel.style.position = 'absolute';
      ingredientPanel.style.left = `${(panelLeft - layoutRect.left) / stageScale}px`;
      ingredientPanel.style.top = `${(panelTop - layoutRect.top) / stageScale}px`;
      ingredientPanel.style.width = `${panelWidth}px`;
      ingredientPanel.style.transform = `scale(${1 / stageScale})`;
      ingredientPanel.style.transformOrigin = 'top left';
    };

    const alignBackground = () => {
      const sceneRect = scene.getBoundingClientRect();
      if (!sceneRect.width || !sceneRect.height) return;

      // Keep the tablet cauldron's size and height while centering it horizontally.
      cauldron.style.removeProperty('left');
      if (sceneRect.width > 700 && sceneRect.width <= 850) {
        const basePotRect = cauldron.getBoundingClientRect();
        const stageScale = stage.getBoundingClientRect().width / stage.offsetWidth;
        const basePotCenter = basePotRect.left + basePotRect.width / 2;
        const sceneCenter = sceneRect.left + sceneRect.width / 2;
        cauldron.style.left = `${(sceneCenter - basePotCenter) / stageScale}px`;
      }

      const potRect = cauldron.getBoundingClientRect();
      if (!potRect.width || !potRect.height) return;

      const potX = potRect.left - sceneRect.left + potRect.width / 2;
      const potY = potRect.top - sceneRect.top + potRect.height / 2;
      placeTabletPanel(sceneRect, potRect);
      // Match the home fireplace anchor; smaller scenes blend into the backdrop at the edges.
      const coverScale = Math.max(
        1.25 * potRect.width / referenceCauldronWidth,
        potX / fireplace.x,
        (sceneRect.width - potX) / (fireplace.width - fireplace.x),
        potY / fireplace.y,
        (sceneRect.height - potY) / (fireplace.height - fireplace.y),
      );
      const scale = sceneRect.width <= 850
        ? Math.max(1.3 * potRect.width / referenceCauldronWidth, coverScale * (sceneRect.width > 700 ? 0.8 : 0.82))
        : coverScale;

      background.style.width = `${fireplace.width * scale}px`;
      background.style.height = `${fireplace.height * scale}px`;
      background.style.left = `${potX - fireplace.x * scale}px`;
      background.style.top = `${potY - fireplace.y * scale}px`;
      placeBoilButton();
    };

    const observer = new ResizeObserver(alignBackground);
    const buttonObserver = new MutationObserver(placeBoilButton);
    observer.observe(scene);
    observer.observe(cauldron);
    buttonObserver.observe(boilButton, { attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('resize', alignBackground);
    background.addEventListener('load', alignBackground);
    alignBackground();
    return () => {
      observer.disconnect();
      buttonObserver.disconnect();
      window.removeEventListener('resize', alignBackground);
      background.removeEventListener('load', alignBackground);
      if (boilButton.parentElement !== ingredientPanel) ingredientPanel.append(boilButton);
    };
  }, [section]);

  return (
    <div className="process-figma-scene">
      <img className="process-figma-backdrop" src="/candlelit/workshop.webp" alt="" />
      <img className="process-figma-workshop" src="/candlelit/workshop.webp" alt="" />
      <div className="process-figma-shade" />
    </div>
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
