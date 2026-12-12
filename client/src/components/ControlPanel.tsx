import { BACKGROUND_SWATCHES, MATERIAL_PRESETS } from '../types';
import type { MaterialPreset, ViewerAppearance } from '../types';

interface ControlPanelProps {
  appearance: ViewerAppearance;
  onChange: (patch: Partial<ViewerAppearance>) => void;
  onResetView: () => void;
  onScreenshot: () => void;
  onSave: () => void;
  saving: boolean;
  savedAt: string | null;
  saveError: string | null;
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}): JSX.Element {
  return (
    <label className="toggle">
      <span className="toggle__text">
        <span className="toggle__label">{label}</span>
        {description ? <span className="toggle__description">{description}</span> : null}
      </span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="toggle__track" aria-hidden="true">
        <span className="toggle__thumb" />
      </span>
    </label>
  );
}

export default function ControlPanel({
  appearance,
  onChange,
  onResetView,
  onScreenshot,
  onSave,
  saving,
  savedAt,
  saveError,
}: ControlPanelProps): JSX.Element {
  return (
    <div className="panel-stack">
      <section className="panel">
        <h2>Appearance</h2>

        <div className="field">
          <div className="field__header">
            <span>Background</span>
            <span className="field__value">{appearance.backgroundColor.toUpperCase()}</span>
          </div>
          <div className="swatches">
            {BACKGROUND_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                className={`swatch${appearance.backgroundColor.toLowerCase() === swatch ? ' is-active' : ''}`}
                style={{ background: swatch }}
                title={swatch}
                aria-label={`Background ${swatch}`}
                onClick={() => onChange({ backgroundColor: swatch })}
              />
            ))}
            <label className="swatch swatch--picker" title="Custom colour">
              <input
                type="color"
                value={appearance.backgroundColor}
                onChange={(event) => onChange({ backgroundColor: event.target.value })}
              />
              <span aria-hidden="true">+</span>
            </label>
          </div>
        </div>

        <Toggle
          label="Wireframe"
          description="Render mesh edges only"
          checked={appearance.wireframe}
          onChange={(wireframe) => onChange({ wireframe })}
        />
        <Toggle
          label="HDRI environment"
          description="Image-based lighting for reflections"
          checked={appearance.environment}
          onChange={(environment) => onChange({ environment })}
        />
        <Toggle
          label="Hotspots"
          description="Projected 3D anchor labels"
          checked={appearance.hotspots}
          onChange={(hotspots) => onChange({ hotspots })}
        />
        <Toggle
          label="Auto rotate"
          description="Slow turntable"
          checked={appearance.autoRotate}
          onChange={(autoRotate) => onChange({ autoRotate })}
        />
      </section>

      <section className="panel">
        <h2>Material</h2>
        <div className="field">
          <label className="field__header" htmlFor="material-preset">
            <span>Preset</span>
          </label>
          <select
            id="material-preset"
            value={appearance.materialPreset}
            onChange={(event) => onChange({ materialPreset: event.target.value as MaterialPreset })}
          >
            {MATERIAL_PRESETS.map((preset) => (
              <option key={preset.value} value={preset.value}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <div className="field__header">
            <span>Tint</span>
            <span className="field__value">{appearance.materialColor.toUpperCase()}</span>
          </div>
          <input
            type="color"
            value={appearance.materialColor}
            onChange={(event) => onChange({ materialColor: event.target.value })}
          />
        </div>

        <div className="field">
          <div className="field__header">
            <span>Metalness</span>
            <span className="field__value">{appearance.metalness.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={appearance.metalness}
            onChange={(event) => onChange({ metalness: Number(event.target.value) })}
          />
        </div>

        <div className="field">
          <div className="field__header">
            <span>Roughness</span>
            <span className="field__value">{appearance.roughness.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={appearance.roughness}
            onChange={(event) => onChange({ roughness: Number(event.target.value) })}
          />
        </div>
      </section>

      <section className="panel">
        <h2>View</h2>
        <div className="button-row">
          <button type="button" className="button" onClick={onResetView}>
            Reset camera
          </button>
          <button type="button" className="button" onClick={onScreenshot}>
            Save PNG
          </button>
        </div>
      </section>

      <section className="panel panel--save">
        <h2>Saved settings</h2>
        <p className="panel__hint">
          Background, wireframe, environment, material and hotspot state are stored in MongoDB and restored on reload.
        </p>
        <button type="button" className="button button--primary" onClick={onSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save to MongoDB'}
        </button>
        {saveError ? <p className="panel__error">{saveError}</p> : null}
        {savedAt ? (
          <p className="panel__meta">Last saved {new Date(savedAt).toLocaleTimeString()}</p>
        ) : (
          <p className="panel__meta">No saved settings yet</p>
        )}
      </section>
    </div>
  );
}
