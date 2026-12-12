import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ViewerAppearance } from '../types';

export interface HotspotDefinition {
  id: string;
  label: string;
  description: string;
  position: THREE.Vector3;
}

export interface ModelSummary {
  name: string;
  meshes: number;
  triangles: number;
  dimensions: { x: number; y: number; z: number };
}

export interface EngineCallbacks {
  onProgress?: (percent: number) => void;
  onLoaded?: (summary: ModelSummary) => void;
  onError?: (message: string) => void;
  onHotspotClick?: (hotspot: HotspotDefinition) => void;
}

const FOV = 45;

/**
 * Owns the Three.js scene: renderer, camera, orbit controls, lights, the loaded
 * glTF model, material overrides and the projected HTML hotspot layer.
 * React only sends intent (load this URL, apply this appearance) and reads
 * callbacks; all per-frame work happens here, outside the React render loop.
 */
export class ViewerEngine {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;

  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private appearance: ViewerAppearance;

  private modelRoot: THREE.Object3D | null = null;
  private originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private overrideMaterials: THREE.Material[] = [];

  private hotspots: HotspotDefinition[] = [];
  private hotspotLayer: HTMLDivElement;
  private hotspotElements = new Map<string, HTMLButtonElement>();

  private envTexture: THREE.Texture | null = null;
  private ambientLight: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;

  private resizeObserver: ResizeObserver;
  private frameHandle = 0;
  private disposed = false;
  private loadToken = 0;
  private defaultCameraPosition = new THREE.Vector3(2.6, 1.9, 3.4);

  constructor(container: HTMLElement, appearance: ViewerAppearance, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.appearance = appearance;
    this.callbacks = callbacks;

    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.className = 'viewer-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(appearance.backgroundColor);

    this.camera = new THREE.PerspectiveCamera(FOV, width / height, 0.01, 4000);
    this.camera.position.copy(this.defaultCameraPosition);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.05;
    this.controls.maxDistance = 500;
    this.controls.autoRotateSpeed = 1.1;
    this.controls.autoRotate = appearance.autoRotate;

    // Ambient light for base fill, one directional key light and one cooler
    // directional fill so glossy materials still read on every background.
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    this.keyLight.position.set(4, 6, 5);
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xbfd4ff, 0.9);
    this.fillLight.position.set(-5, -2, -4);
    this.scene.add(this.fillLight);

    this.buildEnvironment();
    this.scene.environment = appearance.environment ? this.envTexture : null;

    this.hotspotLayer = document.createElement('div');
    this.hotspotLayer.className = 'hotspot-layer';
    if (!appearance.hotspots) this.hotspotLayer.classList.add('is-hidden');
    container.appendChild(this.hotspotLayer);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  // ---------------------------------------------------------------- environment

