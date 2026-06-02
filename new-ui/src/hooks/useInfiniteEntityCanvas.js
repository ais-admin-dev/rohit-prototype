'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const CARD_WIDTH = 51.5;
const CARD_HEIGHT = 24.25;
const MIN_SCALE = 0.38;
const MAX_SCALE = 2.2;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function rootRem() {
  if (typeof window === 'undefined') return 16;
  return Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
}

function makeTemplate(type, name, index) {
  const columns = 2;
  const gapX = 6;
  const gapY = 4;
  return {
    id: `${type}-${name || 'template'}-${index}-${Date.now()}`,
    name: name || `${type === 'characters' ? 'Character' : 'Location'} ${index + 1}`,
    sourceName: name || '',
    x: (index % columns) * (CARD_WIDTH + gapX),
    y: Math.floor(index / columns) * (CARD_HEIGHT + gapY),
    referenceSlots: type === 'characters' ? 8 : 6,
    detailSlots: type === 'characters' ? 8 : 6,
    bio: '',
  };
}

function seededTemplates(type, names) {
  return names.map((name, index) => makeTemplate(type, name, index));
}

function sameNames(a, b) {
  return a.length === b.length && a.every((name, index) => name === b[index]);
}

function templateBounds(templates) {
  if (!templates.length) return { minX: -CARD_WIDTH / 2, minY: -CARD_HEIGHT / 2, maxX: CARD_WIDTH / 2, maxY: CARD_HEIGHT / 2 };
  return templates.reduce((bounds, template) => ({
    minX: Math.min(bounds.minX, template.x),
    minY: Math.min(bounds.minY, template.y),
    maxX: Math.max(bounds.maxX, template.x + CARD_WIDTH),
    maxY: Math.max(bounds.maxY, template.y + CARD_HEIGHT),
  }), {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  });
}

