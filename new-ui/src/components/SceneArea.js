'use client';

import { stop } from '@/components/canvas/entityConfig';
import ShotCard from '@/components/ShotCard';

function formatTime(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

// A pre-placed scene board: a labelled area holding the scene's shot frames, with
// an editable scene duration (cascades to later scenes) and a start timecode.
export default function SceneArea({
  area,
  frameArea = area,
  onPointerDown,
  onDurationChange,
  onShotSelect,
  onShotUpdate,
  savingShotId,
  selectedShotId,
  timeline,
}) {
  const count = Math.max(area.shots.length, area.minShots);
  const cells = [...area.shots];
  while (cells.length < count) cells.push(null);
  const hasSelectedShot = area.shots.some((shot) => shot?.id === selectedShotId);
  const selectShot = (shotId, event) => {
    onShotSelect?.(shotId);
    if (event?.type === 'pointerdown') onPointerDown(event, area);
  };

  return (
    <article
      className={`scene-area${hasSelectedShot ? ' has-selected-shot' : ''}`}
      data-scene-area
      onPointerDown={(event) => onPointerDown(event, area)}
      style={{ '--area-x': frameArea.x, '--area-y': frameArea.y, '--area-w': frameArea.w }}
    >
      <header className="scene-area__header">
        <span className="scene-area__title">{area.title}</span>
        <span className="scene-area__time" title="Start time">{formatTime(area.start)}</span>
        <label className="scene-area__dur" onPointerDown={stop} title="Scene duration (seconds)">
          <input
            className="scene-area__dur-input"
            type="number"
            min="0"
            step="0.5"
            value={area.duration}
            onChange={(event) => onDurationChange?.(area.id, event.target.value)}
          />
          <span className="scene-area__dur-unit">s</span>
        </label>
        {area.summary && <span className="scene-area__summary">{area.summary}</span>}
        <span className="scene-area__count">{area.shots.length} shot{area.shots.length === 1 ? '' : 's'}</span>
      </header>

      <div className="scene-area__grid">
        {cells.map((shot, i) => {
          const selected = Boolean(shot?.id && shot.id === selectedShotId);
          return (
            <ShotCard
              key={shot?.id || `empty-${i}`}
              shot={shot}
              index={i}
              selected={selected}
              onSelect={selectShot}
              onUpdate={onShotUpdate}
              saving={savingShotId === shot?.id}
              timeline={selected ? timeline : null}
            />
          );
        })}
      </div>
    </article>
  );
}
