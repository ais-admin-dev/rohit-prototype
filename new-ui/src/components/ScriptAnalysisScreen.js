import { scriptEntityNames } from '@/lib/scriptEntities';

function truncate(value, length = 160) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}...` : text;
}

function sceneSummary(scene) {
  return truncate(
    scene?.visual
    || scene?.description
    || scene?.text
    || scene?.script
    || scene?.lyrics
    || scene?.summary
    || ''
  );
}

function ScriptCat() {
  return (
    <div className="analysis-cat" aria-hidden="true">
      <svg viewBox="0 0 120 92" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="22,40 13,6 48,32" fill="#ef7b41" />
        <polygon points="98,40 107,6 72,32" fill="#ef7b41" />
        <polygon points="25,38 20,15 44,33" fill="#c85f2e" />
        <polygon points="95,38 100,15 76,33" fill="#c85f2e" />
        <path d="M14 46 Q14 78 60 78 Q106 78 106 46 Q106 30 60 30 Q14 30 14 46 Z" fill="#ef7b41" />
        <ellipse cx="60" cy="52" rx="35" ry="20" fill="#f8b58d" />
        <path d="M42 51 q6 -7 12 0" stroke="#272423" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d="M66 51 q6 -7 12 0" stroke="#272423" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d="M55 59 q5 5 10 0" stroke="#272423" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <ellipse cx="38" cy="80" rx="10" ry="7.5" fill="#ef7b41" />
        <ellipse cx="82" cy="80" rx="10" ry="7.5" fill="#ef7b41" />
      </svg>
    </div>
  );
}

export default function ScriptAnalysisScreen({ studio, onEditScript, onNext }) {
  const scriptObj = studio.script || {};
  const wholeScript = scriptObj.raw_text || scriptObj.storyline || scriptObj.summary || '';
  const scriptScenes = Array.isArray(scriptObj.scenes) ? scriptObj.scenes : [];
  const fallbackSections = !scriptScenes.length && wholeScript
    ? wholeScript.split(/\n{2,}/).map((section) => section.trim()).filter(Boolean).slice(0, 14)
    : [];
  const scriptCharacters = scriptEntityNames(studio, 'characters');
  const scriptLocations = scriptEntityNames(studio, 'locations');

  return (
    <div className="screen screen-script-analysis" data-route="/script-analysis">
      <section className="analysis-screen">
        <h1 className="analysis-title" data-anim>SCRIPT ANALYSIS</h1>

        <div className="analysis-speak" data-anim>
          <ScriptCat />
          <div className="analysis-actions">
            <button className="aa-btn" type="button" onClick={onEditScript}>Edit Script</button>
            <button className="aa-btn aa-btn--next" type="button" onClick={onNext}>Next</button>
          </div>
        </div>

        <div className="sa-grid">
          <div className="aa-panel sa-col sa-col--script" data-anim>
            <div className="sa-head"><span>Full Script</span></div>
            <div className="sa-scroll">
              {wholeScript
                ? <div className="sa-script-text">{wholeScript}</div>
                : <div className="sa-empty">Upload or generate a script to see it here</div>}
            </div>
          </div>

          <div className="aa-panel sa-col" data-anim>
            <div className="sa-head">
              <span>Scenes</span>
              <span>{scriptScenes.length || fallbackSections.length || 0}</span>
            </div>
            <div className="sa-scroll">
              {scriptScenes.length ? (
                scriptScenes.map((scene, index) => (
                  <div className="sa-scene" key={index}>
                    <div className="sa-scene__meta">
                      <span>Scene {index + 1}</span>
                      {Number.isFinite(Number(scene.start)) && <span>{Math.round(Number(scene.start))}s</span>}
                    </div>
                    <div className="sa-scene__text">{sceneSummary(scene)}</div>
                  </div>
                ))
              ) : fallbackSections.length ? (
                fallbackSections.map((section, index) => (
                  <div className="sa-scene" key={index}>
                    <div className="sa-scene__meta"><span>Section {index + 1}</span></div>
                    <div className="sa-scene__text">{truncate(section)}</div>
                  </div>
                ))
              ) : (
                <div className="sa-empty">No scenes yet</div>
              )}
            </div>
          </div>

          <div className="aa-panel sa-col" data-anim>
            <div className="sa-head"><span>Extracted</span></div>
            <div className="sa-scroll">
              <div className="sa-group">
                <div className="sa-group__label">Characters</div>
                {scriptCharacters.length
                  ? <div className="sa-chips">{scriptCharacters.map((name) => <span className="sa-chip" key={name}>{name}</span>)}</div>
                  : <div className="sa-empty">None detected</div>}
              </div>
              <div className="sa-group">
                <div className="sa-group__label">Locations</div>
                {scriptLocations.length
                  ? <div className="sa-chips">{scriptLocations.map((name) => <span className="sa-chip" key={name}>{name}</span>)}</div>
                  : <div className="sa-empty">None detected</div>}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