export function useInfiniteEntityCanvas({ entityType, names, route }) {
  const stageRef = useRef(null);
  const namesRef = useRef(names);
  const changedRef = useRef(false);
  const didInitialFitRef = useRef(false);
  const dragRef = useRef(null);
  const panRef = useRef(null);
  const [templates, setTemplates] = useState(() => seededTemplates(entityType, names));
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [showMinimap, setShowMinimap] = useState(false);
  const [viewport, setViewport] = useState({ x: 5, y: 8, scale: 0.82 });

  useEffect(() => {
    if (sameNames(namesRef.current, names)) return;
    namesRef.current = names;
    if (changedRef.current) return;
    didInitialFitRef.current = false;
    setTemplates(seededTemplates(entityType, names));
  }, [entityType, names]);

  const commitTemplates = useCallback((nextTemplates) => {
    changedRef.current = true;
    setTemplates((current) => {
      setPast((items) => [...items, current]);
      setFuture([]);
      return nextTemplates;
    });
  }, []);

  const fitView = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rem = rootRem();
    const stageWidth = rect.width / rem;
    const stageHeight = rect.height / rem;
    const bounds = templateBounds(templates);
    const pad = 6;
    const contentWidth = Math.max(bounds.maxX - bounds.minX, CARD_WIDTH);
    const contentHeight = Math.max(bounds.maxY - bounds.minY, CARD_HEIGHT);
    const nextScale = clamp(Math.min((stageWidth - pad * 2) / contentWidth, (stageHeight - pad * 2) / contentHeight), MIN_SCALE, 1.15);
    setViewport({
      x: (stageWidth - contentWidth * nextScale) / 2 - bounds.minX * nextScale,
      y: (stageHeight - contentHeight * nextScale) / 2 - bounds.minY * nextScale,
      scale: nextScale,
    });
  }, [templates]);

  useEffect(() => {
    if (!templates.length || didInitialFitRef.current) return;
    didInitialFitRef.current = true;
    requestAnimationFrame(fitView);
  }, [fitView, templates.length]);

  const addTemplate = useCallback(() => {
    commitTemplates([
      ...templates,
      makeTemplate(entityType, '', templates.length),
    ]);
  }, [commitTemplates, entityType, templates]);

  const undo = useCallback(() => {
    setPast((items) => {
      if (!items.length) return items;
      const previous = items[items.length - 1];
      setFuture((next) => [templates, ...next]);
      setTemplates(previous);
      return items.slice(0, -1);
    });
  }, [templates]);

  const redo = useCallback(() => {
    setFuture((items) => {
      if (!items.length) return items;
      const [nextTemplates, ...rest] = items;
      setPast((history) => [...history, templates]);
      setTemplates(nextTemplates);
      return rest;
    });
  }, [templates]);

  const zoomAt = useCallback((clientX, clientY, factor) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rem = rootRem();
    const localX = (clientX - rect.left) / rem;
    const localY = (clientY - rect.top) / rem;
    setViewport((current) => {
      const nextScale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
      const worldX = (localX - current.x) / current.scale;
      const worldY = (localY - current.y) / current.scale;
      return {
        x: localX - worldX * nextScale,
        y: localY - worldY * nextScale,
        scale: nextScale,
      };
    });
  }, []);

  const zoomBy = useCallback((factor) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  }, [zoomAt]);

  useEffect(() => {
    const onTool = (event) => {
      if (document.body.dataset.route !== route) return;
      const tool = event.detail?.tool;
      if (tool === 'undo') undo();
      if (tool === 'redo') redo();
      if (tool === 'fit') fitView();
      if (tool === 'minimap') setShowMinimap((value) => !value);
      if (tool === 'zoom-in') zoomBy(1.16);
      if (tool === 'zoom-out') zoomBy(0.86);
    };
    window.addEventListener('entity-canvas:tool', onTool);
    return () => window.removeEventListener('entity-canvas:tool', onTool);
  }, [fitView, redo, route, undo, zoomBy]);

  const onWheel = useCallback((event) => {
    event.preventDefault();
    const rem = rootRem();
    if (event.ctrlKey || event.metaKey) {
      const factor = event.deltaY < 0 ? 1.08 : 0.92;
      zoomAt(event.clientX, event.clientY, factor);
      return;
    }
    setViewport((current) => ({
      ...current,
      x: current.x - event.deltaX / rem,
      y: current.y - event.deltaY / rem,
    }));
  }, [zoomAt]);

  const onStagePointerDown = useCallback((event) => {
    if (
      event.button !== 0
      || event.target.closest?.('[data-template-card], [data-canvas-ui], button')
    ) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    panRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      viewport,
    };
  }, [viewport]);

  const onStagePointerMove = useCallback((event) => {
    const rem = rootRem();
    const pan = panRef.current;
    if (pan?.pointerId === event.pointerId) {
      setViewport({
        ...pan.viewport,
        x: pan.viewport.x + (event.clientX - pan.clientX) / rem,
        y: pan.viewport.y + (event.clientY - pan.clientY) / rem,
      });
      return;
    }
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.clientX) / rem / viewport.scale;
    const dy = (event.clientY - drag.clientY) / rem / viewport.scale;
    setTemplates((current) => current.map((template) => (
      template.id === drag.id
        ? { ...template, x: drag.x + dx, y: drag.y + dy }
        : template
    )));
  }, [viewport.scale]);

  const finishPointer = useCallback((event) => {
    const pan = panRef.current;
    if (pan?.pointerId === event.pointerId) {
      panRef.current = null;
      return;
    }
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    changedRef.current = true;
    setPast((items) => [...items, drag.before]);
    setFuture([]);
  }, []);

  const startTemplateDrag = useCallback((event, template) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: template.id,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      x: template.x,
      y: template.y,
      before: templates,
    };
  }, [templates]);

  const minimap = useMemo(() => {
    const bounds = templateBounds(templates);
    const width = Math.max(bounds.maxX - bounds.minX, CARD_WIDTH);
    const height = Math.max(bounds.maxY - bounds.minY, CARD_HEIGHT);
    return { bounds, width, height };
  }, [templates]);

  return {
    addTemplate,
    fitView,
    minimap,
    onStagePointerDown,
    onStagePointerMove,
    onWheel,
    showMinimap,
    stageRef,
    startTemplateDrag,
    templates,
    viewport,
    finishPointer,
  };
}
