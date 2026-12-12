import { useRef, useState } from 'react';
import type { ModelRecord } from '../types';

interface UploadPanelProps {
  models: ModelRecord[];
  uploading: boolean;
  progress: number;
  uploadError: string | null;
  onUpload: (file: File) => void;
  onSelectModel: (model: ModelRecord) => void;
  activeModelName: string;
  samples: { label: string; url: string }[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UploadPanel({
  models,
  uploading,
  progress,
  uploadError,
  onUpload,
  onSelectModel,
  activeModelName,
  samples,
}: UploadPanelProps): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(files: FileList | null): void {
    const file = files?.[0];
    if (!file) return;
    onUpload(file);
  }

  return (
    <div className="panel-stack">
      <section className="panel">
        <h2>Sample models</h2>
        <div className="button-row">
          {samples.map((sample) => (
            <button
              key={sample.url}
              type="button"
              className={`button${activeModelName === sample.label ? ' is-active' : ''}`}
              onClick={() => onSelectModel({ id: 'sample', name: sample.label, originalName: sample.label, mimeType: 'model/gltf-binary', sizeBytes: 0, url: sample.url, createdAt: '' })}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Upload a model</h2>
        <div
          className={`dropzone${dragging ? ' is-dragging' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            handleFiles(event.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click();
          }}
        >
          <p className="dropzone__title">{uploading ? `Uploading ${progress}%` : 'Drop a .glb or .gltf here'}</p>
          <p className="dropzone__hint">or click to browse · max 25 MB</p>
          <input
            ref={inputRef}
            type="file"
            accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
            hidden
            onChange={(event) => handleFiles(event.target.files)}
          />
        </div>
        {uploadError ? <p className="panel__error">{uploadError}</p> : null}
      </section>

      <section className="panel">
        <h2>Uploaded models</h2>
        {models.length === 0 ? (
          <p className="panel__meta">Nothing uploaded yet</p>
        ) : (
          <ul className="model-list">
            {models.map((model) => (
              <li key={model.id}>
                <button type="button" onClick={() => onSelectModel(model)}>
                  <span className="model-list__name">{model.name}</span>
                  <span className="model-list__meta">
                    {formatBytes(model.sizeBytes)} · {new Date(model.createdAt).toLocaleDateString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