  private buildEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    (room as unknown as { dispose?: () => void }).dispose?.();
  }

  // --------------------------------------------------------------------- model

  async loadModel(url: string, name: string): Promise<void> {
    const token = ++this.loadToken;
    this.callbacks.onProgress?.(0);

    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url, (event) => {
        if (event.total > 0) {
          this.callbacks.onProgress?.(Math.round((event.loaded / event.total) * 100));
        }
      });
      if (token !== this.loadToken || this.disposed) return;
      this.callbacks.onProgress?.(100);
      this.installModel(gltf.scene, name);
    } catch (error) {
      if (token !== this.loadToken || this.disposed) return;
      const message = error instanceof Error ? error.message : 'unknown loading error';
      this.callbacks.onError?.(`Could not load "${name}": ${message}`);
    }
  }

  private installModel(root: THREE.Object3D, name: string): void {
    this.clearModel();

    let meshes = 0;
    let triangles = 0;
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      meshes += 1;
      const geometry = mesh.geometry as THREE.BufferGeometry | undefined;
      if (geometry) {
        const position = geometry.getAttribute('position');
        const index = geometry.getIndex();
        triangles += index ? index.count / 3 : (position ? position.count / 3 : 0);
      }
      this.originalMaterials.set(mesh, mesh.material);
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        const standard = material as THREE.MeshStandardMaterial;
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'] as const) {
          const texture = standard[key];
          if (texture && 'anisotropy' in texture) texture.anisotropy = maxAnisotropy;
        }
      }
    });

    // Recentre the model on the origin so orbit controls rotate around it.
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    root.position.sub(center);

    this.modelRoot = root;
    this.scene.add(root);

    this.frameCamera(size);
    this.buildHotspots(new THREE.Box3().setFromObject(root));
    this.applyMaterialPreset();
    this.applyWireframe(this.appearance.wireframe);

    this.callbacks.onLoaded?.({
      name,
      meshes,
      triangles: Math.round(triangles),
      dimensions: {
        x: Number(size.x.toFixed(2)),
        y: Number(size.y.toFixed(2)),
        z: Number(size.z.toFixed(2)),
      },
    });
  }

  private frameCamera(size: THREE.Vector3): void {
    const maxDimension = Math.max(size.x, size.y, size.z, 0.001);
    const fitDistance = maxDimension / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const distance = fitDistance * 1.9;

    this.defaultCameraPosition = new THREE.Vector3(0.85, 0.55, 1.25).normalize().multiplyScalar(distance);
    this.camera.near = Math.max(distance / 500, 0.01);
    this.camera.far = distance * 50;
    this.camera.updateProjectionMatrix();
    this.resetView();

    this.keyLight.position.set(distance, distance * 1.4, distance * 1.1);
    this.fillLight.position.set(-distance, -distance * 0.5, -distance);
  }

  resetView(): void {
    this.camera.position.copy(this.defaultCameraPosition);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  private clearModel(): void {
    if (!this.modelRoot) return;
    this.scene.remove(this.modelRoot);
    this.disposeObject(this.modelRoot);
    this.modelRoot = null;
    this.originalMaterials.clear();
    this.disposeOverrides();
    this.clearHotspots();
  }

  private disposeObject(root: THREE.Object3D): void {
    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) this.disposeMaterial(material as THREE.MeshStandardMaterial);
    });
  }

  private disposeMaterial(material: THREE.MeshStandardMaterial): void {
    for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'] as const) {
      const texture = material[key];
      if (texture && typeof texture.dispose === 'function') texture.dispose();
    }
    material.dispose();
  }

  // ----------------------------------------------------------------- appearance

  update(next: ViewerAppearance): void {
    const previous = this.appearance;
    this.appearance = next;

    if (next.backgroundColor !== previous.backgroundColor) {
      (this.scene.background as THREE.Color).set(next.backgroundColor);
    }
    if (next.autoRotate !== previous.autoRotate) {
      this.controls.autoRotate = next.autoRotate;
    }
    if (next.environment !== previous.environment) {
      this.scene.environment = next.environment ? this.envTexture : null;
    }
    if (next.hotspots !== previous.hotspots) {
      this.hotspotLayer.classList.toggle('is-hidden', !next.hotspots);
    }
    if (next.wireframe !== previous.wireframe) {
      this.applyWireframe(next.wireframe);
    }
    const materialChanged =
      next.materialPreset !== previous.materialPreset ||
      next.materialColor !== previous.materialColor ||
      next.metalness !== previous.metalness ||
      next.roughness !== previous.roughness;
    if (materialChanged) this.applyMaterialPreset();
  }

  private applyWireframe(enabled: boolean): void {
    if (!this.modelRoot) return;
    this.modelRoot.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        (material as THREE.MeshStandardMaterial).wireframe = enabled;
        material.needsUpdate = true;
      }
    });
  }

  private disposeOverrides(): void {
    for (const material of this.overrideMaterials) this.disposeMaterial(material as THREE.MeshStandardMaterial);
    this.overrideMaterials = [];
  }

  private applyMaterialPreset(): void {
    if (!this.modelRoot) return;
    const { materialPreset, materialColor, metalness, roughness, wireframe } = this.appearance;

    this.disposeOverrides();

    this.modelRoot.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const original = this.originalMaterials.get(mesh);

      if (materialPreset === 'original') {
        if (original) mesh.material = original;
        return;
      }

      const color = new THREE.Color(materialColor);
      let material: THREE.MeshStandardMaterial;
      switch (materialPreset) {
        case 'clay':
          material = new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 });
          break;
        case 'chrome':
          material = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.06, envMapIntensity: 1.4 });
          break;
        case 'glass':
          material = new THREE.MeshPhysicalMaterial({
            color,
            metalness: 0,
            roughness: 0.05,
            transmission: 0.92,
            thickness: 0.8,
            ior: 1.45,
            transparent: true,
            envMapIntensity: 1.2,
          });
          break;
        default:
          material = new THREE.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1 });
      }

      material.wireframe = wireframe;
      mesh.material = material;
      this.overrideMaterials.push(material);
    });
  }

  // ------------------------------------------------------------------- hotspots

  private buildHotspots(box: THREE.Box3): void {
    const center = box.getCenter(new THREE.Vector3());
    this.clearHotspots();
    this.hotspots = [
      {
        id: 'top',
        label: 'Top',
        description:
          'Anchor near the top of the model. Positions come from the bounding box, so they also work for any GLB the user uploads.',
        position: new THREE.Vector3(center.x, box.max.y, center.z),
      },
      {
        id: 'front',
        label: 'Front',
        description:
          'Front-facing anchor. In a real product configurator this is where the copy for the named part would live.',
        position: new THREE.Vector3(center.x, center.y, box.max.z),
      },
      {
        id: 'side',
        label: 'Side',
        description:
          'Right-side anchor. Hotspots are HTML buttons projected from 3D points every frame, so labels stay crisp at any zoom.',
        position: new THREE.Vector3(box.max.x, center.y, center.z),
      },
    ];

    for (const hotspot of this.hotspots) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hotspot';
      button.dataset.hotspotId = hotspot.id;
      button.innerHTML = `<span class="hotspot__dot"></span><span class="hotspot__label">${hotspot.label}</span>`;
      button.addEventListener('click', () => this.callbacks.onHotspotClick?.(hotspot));
      this.hotspotLayer.appendChild(button);
      this.hotspotElements.set(hotspot.id, button);
    }
  }

  private clearHotspots(): void {
    for (const element of this.hotspotElements.values()) element.remove();
    this.hotspotElements.clear();
    this.hotspots = [];
  }

  private updateHotspots(): void {
    if (!this.hotspots.length) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const vector = new THREE.Vector3();

    for (const hotspot of this.hotspots) {
      const element = this.hotspotElements.get(hotspot.id);
      if (!element) continue;
      vector.copy(hotspot.position).project(this.camera);
      const visible = vector.z < 1;
      const x = (vector.x * 0.5 + 0.5) * width;
      const y = (-vector.y * 0.5 + 0.5) * height;
      element.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      element.style.opacity = visible ? '1' : '0';
      element.style.pointerEvents = visible ? 'auto' : 'none';
    }
  }

  // ------------------------------------------------------------------ lifecycle

  private handleResize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.frameHandle = requestAnimationFrame(this.animate);
    this.controls.update();
    this.updateHotspots();
    this.renderer.render(this.scene, this.camera);
  };

  captureScreenshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.clearModel();
    this.clearHotspots();
    this.hotspotLayer.remove();
    this.envTexture?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
