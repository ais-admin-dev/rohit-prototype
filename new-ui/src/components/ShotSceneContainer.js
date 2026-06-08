'use client';

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export default function ShotSceneContainer({ areas = [], container, children }) {
  if (!container) return null;
  const slots = areas.map((area) => ({
    id: area.id,
    title: area.title,
    duration: area.duration,
    shotCount: area.shots?.length || 0,
    x: area.x - container.x - 1,
    y: area.y - container.y - 2.4,
    w: area.w + 2,
    h: area.h + 3.4,
  }));

  return (
    <section
      className="shot-scene-container"
      data-shot-scene-container
      style={{
        '--container-x': container.x,
        '--container-y': container.y,
        '--container-w': container.w,
        '--container-h': container.h,
      }}
    >
      <div className="shot-scene-container__chrome" aria-hidden="true" />
      <header className="shot-scene-container__header">
        <div className="shot-scene-container__title">
          <span>Production Board</span>
          <strong>Scene Containers</strong>
        </div>
        <div className="shot-scene-container__meta">
          <span>{String(container.sceneCount).padStart(2, '0')} scenes</span>
          <span>{String(container.shotCount).padStart(2, '0')} shots</span>
          <span>{formatDuration(container.duration)}</span>
        </div>
      </header>
      <div className="shot-scene-container__slots" aria-hidden="true">
        {slots.map((slot) => (
          <div
            className="shot-scene-container__slot"
            key={slot.id}
            style={{
              '--slot-x': slot.x,
              '--slot-y': slot.y,
              '--slot-w': slot.w,
              '--slot-h': slot.h,
            }}
          >
            <span className="shot-scene-container__slot-label">{slot.title}</span>
            <span className="shot-scene-container__slot-meta">
              {String(slot.shotCount).padStart(2, '0')} shots · {formatDuration(slot.duration)}
            </span>
          </div>
        ))}
      </div>
      <div className="shot-scene-container__body">
        {children}
      </div>
    </section>
  );
}
