import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ControlPanel from './components/ControlPanel';
import UploadPanel from './components/UploadPanel';
import ViewerCanvas from './components/ViewerCanvas';
import { fetchHealth, fetchLatestSettings, listModels, saveSettings, uploadModel } from './lib/api';
import type { HotspotDefinition, ModelSummary } from './lib/ViewerEngine';
import type { ViewerEngine } from './lib/ViewerEngine';
import { DEFAULT_APPEARANCE } from './types';
import type { ModelRecord, ViewerAppearance } from './types';

const SAMPLES = [
  { label: 'Damaged Helmet', url: '/models/DamagedHelmet.glb' },
  { label: 'Avocado', url: '/models/Avocado.glb' },
];

interface Toast {
  message: string;
  tone: 'info' | 'error';
}

export default function App(): JSX.Element {
  const [appearance, setAppearance] = useState<ViewerAppearance>(DEFAULT_APPEARANCE);
  const [modelUrl, setModelUrl] = useState(SAMPLES[0].url);
  const [modelName, setModelName] = useState(SAMPLES[0].label);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [summary, setSummary] = useState<ModelSummary | null>(null);
  const [hotspot, setHotspot] = useState<HotspotDefinition | null>(null);
  const [models, setModels] = useState<ModelRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [health, setHealth] = useState<{ status: string; db: string } | null>(null);
  const engineRef = useRef<ViewerEngine | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    setToast({ message, tone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const handleEngine = useCallback((engine: ViewerEngine | null) => {
    engineRef.current = engine;
  }, []);

  const patchAppearance = useCallback((patch: Partial<ViewerAppearance>) => {
    setAppearance((current) => ({ ...current, ...patch }));
  }, []);

  // On first load: restore the newest settings document and list uploads.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const [saved, uploaded] = await Promise.all([fetchLatestSettings(), listModels()]);
        if (cancelled) return;
        setModels(uploaded);
        if (saved) {
          setAppearance({
            backgroundColor: saved.backgroundColor,
            wireframe: saved.wireframe,
            autoRotate: saved.autoRotate,
            environment: saved.environment,
            materialPreset: saved.materialPreset,
            materialColor: saved.materialColor,
            metalness: saved.metalness,
            roughness: saved.roughness,
            hotspots: saved.hotspots,
          });
          setSavedAt(saved.createdAt);
          showToast('Restored your saved viewer settings from MongoDB');
        }
      } catch (error) {
        if (!cancelled) showToast(error instanceof Error ? error.message : 'Could not reach the API', 'error');
      }

      try {
        const status = await fetchHealth();
        if (!cancelled) setHealth(status);
      } catch {
        if (!cancelled) setHealth(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // A new model URL means a fresh load cycle: show the overlay until the
  // engine reports the model is in the scene.
  useEffect(() => {
    setLoading(true);
    setProgress(0);
    setHotspot(null);
  }, [modelUrl]);

  const handleProgress = useCallback((percent: number) => {
    setProgress(percent);
  }, []);

  const handleLoaded = useCallback((info: ModelSummary) => {
    setSummary(info);
    setLoading(false);
    setProgress(100);
  }, []);

  const handleError = useCallback(
    (message: string) => {
      setLoading(false);
      showToast(message, 'error');
    },
    [showToast],
  );

  const handleSave = useCallback(async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await saveSettings(appearance);
      setSavedAt(saved.createdAt);
      showToast('Viewer settings saved to MongoDB');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save settings';
      setSaveError(message);
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  }, [appearance, showToast]);

  const handleUpload = useCallback(
    async (file: File) => {
      setUploadError(null);
      setUploading(true);
      setUploadProgress(0);
      try {
        const record = await uploadModel(file, setUploadProgress);
        setModels((current) => [record, ...current]);
        setModelUrl(record.url);
        setModelName(record.name);
        showToast(`${record.name} uploaded and loaded`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Upload failed';
        setUploadError(message);
        showToast(message, 'error');
      } finally {
        setUploading(false);
      }
    },
    [showToast],
  );

  const handleSelectModel = useCallback((model: ModelRecord) => {
    setModelUrl(model.url);
    setModelName(model.name);
    setHotspot(null);
  }, []);

  const handleResetView = useCallback(() => engineRef.current?.resetView(), []);

  const handleScreenshot = useCallback(() => {
    const dataUrl = engineRef.current?.captureScreenshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${modelName.replace(/\s+/g, '-').toLowerCase()}-view.png`;
    link.click();
  }, [modelName]);

  const healthLabel = useMemo(() => {
    if (!health) return 'API offline';
    return health.db === 'connected' ? 'API + MongoDB connected' : 'API up · DB disconnected';
  }, [health]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark">◈</span>
          <div>
            <h1>3D Product Viewer</h1>
            <p>React · Three.js · Express · MongoDB</p>
          </div>
        </div>
        <div className="topbar__right">
          <span className={`status-pill${health?.db === 'connected' ? ' is-ok' : ' is-warn'}`}>
            <span className="status-pill__dot" />
            {healthLabel}
          </span>
        </div>
      </header>

      <main className="workspace">
        <section className="viewport">
          <ViewerCanvas
            appearance={appearance}
            modelUrl={modelUrl}
            modelName={modelName}
            onEngine={handleEngine}
            onProgress={handleProgress}
            onLoaded={handleLoaded}
            onError={handleError}
            onHotspot={setHotspot}
          />

          <div className="viewport__badge">{modelName}</div>

          {summary ? (
            <div className="viewport__stats">
              <span>{summary.meshes} meshes</span>
              <span>{summary.triangles.toLocaleString()} tris</span>
              <span>
                {summary.dimensions.x} × {summary.dimensions.y} × {summary.dimensions.z} m
              </span>
            </div>
          ) : null}

          {loading ? (
            <div className="loader">
              <div className="loader__spinner" />
              <p>Loading model · {progress}%</p>
            </div>
          ) : null}

          {hotspot ? (
            <article className="hotspot-card">
              <header>
                <h3>{hotspot.label}</h3>
                <button type="button" onClick={() => setHotspot(null)} aria-label="Close hotspot">
                  ×
                </button>
              </header>
              <p>{hotspot.description}</p>
            </article>
          ) : null}
        </section>

        <aside className="sidebar">
          <ControlPanel
            appearance={appearance}
            onChange={patchAppearance}
            onResetView={handleResetView}
            onScreenshot={handleScreenshot}
            onSave={handleSave}
            saving={saving}
            savedAt={savedAt}
            saveError={saveError}
          />
          <UploadPanel
            models={models}
            uploading={uploading}
            progress={uploadProgress}
            uploadError={uploadError}
            onUpload={handleUpload}
            onSelectModel={handleSelectModel}
            activeModelName={modelName}
            samples={SAMPLES}
          />
        </aside>
      </main>

      {toast ? <div className={`toast toast--${toast.tone}`}>{toast.message}</div> : null}
    </div>
  );
}
