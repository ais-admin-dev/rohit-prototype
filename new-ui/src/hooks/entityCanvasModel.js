const TEMPLATE_WIDTH = 51.5;
const TEMPLATE_HEIGHT = 29;
const CARD_WIDTH = 26;
const CARD_HEIGHT = 29;

const MIN_SCALE = 0.25;
const MAX_SCALE = 2.2;

export {
  CARD_HEIGHT,
  CARD_WIDTH,
  MAX_SCALE,
  MIN_SCALE,
  TEMPLATE_HEIGHT,
  TEMPLATE_WIDTH,
};

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function rootRem() {
  if (typeof window === 'undefined') return 16;
  return Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
}

const cardTypeFor = (type) => (type === 'characters' ? 'character_card' : 'location_card');

export const isCardNode = (node) => node?.type === 'character_card' || node?.type === 'location_card';

export function makeNodePair(type, name, index) {
  const columns = 2;
  const gapX = 40;
  const gapY = 8;

  const basePath = type === 'characters' ? 'Character' : 'Location';
  const nodeName = name || `${basePath} ${index + 1}`;

  const templateId = `${type}-template-${name || 'template'}-${index}-${Date.now()}`;
  const cardId = `${type}-card-${name || 'card'}-${index}-${Date.now()}`;

  const x = (index % columns) * (TEMPLATE_WIDTH + CARD_WIDTH + gapX);
  const y = Math.floor(index / columns) * (TEMPLATE_HEIGHT + gapY);

  const templateNode = {
    id: templateId,
    type: 'template',
    entityType: type,
    name: nodeName,
    sourceName: name || '',
    x,
    y,
    referenceSlots: type === 'characters' ? 8 : 6,
    detailSlots: type === 'characters' ? 8 : 6,
    bio: '',
  };

  const cardNode = {
    id: cardId,
    type: cardTypeFor(type),
    entityType: type,
    name: `${nodeName} Output`,
    x: x + TEMPLATE_WIDTH + 8,
    y,
    status: 'empty',
  };

  return {
    edges: [{ id: `edge-${templateId}-${cardId}`, source: templateId, target: cardId }],
    nodes: [templateNode, cardNode],
  };
}

export function makeStandaloneCard(type, index, existingNodes) {
  const x = existingNodes.length ? Math.max(...existingNodes.map((node) => node.x)) + TEMPLATE_WIDTH + 8 : 0;
  const y = existingNodes.length
    ? Math.max(...existingNodes.map((node) => node.y)) + Math.max(TEMPLATE_HEIGHT, CARD_HEIGHT) + 8
    : 0;
  const base = type === 'characters' ? 'Character' : 'Location';

  return {
    id: `${type}-card-standalone-${index}-${Date.now()}`,
    type: cardTypeFor(type),
    entityType: type,
    name: `${base} ${index + 1}`,
    x,
    y,
    status: 'empty',
  };
}

export function seededNodes(type, names) {
  const nodes = [];
  const edges = [];
  names.forEach((name, index) => {
    const pair = makeNodePair(type, name, index);
    nodes.push(...pair.nodes);
    edges.push(...pair.edges);
  });
  return { nodes, edges };
}

const normName = (value) => String(value || '').trim().toLowerCase();

export function sameNames(a = [], b = []) {
  return a.length === b.length && a.every((name, index) => normName(name) === normName(b[index]));
}

export function mergeNames(existingNodes, existingEdges, type, names) {
  const have = new Set(
    existingNodes
      .filter((node) => node.type === 'template')
      .map((template) => normName(template.sourceName))
      .filter(Boolean),
  );
  const newNodes = [...existingNodes];
  const newEdges = [...existingEdges];

  const additions = (names || []).filter((name) => name && !have.has(normName(name)));
  additions.forEach((name, i) => {
    const templateCount = existingNodes.filter((node) => node.type === 'template').length;
    const pair = makeNodePair(type, name, templateCount + i);
    newNodes.push(...pair.nodes);
    newEdges.push(...pair.edges);
  });

  return { nodes: newNodes, edges: newEdges };
}

export function loadCanvas(key) {
  if (!key || typeof window === 'undefined') return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || 'null');
    let nodes = [];
    let edges = [];

    if (Array.isArray(parsed?.nodes)) {
      nodes = parsed.nodes;
      edges = Array.isArray(parsed.edges) ? parsed.edges : [];
    } else if (Array.isArray(parsed?.templates)) {
      nodes = parsed.templates.map((template) => ({ ...template, type: 'template' }));
    } else {
      return null;
    }

    if (!nodes.length) return null;
    return { nodes, edges, viewport: parsed.viewport || null };
  } catch {
    return null;
  }
}

export function getNodeBounds(nodes) {
  if (!nodes.length) {
    return {
      minX: -TEMPLATE_WIDTH / 2,
      minY: -TEMPLATE_HEIGHT / 2,
      maxX: TEMPLATE_WIDTH / 2,
      maxY: TEMPLATE_HEIGHT / 2,
    };
  }

  return nodes.reduce((bounds, node) => {
    const width = isCardNode(node) ? CARD_WIDTH : TEMPLATE_WIDTH;
    const height = isCardNode(node) ? CARD_HEIGHT : TEMPLATE_HEIGHT;
    return {
      minX: Math.min(bounds.minX, node.x),
      minY: Math.min(bounds.minY, node.y),
      maxX: Math.max(bounds.maxX, node.x + width),
      maxY: Math.max(bounds.maxY, node.y + height),
    };
  }, {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  });
}

export function getNodeSize(node) {
  return {
    width: isCardNode(node) ? CARD_WIDTH : TEMPLATE_WIDTH,
    height: isCardNode(node) ? CARD_HEIGHT : TEMPLATE_HEIGHT,
  };
}

export function nodeIdsIntersectingBounds(nodes, bounds) {
  return nodes
    .filter((node) => {
      const { height, width } = getNodeSize(node);
      return (
        node.x < bounds.maxX
        && node.x + width > bounds.minX
        && node.y < bounds.maxY
        && node.y + height > bounds.minY
      );
    })
    .map((node) => node.id);
}
