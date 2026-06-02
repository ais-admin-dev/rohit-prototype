'use client';

import { useInfiniteEntityCanvas } from '@/hooks/useInfiniteEntityCanvas';

function EmptySlot({ wide = false }) {
  return <span className={`entity-template-slot${wide ? ' entity-template-slot--wide' : ''}`} />;
}

function CharacterTemplate({ template, onPointerDown }) {
  return (
    <article
      className="entity-template entity-template--character"
      data-template-card
      onPointerDown={(event) => onPointerDown(event, template)}
      style={{ '--template-x': template.x, '--template-y': template.y }}
    >
      <section className="entity-template__panel entity-template__panel--refs">
        <h2>Character Reference</h2>
        <div className="entity-template__reference-grid">
          {Array.from({ length: template.referenceSlots }).map((_, index) => <EmptySlot key={index} />)}
        </div>
      </section>

      <section className="entity-template__panel entity-template__panel--bio">
        <h2>Character Bio</h2>
        <div className="entity-template__bio">
          <span>{template.sourceName || 'Character Description'}</span>
        </div>
      </section>

      <section className="entity-template__panel entity-template__panel--wardrobe">
        <h2>Character Wardrobe</h2>
        <div className="entity-template__wardrobe-grid">
          {Array.from({ length: template.detailSlots }).map((_, index) => <EmptySlot key={index} wide />)}
        </div>
      </section>
    </article>
  );
}

function LocationTemplate({ template, onPointerDown }) {
  return (
    <article
      className="entity-template entity-template--location"
      data-template-card
      onPointerDown={(event) => onPointerDown(event, template)}
      style={{ '--template-x': template.x, '--template-y': template.y }}
    >
      <section className="entity-template__panel entity-template__panel--refs">
        <h2>Location Reference</h2>
        <div className="entity-template__reference-grid entity-template__reference-grid--location">
          {Array.from({ length: template.referenceSlots }).map((_, index) => <EmptySlot key={index} />)}
        </div>
      </section>

      <section className="entity-template__panel entity-template__panel--bio">
        <h2>Location Notes</h2>
        <div className="entity-template__bio">
          <span>{template.sourceName || 'Location Description'}</span>
        </div>
      </section>

      <section className="entity-template__panel entity-template__panel--wardrobe">
        <h2>Location Looks</h2>
        <div className="entity-template__wardrobe-grid entity-template__wardrobe-grid--location">
          {Array.from({ length: template.detailSlots }).map((_, index) => <EmptySlot key={index} wide />)}
        </div>
      </section>
    </article>
  );
}

function Minimap({ canvas }) {
  const { bounds, height, width } = canvas.minimap;
  const scale = 8.5 / Math.max(width, height, 1);

  return (
    <div className="entity-minimap" data-canvas-ui aria-hidden="true">
      <div
        className="entity-minimap__world"
        style={{
          '--mini-width': width * scale,
          '--mini-height': height * scale,
        }}
      >
        {canvas.templates.map((template) => (
          <span
            className="entity-minimap__item"
            key={template.id}
            style={{
              '--mini-x': (template.x - bounds.minX) * scale,
              '--mini-y': (template.y - bounds.minY) * scale,
              '--mini-w': 51.5 * scale,
              '--mini-h': 24.25 * scale,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export default function EntityCanvasScreen({
  emptyLabel,
  entityType,
  names,
  onBack,
  route,
  title,
}) {
  const canvas = useInfiniteEntityCanvas({ entityType, names, route });
  const Template = entityType === 'characters' ? CharacterTemplate : LocationTemplate;

  return (
    <div className={`screen screen-entity-canvas screen-${entityType}`} data-route={route}>
      <section
        className="entity-canvas-screen"
        onPointerCancel={canvas.finishPointer}
        onPointerDown={canvas.onStagePointerDown}
        onPointerMove={canvas.onStagePointerMove}
        onPointerUp={canvas.finishPointer}
        onWheel={canvas.onWheel}
        ref={canvas.stageRef}
        style={{
          '--canvas-x': canvas.viewport.x,
          '--canvas-y': canvas.viewport.y,
          '--canvas-scale': canvas.viewport.scale,
        }}
      >
        <h1 className="entity-canvas-title" data-anim>{title}</h1>

        <div className="entity-canvas-world">
          {canvas.templates.map((template) => (
            <Template
              key={template.id}
              onPointerDown={canvas.startTemplateDrag}
              template={template}
            />
          ))}
        </div>

        {!canvas.templates.length && <div className="entity-canvas-empty">{emptyLabel}</div>}

        <div className="entity-canvas-actions" data-canvas-ui data-anim>
          <button className="entity-canvas-action" onClick={canvas.addTemplate} type="button">
            <span aria-hidden="true">+</span>
            <span>Template</span>
          </button>
          <button className="entity-canvas-action" onClick={onBack} type="button">
            <span aria-hidden="true">⌂</span>
            <span>Brain</span>
          </button>
        </div>

        {canvas.showMinimap && <Minimap canvas={canvas} />}
      </section>
    </div>
  );
}
