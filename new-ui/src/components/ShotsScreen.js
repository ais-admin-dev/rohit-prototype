'use client';

import { useRef, useState } from 'react';

// Minimal pannable infinite canvas — the destination of the rocket launch.
// Shot/scene nodes will be built on top of this later.
export default function ShotsScreen({ onBack }) {
  const [view, setView] = useState({ x: 0, y: 0 });
  const panRef = useRef(null);

  const onPointerDown = (event) => {
    if (event.button !== 0 || event.target.closest?.('[data-canvas-ui]')) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    panRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, view };
  };
  const onPointerMove = (event) => {
    const pan = panRef.current;
    if (!pan || pan.id !== event.pointerId) return;
    const rem = 16;
    setView({ x: pan.view.x + (event.clientX - pan.x) / rem, y: pan.view.y + (event.clientY - pan.y) / rem });
  };
  const onPointerUp = (event) => { if (panRef.current?.id === event.pointerId) panRef.current = null; };
  const onWheel = (event) => {
    event.preventDefault();
    const rem = 16;
    setView((v) => ({ x: v.x - event.deltaX / rem, y: v.y - event.deltaY / rem }));
  };

  return (
    <div className="screen screen-shots" data-route="/shots">
      <section
        className="entity-canvas-screen shots-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        style={{ '--canvas-x': view.x, '--canvas-y': view.y, '--canvas-scale': 1 }}
      >
        <h1 className="entity-canvas-title" data-anim>SHOTS</h1>

        <div className="shots-empty" data-anim>
          <span className="shots-empty__badge" aria-hidden="true">🚀</span>
          <p className="shots-empty__title">Shot planning canvas</p>
          <p className="shots-empty__sub">Your scenes and shots will live here.</p>
        </div>

        <div className="entity-canvas-actions" data-canvas-ui data-anim>
          <button className="entity-canvas-action" onClick={onBack} type="button">
            <span aria-hidden="true">⌂</span>
            <span>Brain</span>
          </button>
        </div>
      </section>
    </div>
  );
}
