import { useEffect, useRef } from 'react';
import { ViewerEngine } from '../lib/ViewerEngine';
import type { HotspotDefinition, ModelSummary } from '../lib/ViewerEngine';
import type { ViewerAppearance } from '../types';

interface ViewerCanvasProps {
  appearance: ViewerAppearance;
  modelUrl: string;
  modelName: string;
  onEngine: (engine: ViewerEngine | null) => void;
  onProgress: (percent: number) => void;
  onLoaded: (summary: ModelSummary) => void;
  onError: (message: string) => void;
  onHotspot: (hotspot: HotspotDefinition) => void;
}

/**
 * Mounts the imperative Three.js engine once and forwards prop changes to it.
 * Keeping the engine outside React state avoids re-rendering the scene graph
 * on every slider move.
 */
export default function ViewerCanvas(props: ViewerCanvasProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ViewerEngine | null>(null);
  const latest = useRef(props);
  latest.current = props;

  const { appearance, modelUrl, modelName, onEngine } = props;

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new ViewerEngine(containerRef.current, latest.current.appearance, {
      onProgress: (percent) => latest.current.onProgress(percent),
      onLoaded: (summary) => latest.current.onLoaded(summary),
      onError: (message) => latest.current.onError(message),
      onHotspotClick: (hotspot) => latest.current.onHotspot(hotspot),
    });
    engineRef.current = engine;
    onEngine(engine);

    return () => {
      onEngine(null);
      engineRef.current = null;
      engine.dispose();
    };
  }, [onEngine]);

  useEffect(() => {
    engineRef.current?.update(appearance);
  }, [appearance]);

  useEffect(() => {
    void engineRef.current?.loadModel(modelUrl, modelName);
  }, [modelUrl, modelName]);

  return <div className="viewport-canvas" ref={containerRef} />;
}
