'use client';

import { useState } from 'react';
import { useShotsCanvas } from '@/hooks/useShotsCanvas';
import SceneArea from '@/components/SceneArea';
import ShotSceneContainer from '@/components/ShotSceneContainer';
import ShotTimeline from '@/components/ShotTimeline';
import ShotPlanGate from '@/components/ShotPlanGate';
import { saveShotPlan } from '@/lib/shotPlanClient';

// Infinite shots canvas: one pre-placed board per scene, stacked in order. Boards
// are draggable; their positions persist per project. Destination of the rocket launch.
export default function ShotsScreen({
  scenes = [],
  shotList = [],
  projectId,
  projectState,
  shotListMeta,
  onBack,
  onBuildKnowledgeBase,
  onShotPlanSaved,
}) {
  const [gateOpen, setGateOpen] = useState(false);
  const [savingShotId, setSavingShotId] = useState('');
  const canvas = useShotsCanvas({ scenes, shotList, projectId, route: '/shots' });
  const needsShotPlan = Boolean(scenes.length && !shotList.length);
  const timeline = canvas.selectedShotId ? (
    <ShotTimeline areas={canvas.areas} onDurationsChange={canvas.setSceneDurations} />
  ) : null;

  const updateShot = async (shotId, patch) => {
    if (!shotId || !projectId) return;
    const nextShotList = (Array.isArray(shotList) ? shotList : []).map((shot, index) => {
      const key = shot?.id || `shot-${index}`;
      return key === shotId ? { ...shot, ...patch } : shot;
    });
    setSavingShotId(shotId);
    try {
      const data = await saveShotPlan({
        projectId,
        shots: nextShotList,
        source: shotListMeta?.source || 'canvas-edit',
        coverage_notes: shotListMeta?.coverage_notes || 'Shot plan edited on the new UI canvas.',
      });
      onShotPlanSaved?.({ shotList: data.shot_list || [], shotListMeta: data.shot_list_meta || null });
    } finally {
      setSavingShotId('');
    }
  };

  return (
    <div className="screen screen-shots" data-route="/shots">
      <section
        className="entity-canvas-screen shots-canvas"
        ref={canvas.stageRef}
        onPointerDown={canvas.onStagePointerDown}
        onPointerMove={canvas.onStagePointerMove}
        onPointerUp={canvas.finishPointer}
        onPointerCancel={canvas.finishPointer}
        style={{ '--canvas-x': canvas.viewport.x, '--canvas-y': canvas.viewport.y, '--canvas-scale': canvas.viewport.scale }}
      >
        <h1 className="entity-canvas-title" data-anim>SHOTS</h1>

        <ShotPlanGate
          open={needsShotPlan || gateOpen}
          projectId={projectId}
          projectState={projectState}
          onBack={onBack}
          onBuildKnowledgeBase={onBuildKnowledgeBase}
          onSaved={(payload) => {
            setGateOpen(false);
            onShotPlanSaved?.(payload);
          }}
        />

        <div className="shots-world entity-canvas-world">
          <ShotSceneContainer areas={canvas.areas} container={canvas.sceneContainer}>
            {canvas.areas.map((area) => {
              const frameArea = canvas.sceneContainer
                ? { ...area, x: area.x - canvas.sceneContainer.x, y: area.y - canvas.sceneContainer.y }
                : area;
              return (
                <SceneArea
                  key={area.id}
                  area={area}
                  frameArea={frameArea}
                  onPointerDown={canvas.startAreaDrag}
                  onDurationChange={canvas.setDuration}
                  onShotSelect={canvas.selectShot}
                  onShotUpdate={updateShot}
                  savingShotId={savingShotId}
                  selectedShotId={canvas.selectedShotId}
                  timeline={timeline}
                />
              );
            })}
          </ShotSceneContainer>
        </div>

        {!canvas.areas.length && (
          <div className="shots-empty" data-anim>
            <span className="shots-empty__badge" aria-hidden="true">🎬</span>
            <p className="shots-empty__title">No scenes yet</p>
            <p className="shots-empty__sub">Generate a script and the scene boards will lay out here.</p>
          </div>
        )}

        <div className="entity-canvas-actions" data-canvas-ui data-anim>
          <button className="entity-canvas-action" onClick={() => setGateOpen(true)} type="button">
            <span aria-hidden="true">+</span>
            <span>Shot Plan</span>
          </button>
          <button className="entity-canvas-action" onClick={canvas.addScene} type="button">
            <span aria-hidden="true">+</span>
            <span>Scene Template</span>
          </button>
          <button className="entity-canvas-action" onClick={onBack} type="button">
            <span aria-hidden="true">⌂</span>
            <span>Brain</span>
          </button>
        </div>
      </section>
    </div>
  );
}
