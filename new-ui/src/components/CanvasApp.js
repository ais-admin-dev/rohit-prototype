'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import AnalysisLyricsPanel from '@/components/AnalysisLyricsPanel';
import BrainHubScreen from '@/components/BrainHubScreen';
import ShotsScreen from '@/components/ShotsScreen';
import AgentCatIcon from '@/components/canvas/AgentCatIcon';
import DashboardScreen from '@/components/DashboardScreen';
import EntityCanvasScreen from '@/components/EntityCanvasScreen';
import MusicPlayer from '@/components/MusicPlayer';
import ScriptAnalysisScreen from '@/components/ScriptAnalysisScreen';
import ScriptUploadScreen from '@/components/ScriptUploadScreen';
import WorkflowStepMenu from '@/components/WorkflowStepMenu';
import { initCanvas } from '@/lib/canvasRouter';
import { buildKnowledgeBase, saveCharacter, generateCharacter, GENERATE_CHARACTER_COST, saveLocation, generateLocation, GENERATE_LOCATION_COST } from '@/lib/backendClient';
import { countTimedWords } from '@/lib/backendClient';
import { scriptEntityNames } from '@/lib/scriptEntities';
import { useStudioBackend } from '@/hooks/useStudioBackend';

/* The full canvas: persistent orb + pills + mascot + all screens.
   GSAP transition engine is initialised against this DOM after mount. */
