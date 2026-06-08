'use client';

// A single shot — its own component, grouped inside a scene board. Holds the
// frame (generated image or placeholder), its number/title, and its duration.
// First-class so it can grow its own actions later (generate, edit, preview).
export default function ShotCard({ shot, index, selected = false, onSelect, timeline }) {
  const title = shot?.n || `Shot ${index + 1}`;
  const shotNumber = String(index + 1).padStart(2, '0');
  const hasImage = Boolean(shot?.image_url);
  const className = `shot-card scene-shot${selected ? ' is-selected' : ''}${shot ? '' : ' is-empty'}`;

  const select = (event) => {
    if (!shot) return;
    event.stopPropagation();
    onSelect?.(shot.id, event);
  };

  const onKeyDown = (event) => {
    if (!shot || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect?.(shot.id, event);
  };

  return (
    <article
      aria-label={shot ? `${title} shot` : undefined}
      className={className}
      data-shot-card
      onKeyDown={onKeyDown}
      onPointerDown={select}
      role={shot ? 'group' : undefined}
      tabIndex={shot ? 0 : -1}
      title={shot?.p || title}
    >
      <div className="scene-shot__chrome" aria-hidden="true">
        <span>Shot {shotNumber}</span>
        <span>{hasImage ? 'Frame' : 'Preview'}</span>
      </div>
      <div className="scene-shot__frame">
        {hasImage ? (
          <img className="scene-shot__img" src={shot.image_url} alt="" loading="lazy" decoding="async" />
        ) : (
          <div className="scene-shot__placeholder">
            <span className="scene-shot__num">{title}</span>
            {shot?.p && <span className="scene-shot__copy">{shot.p}</span>}
          </div>
        )}
      </div>
      {shot?.duration > 0 && <span className="scene-shot__dur">{shot.duration}s</span>}
      {selected && timeline}
    </article>
  );
}
