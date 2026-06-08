'use client';

import { useRef, useState } from 'react';
import AgentCatIcon from '@/components/canvas/AgentCatIcon';
import { generateShotPlan, parseShotPlanText, saveShotPlan } from '@/lib/shotPlanClient';

export default function ShotPlanGate({
  open,
  projectId,
  projectState,
  onBack,
  onBuildKnowledgeBase,
  onSaved,
}) {
  const fileRef = useRef(null);
  const [manualText, setManualText] = useState('');
  const [shots, setShots] = useState([]);
  const [source, setSource] = useState('');
  const [coverageNotes, setCoverageNotes] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState('');

  if (!open) return null;

  const loadShots = (value, nextSource) => {
    const parsed = parseShotPlanText(value);
    if (!parsed.length) {
      setStatus('No shots found');
      return;
    }
    setShots(parsed);
    setSource(nextSource);
    setCoverageNotes(`${parsed.length} user-supplied shots are ready as a draft.`);
    setStatus(`${parsed.length} shots loaded`);
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (/pdf/i.test(file.type) || /\.pdf$/i.test(file.name || '')) {
        setStatus('PDF parsing is coming next. Use JSON, TXT, or paste for now.');
        return;
      }
      loadShots(await file.text(), 'upload');
    } catch (error) {
      setStatus(error.message || 'File could not be read');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleGenerate = async () => {
    if (!projectId) {
      setStatus('Open a saved project first');
      return;
    }
    setBusy('generate');
    setStatus('Building context');
    try {
      const kb = await onBuildKnowledgeBase?.();
      const planningState = {
        ...(projectState || {}),
        ...(kb ? { knowledge_base: kb } : {}),
      };
      setStatus('Generating shot plan');
      const data = await generateShotPlan(planningState);
      const generated = data.shots || data.shot_list || [];
      if (!generated.length) throw new Error('No shots were generated');
      setShots(generated);
      setSource('ai');
      setCoverageNotes(data.coverage_notes || 'Shot plan generated from the project context.');
      setStatus(`${generated.length} shots generated`);
    } catch (error) {
      setStatus(error.message || 'Shot plan generation failed');
    } finally {
      setBusy('');
    }
  };

  const handleSave = async () => {
    const currentShots = shots.length ? shots : parseShotPlanText(manualText);
    if (!currentShots.length) {
      setStatus('Load, paste, or generate shots first');
      return;
    }
    setBusy('save');
    setStatus('Saving draft');
    try {
      const data = await saveShotPlan({
        projectId,
        shots: currentShots,
        source: source || 'manual',
        coverage_notes: coverageNotes,
      });
      onSaved?.({ shotList: data.shot_list || [], shotListMeta: data.shot_list_meta || null });
      setStatus('Draft saved');
    } catch (error) {
      setStatus(error.message || 'Shot plan save failed');
    } finally {
      setBusy('');
    }
  };

  return (
    <aside className="shot-plan-gate" data-canvas-ui role="dialog" aria-label="Create shot plan">
      <div className="shot-plan-gate__cat" aria-hidden="true"><AgentCatIcon /></div>
      <div className="shot-plan-gate__panel">
        <header className="shot-plan-gate__head">
          <span>Shot Plan</span>
          <span>{shots.length ? `${shots.length} shots` : 'Draft required'}</span>
        </header>

        <div className="shot-plan-gate__actions">
          <button type="button" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>Upload</button>
          <button type="button" disabled={Boolean(busy)} onClick={() => loadShots(manualText, 'manual')}>Preview Paste</button>
          <button type="button" disabled={Boolean(busy)} onClick={handleGenerate}>
            {busy === 'generate' ? 'Generating' : 'Generate'}
          </button>
        </div>

        <input
          ref={fileRef}
          className="shot-plan-gate__file"
          type="file"
          accept=".json,.txt,.pdf,application/json,text/plain,application/pdf"
          onChange={handleFile}
        />

        <textarea
          className="shot-plan-gate__paste"
          value={manualText}
          placeholder="Paste shot list text or JSON"
          onChange={(event) => setManualText(event.target.value)}
        />

        <div className="shot-plan-gate__preview">
          {shots.length ? shots.slice(0, 4).map((shot, index) => (
            <span key={shot.id || shot.n || index}>{shot.n || shot.title || `Shot ${index + 1}`}</span>
          )) : <span>No draft loaded yet</span>}
        </div>

        {status && <div className="shot-plan-gate__status">{status}</div>}

        <footer className="shot-plan-gate__foot">
          <button type="button" disabled={Boolean(busy)} onClick={onBack}>Brain</button>
          <button type="button" disabled={Boolean(busy)} onClick={handleSave}>
            {busy === 'save' ? 'Saving' : 'Use Draft'}
          </button>
        </footer>
      </div>
    </aside>
  );
}