export default function CanvasApp() {
  const {
    state: studio,
    projectLabel,
    formattedDuration,
    selectAudioFile,
    analyzeTrack,
    selectScriptFile,
    generateScript,
    setAudioDuration,
    selectProject,
    updateCharacters,
    updateLocations,
    updateCredits,
  } = useStudioBackend();
  const backendHandlers = useRef({ selectAudioFile, analyzeTrack });
  const hasAutoOpenedProjectRef = useRef(false);

  useEffect(() => {
    backendHandlers.current = { selectAudioFile, analyzeTrack };
  }, [selectAudioFile, analyzeTrack]);

  // Self-heal the brain hub: the rocket launch warps `.main` and shows a rocket
  // overlay; if a launch is interrupted those inline styles can linger and leave
  // the hub invisible/offset/unclickable. Whenever we land on /brain, strip them.
  // (Lives here so it survives Fast Refresh even if the router module is stale.)
  useEffect(() => {
    const heal = () => {
      const main = document.querySelector('.screen-start .main');
      if (main) { main.style.transform = ''; main.style.opacity = ''; main.style.filter = ''; }
      const rocket = document.getElementById('launch-rocket');
      if (rocket) rocket.style.display = 'none';
    };
    const onRoute = (event) => { if (event.detail?.path === '/brain') requestAnimationFrame(heal); };
    window.addEventListener('canvas:route-change', onRoute);
    if (document.body.dataset.route === '/brain') heal();
    return () => window.removeEventListener('canvas:route-change', onRoute);
  }, []);

  useEffect(() => {
    const cleanup = initCanvas({
      onAudioFileSelected: (file) => backendHandlers.current.selectAudioFile(file),
      onAnalyzeRequested: () => backendHandlers.current.analyzeTrack(),
    });
    return cleanup;
  }, []);

  // Global scroll listener for infinite background pattern parallax.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleScroll = (e) => {
      const target = e.target;
      if (target && target.closest) {
        const screenNode = target.closest('.screen');
        // Update the global background scroll if the scrolling element is the screen layer itself,
        // or its immediate container (like .dashboard-screen, .analysis-screen)
        if (screenNode && (target === screenNode || target.parentElement === screenNode)) {
          const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
          document.documentElement.style.setProperty('--bg-scroll-x', `-${target.scrollLeft / rem}rem`);
          document.documentElement.style.setProperty('--bg-scroll-y', `-${target.scrollTop / rem}rem`);
        }
      }
    };
    // Capture phase so we can catch non-bubbling scroll events on scrollable children.
    window.addEventListener('scroll', handleScroll, true);
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, []);

  const navigateCanvas = useCallback((path) => {
    window.dispatchEvent(new CustomEvent('canvas:navigate', { detail: { path } }));
  }, []);
  const dispatchCanvasTool = useCallback((tool) => {
    window.dispatchEvent(new CustomEvent('entity-canvas:tool', { detail: { tool } }));
  }, []);

  const handleOpenProject = useCallback((project) => {
    const projectId = typeof project === 'string' ? project : project?.id;
    if (!projectId) return;

    const isDemo = Boolean(project?.is_demo || String(projectId).startsWith('demo-'));
    selectProject(projectId, {
      audioName: project?.title,
      audioUrl: project?.audio_url,
      isDemo,
      project,
    });

    // Hand the projectId to the router so it builds /<projectId>/<screen> URLs.
    if (isDemo) delete document.body.dataset.projectId;
    else document.body.dataset.projectId = projectId;

    const analysis = project?.project_state?.analysis || {};
    const hasSavedAnalysis = Boolean(
      project?.has_analysis
      || analysis.summary
      || analysis.genre
      || analysis.mood
      || analysis.bpm
      || analysis.lyrics?.length
    );
    const hasSavedAudio = Boolean(project?.audio_url || project?.has_audio);
    const targetPath = isDemo
      ? '/'
      : hasSavedAnalysis ? '/analysis' : hasSavedAudio ? '/player' : '/';

    hasAutoOpenedProjectRef.current = true;
    window.dispatchEvent(new CustomEvent('canvas:navigate', { detail: { path: targetPath } }));
  }, [selectProject]);

  // Keep the router's projectId (used to build /<projectId>/<screen> URLs) in sync
  // whenever the backend hydrates a project — e.g. from a deep-linked path on load.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (studio.projectId && !studio.projectIsDemo) {
      document.body.dataset.projectId = studio.projectId;
    } else if (studio.projectIsDemo) {
      delete document.body.dataset.projectId;
    }
  }, [studio.projectId, studio.projectIsDemo]);

  useEffect(() => {
    if (hasAutoOpenedProjectRef.current) return;
    if (!studio.projectId || studio.projectIsDemo) return;
    // Only auto-jump from the dashboard. If the user deep-linked / navigated to a
    // specific screen (e.g. /script-analysis), respect it — don't bounce to /analysis.
    if (typeof document !== 'undefined' && document.body.dataset.route !== '/dashboard') return;

    if (studio.analysisStatus === 'ready') {
      hasAutoOpenedProjectRef.current = true;
      window.dispatchEvent(new CustomEvent('canvas:navigate', { detail: { path: '/analysis' } }));
      return;
    }

    if (studio.uploadStatus === 'uploaded' && studio.audioUrl) {
      hasAutoOpenedProjectRef.current = true;
      window.dispatchEvent(new CustomEvent('canvas:navigate', { detail: { path: '/player' } }));
    }
  }, [
    studio.analysisStatus,
    studio.audioUrl,
    studio.projectId,
    studio.projectIsDemo,
    studio.uploadStatus,
  ]);

  const lyrics = useMemo(() => studio.analysis?.lyrics || [], [studio.analysis]);
  const timedWordCount = useMemo(() => countTimedWords(lyrics), [lyrics]);
  const isUploading = studio.uploadStatus === 'uploading';
  const isAnalyzing = studio.analysisStatus === 'analyzing';
  const canAnalyze = Boolean(studio.projectId && studio.audioUrl && !isUploading && !isAnalyzing);
  const hasAudio = studio.uploadStatus === 'uploaded' || Boolean(studio.audioUrl);
  const playerStatus = studio.error
    || (isUploading ? 'Saving audio to the backend...'
      : studio.analysisStatus === 'ready' ? 'Saved analysis loaded. You can review it or analyse again.'
      : studio.uploadStatus === 'uploaded' ? 'Audio saved. Ready for analysis.'
        : studio.uploadStatus === 'local' ? 'Local preview only. Connect a project before analysis.'
          : `${projectLabel} · backend bridge ready`);
  const analysisSummary = studio.analysis?.summary || 'Run analysis to extract the song insights.';
  const analysisMood = studio.analysis?.mood || 'Pending';
  const analysisGenre = studio.analysis?.genre || 'Pending';
  const analysisBpm = studio.analysis?.bpm || '—';
  // Brain becomes the hub once audio analysis or script-derived entity work exists.
  const hasAnalysis = studio.analysisStatus === 'ready'
    || Boolean(studio.analysis && (studio.analysis.summary || studio.analysis.lyrics?.length));
  const isExtractingScript = studio.scriptStatus === 'extracting';
  const isGeneratingScript = studio.scriptStatus === 'generating';
  const scriptBusy = isExtractingScript || isGeneratingScript;
  const hasScript = Boolean(studio.script);
  const hasLyrics = Boolean(studio.analysis?.lyrics?.length);
  const savedCharacters = useMemo(() => (Array.isArray(studio.characters) ? studio.characters : []), [studio.characters]);
  const characterNames = useMemo(() => {
    const scriptNames = scriptEntityNames(studio, 'characters');
    const savedNames = savedCharacters.map((c) => c?.name).filter(Boolean);
    return Array.from(new Set([...scriptNames, ...savedNames]));
  }, [studio, savedCharacters]);
  const savedLocations = useMemo(() => (Array.isArray(studio.locations) ? studio.locations : []), [studio.locations]);
  const locationNames = useMemo(() => {
    const scriptNames = scriptEntityNames(studio, 'locations');
    const savedNames = savedLocations.map((l) => l?.name).filter(Boolean);
    return Array.from(new Set([...scriptNames, ...savedNames]));
  }, [studio, savedLocations]);
  const hasScriptFlow = hasScript || characterNames.length > 0 || locationNames.length > 0;

  // Shots are "ready" once at least one character AND one location have been
  // generated (their canonical lock is in the knowledge base). Otherwise the
  // rocket still launches, but the cat warns first.
  const shotsReady = savedCharacters.some((c) => c?.generated) && savedLocations.some((l) => l?.generated);

  // Automatic, debounced knowledge-base build after character edits. The server
  // route also enforces its own cooldown, so rapid edits never spam the agent.
  const kbTimerRef = useRef(null);
  const scheduleKnowledgeBuild = useCallback(() => {
    if (!studio.projectId || studio.projectIsDemo) return;
    if (kbTimerRef.current) clearTimeout(kbTimerRef.current);
    kbTimerRef.current = setTimeout(() => {
      buildKnowledgeBase(studio.projectId).catch(() => {});
    }, 6000);
  }, [studio.projectId, studio.projectIsDemo]);

  const handleSaveCharacter = useCallback(async (payload) => {
    const res = await saveCharacter({ projectId: studio.projectId, ...payload });
    if (Array.isArray(res?.characters)) updateCharacters(res.characters);
    scheduleKnowledgeBuild();
    return res;
  }, [studio.projectId, scheduleKnowledgeBuild, updateCharacters]);

  // "Generate Character" on a card: purify the linked template into a canonical
  // identity lock + feed the knowledge base. Costs placeholder credits.
  const handleGenerateCharacter = useCallback(async (characterName) => {
    if (!studio.projectId || studio.projectIsDemo) {
      throw new Error('Open a saved project to generate characters.');
    }
    const res = await generateCharacter({ projectId: studio.projectId, characterName });
    if (Array.isArray(res?.characters)) updateCharacters(res.characters);
    if (Number.isFinite(res?.credits)) updateCredits(res.credits);
    return res;
  }, [studio.projectId, studio.projectIsDemo, updateCharacters, updateCredits]);

  const handleSaveLocation = useCallback(async (payload) => {
    const res = await saveLocation({ projectId: studio.projectId, ...payload });
    if (Array.isArray(res?.locations)) updateLocations(res.locations);
    scheduleKnowledgeBuild();
    return res;
  }, [studio.projectId, scheduleKnowledgeBuild, updateLocations]);

  const handleGenerateLocation = useCallback(async (locationName) => {
    if (!studio.projectId || studio.projectIsDemo) {
      throw new Error('Open a saved project to generate locations.');
    }
    const res = await generateLocation({ projectId: studio.projectId, locationName });
    if (Array.isArray(res?.locations)) updateLocations(res.locations);
    if (Number.isFinite(res?.credits)) updateCredits(res.credits);
    return res;
  }, [studio.projectId, studio.projectIsDemo, updateLocations, updateCredits]);

  const goToScriptAnalysis = useCallback(() => navigateCanvas('/script-analysis'), [navigateCanvas]);
  const handleScriptFile = useCallback((file) => selectScriptFile(file), [selectScriptFile]);
  const handleGenerateScript = useCallback(() => generateScript(), [generateScript]);

  // Tell the router the brain is populated so the orb stops being the upload CTA.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (hasAnalysis || hasScriptFlow) document.body.dataset.brainReady = '1';
    else delete document.body.dataset.brainReady;
  }, [hasAnalysis, hasScriptFlow]);

  return (
    <>
      <div id="infinite-bg" className="infinite-bg" aria-hidden="true" />

      <WorkflowStepMenu studio={studio} />

      {/* ── Tools pill (middle-left) ── */}
      <div className="pill pill-tools">
        <button className="tool-btn" aria-label="Undo" onClick={() => dispatchCanvasTool('undo')} type="button">
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 14 4 9l5-5" /><path d="M4 9h9.5a5.5 5.5 0 0 1 0 11H11" />
          </svg>
        </button>
        <button className="tool-btn" aria-label="Redo" onClick={() => dispatchCanvasTool('redo')} type="button">
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M13 14l5-5-5-5" /><path d="M18 9H8.5a5.5 5.5 0 0 0 0 11H11" />
          </svg>
        </button>
        <button className="tool-btn" aria-label="Fit view" onClick={() => dispatchCanvasTool('fit')} type="button">
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 8V3h5M14 3h5v5M19 14v5h-5M8 19H3v-5" />
          </svg>
        </button>
        <button className="tool-btn" aria-label="Rearrange canvas" onClick={() => dispatchCanvasTool('rearrange')} type="button">
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 5h5v5H4zM13 5h5v5h-5zM4 14h5v3H4zM13 14h5v3h-5z" /><path d="M9 7.5h4M9 15.5h4" />
          </svg>
        </button>
        <button className="tool-btn" aria-label="Toggle minimap" onClick={() => dispatchCanvasTool('minimap')} type="button">
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75">
            <circle cx="13.5" cy="9.5" r="5.5" /><circle cx="8.5" cy="13.5" r="4" />
          </svg>
        </button>
        <button className="tool-btn" aria-label="Zoom in" onClick={() => dispatchCanvasTool('zoom-in')} type="button">
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <circle cx="10" cy="10" r="6.5" /><path d="M15 15L19.5 19.5M10 7v6M7 10h6" />
          </svg>
        </button>
        <button className="tool-btn" aria-label="Zoom out" onClick={() => dispatchCanvasTool('zoom-out')} type="button">
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <circle cx="10" cy="10" r="6.5" /><path d="M15 15L19.5 19.5M7 10h6" />
          </svg>
        </button>
      </div>

      {/* ── Shared orb ── */}
      <div id="orb-stage">
        <div className="orb" id="orb">
          <button className="orb-btn" aria-label="Click the orb to start">
            <span className="orb-glow" />
            <video className="orb-video" src="/brain_loop_alpha.webm" autoPlay loop muted playsInline />
          </button>
        </div>
      </div>

      {/* ── Launch rocket overlay (cat boards the rocket → warp to shots) ── */}
      <div id="launch-rocket" className="launch-rocket" aria-hidden="true">
        <div className="launch-rocket__craft">
          <img src="/rocket.png" alt="" className="launch-rocket__img" />
          <span className="launch-rocket__cat"><AgentCatIcon /></span>
          <span className="launch-rocket__flame" aria-hidden="true" />
        </div>
      </div>

      {/* ── Project Dashboard screen ── */}
      <main className="screen screen-dashboard is-active" data-route="/dashboard">
        <DashboardScreen onOpenProject={handleOpenProject} />
      </main>

      <BrainHubScreen
        hasAnalysis={hasAnalysis}
        hasScript={hasScriptFlow}
        shotsReady={shotsReady}
        onNavigate={navigateCanvas}
      />

      {/* ── Audio Upload screen ── */}
      <div className="screen screen-audio" data-route="/audio">
        <section className="audio-screen">
          <h1 className="screen-label">AUDIO UPLOAD</h1>
          <div className="upload-card" id="cat-card">
            <span className="card-ear card-ear--l" id="cat-ear-l" />
            <span className="card-ear card-ear--r" id="cat-ear-r" />
            <span className="card-glasses" id="cat-glasses">
              <svg viewBox="0 0 26 10" fill="#0c0a09" shapeRendering="crispEdges" aria-hidden="true">
                <rect x="0" y="1" width="26" height="1" />
                <rect x="0" y="2" width="11" height="6" />
                <rect x="15" y="2" width="11" height="6" />
                <rect x="11" y="3" width="4" height="2" />
              </svg>
            </span>
            <label className={`dropzone${isUploading ? ' is-busy' : ''}${hasAudio && !isUploading ? ' is-filled' : ''}`} id="cat-mouth">
              <span className="dropzone-text" id="cat-mouth-text">
                {isUploading
                  ? 'UPLOADING AUDIO TO BACKEND'
                  : hasAudio
                    ? (studio.fileName || 'AUDIO UPLOADED')
                    : 'DROP YOUR AUDIO FILE HERE OR BROWSE'}
              </span>
              <span className={`dropzone-hint${studio.error ? ' is-error' : ''}`}>
                {studio.error
                  ? studio.error
                  : isUploading
                    ? projectLabel
                    : hasAudio
                      ? 'Audio uploaded · drop a new file to replace'
                      : projectLabel}
              </span>
              <input className="dropzone-input" type="file" accept="audio/*" aria-label="Upload audio file" disabled={isUploading} />
            </label>
            <span className="card-foot card-foot--l" id="cat-paw-l" />
            <span className="card-foot card-foot--r" id="cat-paw-r" />
          </div>

          <div className="particle-stream" aria-hidden="true">
            <div className="particle-stream__flow" />
          </div>

          <div className="orb-slot orb-slot--audio" data-orb-slot />
        </section>
      </div>

      <ScriptAnalysisScreen
        onEditScript={() => navigateCanvas('/script')}
        onNext={() => navigateCanvas('/brain')}
        studio={studio}
      />

      <ScriptUploadScreen
        hasLyrics={hasLyrics}
        hasScript={hasScript}
        isExtractingScript={isExtractingScript}
        isGeneratingScript={isGeneratingScript}
        onAnalyzeScript={goToScriptAnalysis}
        onGenerateScript={handleGenerateScript}
        onNext={goToScriptAnalysis}
        onScriptFile={handleScriptFile}
        projectLabel={projectLabel}
        scriptBusy={scriptBusy}
        studio={studio}
      />

      <EntityCanvasScreen
        emptyLabel="No character templates yet"
        entities={savedCharacters}
        entityType="characters"
        names={characterNames}
        onBack={() => navigateCanvas('/brain')}
        onSaveEntity={handleSaveCharacter}
        onGenerateEntity={handleGenerateCharacter}
        credits={studio.credits}
        generateCost={GENERATE_CHARACTER_COST}
        projectId={studio.projectId}
        route="/characters"
        title="CHARACTER BRAIN DUMP"
      />

      <EntityCanvasScreen
        emptyLabel="No location templates yet"
        entities={savedLocations}
        entityType="locations"
        names={locationNames}
        onBack={() => navigateCanvas('/brain')}
        onSaveEntity={handleSaveLocation}
        onGenerateEntity={handleGenerateLocation}
        credits={studio.credits}
        generateCost={GENERATE_LOCATION_COST}
        projectId={studio.projectId}
        route="/locations"
        title="LOCATION BRAIN DUMP"
      />

      <ShotsScreen
        scenes={studio.script?.scenes || []}
        shotList={studio.shotList || []}
        projectId={studio.projectId}
        onBack={() => navigateCanvas('/')}
      />

      {/* ── Audio Player screen (pre-analyse) ── */}
      <div className="screen screen-player" data-route="/player">
        <section className="player-screen">
          <h1 className="analysis-title" data-anim>AUDIO ANALYSIS</h1>

          <div className="player-cat" data-anim aria-hidden="true">
            <svg viewBox="0 0 120 64" fill="none" xmlns="http://www.w3.org/2000/svg">
              <polygon points="34,26 28,4 52,24" fill="#ef7b41" />
              <polygon points="86,26 92,4 68,24" fill="#ef7b41" />
              <path d="M22 38 Q22 20 60 20 Q98 20 98 38 Q98 50 60 50 Q22 50 22 38 Z" fill="#ef7b41" />
              <ellipse cx="50" cy="33" rx="9" ry="11" fill="#fff" />
              <ellipse cx="70" cy="33" rx="9" ry="11" fill="#fff" />
              <circle cx="50" cy="31" r="4" fill="#272423" />
              <circle cx="70" cy="31" r="4" fill="#272423" />
              <ellipse cx="40" cy="54" rx="9" ry="6" fill="#ef7b41" />
              <ellipse cx="80" cy="54" rx="9" ry="6" fill="#ef7b41" />
            </svg>
          </div>

          <div className="player-panel" data-anim>
            <div className="player-filename">{studio.fileName || 'NO TRACK SELECTED'}</div>
            <MusicPlayer
              artworkUrl={studio.artworkUrl}
              canAnalyze={canAnalyze}
              isAnalyzing={isAnalyzing}
              onDurationChange={setAudioDuration}
              src={studio.previewUrl || studio.audioUrl}
              status={playerStatus}
              statusIsError={Boolean(studio.error)}
              title={studio.fileName}
            />
          </div>

          <div className="particle-stream" aria-hidden="true">
            <div className="particle-stream__flow" />
          </div>
          <div className="orb-slot orb-slot--audio" data-orb-slot />
        </section>
      </div>

      {/* ── Audio Analysis screen (results) ── */}
      <div className="screen screen-analysis" data-route="/analysis">
        <section className="analysis-screen">
          <h1 className="analysis-title" data-anim>AUDIO ANALYSIS</h1>

          <div className="analysis-speak" data-anim>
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
            <div className="analysis-actions">
              <button className="aa-btn" type="button" onClick={() => navigateCanvas('/audio')}>Upload New</button>
              <button className="aa-btn" type="button" onClick={() => navigateCanvas('/player')}>Analyse Again</button>
              <button className="aa-btn aa-btn--next" type="button" onClick={() => navigateCanvas('/script')}>Next</button>
            </div>
          </div>

          <div className="analysis-grid">
            <div className="aa-panel aa-lyrics" data-anim>
              <AnalysisLyricsPanel lyrics={lyrics} timedWordCount={timedWordCount} />
            </div>
            <div className="aa-col">
              <div className="aa-panel aa-stats" data-anim>
                <div className="aa-stat"><span className="aa-stat-label">BPM</span><span className="aa-stat-value">{analysisBpm}</span></div>
                <div className="aa-stat"><span className="aa-stat-label">Duration</span><span className="aa-stat-value">{formattedDuration}</span></div>
                <div className="aa-stat"><span className="aa-stat-label">Lyrics</span><span className="aa-stat-value">{lyrics.length || 0} lines</span></div>
                <div className="aa-stat"><span className="aa-stat-label">Genre</span><span className="aa-stat-value">{analysisGenre}</span></div>
              </div>
              <div className="aa-panel aa-insights" data-anim>
                <div className="aa-insights-title">Song Insights</div>
                <p className="aa-theme">{analysisMood}</p>
                <p className="aa-insights-body">{analysisSummary}</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ── Fox mascot (bottom-right) ── */}
      <div className="mascot" aria-hidden="true">
        <svg viewBox="0 0 80 68" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="8,42 3,12 28,34" fill="#ef7b41" />
          <polygon points="10,41 6,17 26,34" fill="#c85f2e" />
          <polygon points="60,42 65,12 40,34" fill="#ef7b41" />
          <polygon points="58,41 62,17 42,34" fill="#c85f2e" />
          <ellipse cx="34" cy="56" rx="31" ry="30" fill="#ef7b41" />
          <ellipse cx="34" cy="60" rx="21" ry="20" fill="#f8b58d" />
          <ellipse cx="22" cy="50" rx="4" ry="4" fill="#272423" />
          <ellipse cx="46" cy="50" rx="4" ry="4" fill="#272423" />
          <circle cx="23.5" cy="48.5" r="1.3" fill="white" />
          <circle cx="47.5" cy="48.5" r="1.3" fill="white" />
          <ellipse cx="34" cy="61" rx="2.5" ry="1.8" fill="#7e3519" />
          <path d="M30.5 64.5 Q34 67.5 37.5 64.5" stroke="#7e3519" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </svg>
      </div>
    </>
  );
}
