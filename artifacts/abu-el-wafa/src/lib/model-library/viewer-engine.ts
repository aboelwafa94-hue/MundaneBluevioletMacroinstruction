// Local 3D viewer engine (three.js). Everything it needs is bundled: the Draco decoder is served from /draco/,
// there are no external links, and it renders only when something changes (no background loop) to stay light
// on a 3rd-gen i5. One engine = one open model; dispose() frees GPU and CPU memory.

import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Sphere,
  SkinnedMesh,
  Texture,
  Vector3,
  WebGLRenderer,
  ACESFilmicToneMapping,
  type Material,
} from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type ViewerPart = { id: number; name: string; visible: boolean };

export type ViewerOptions = {
  container: HTMLElement;
  /** Directory URL of the local Draco decoder files, with a trailing slash. */
  dracoPath: string;
  onChange?: () => void;
};

export class ViewerUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ViewerUnavailableError';
  }
}

const GLTF_BASE = '';

export class ModelViewerEngine {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(45, 1, 0.01, 1000);
  readonly controls: OrbitControls;
  private readonly hemi = new HemisphereLight(0xffffff, 0x44485a, 1.1);
  private readonly key = new DirectionalLight(0xffffff, 2.2);
  private readonly fill = new DirectionalLight(0xffffff, 0.8);
  private root: Object3D | null = null;
  private home = { position: new Vector3(0, 0, 3), target: new Vector3() };
  private frame = 0;
  private disposed = false;
  private partNodes = new Map<number, Object3D>();
  private resizeObserver: ResizeObserver | null = null;
  private readonly draco: DRACOLoader;
  private readonly onChange?: () => void;
  readonly container: HTMLElement;

  constructor(options: ViewerOptions) {
    this.container = options.container;
    this.onChange = options.onChange;
    try {
      this.renderer = new WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false });
    } catch {
      throw new ViewerUnavailableError('الجهاز مش داعم عرض 3D (WebGL غير متاح)');
    }
    if (!this.renderer.getContext()) throw new ViewerUnavailableError('الجهاز مش داعم عرض 3D (WebGL غير متاح)');
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.setClearColor(new Color(0x0b1220), 1);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.key.position.set(3, 5, 4);
    this.fill.position.set(-4, 2, -3);
    this.scene.add(this.hemi, this.key, this.fill);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false; // no inertia loop: every frame is driven by a real input event
    this.controls.minPolarAngle = 0;
    this.controls.maxPolarAngle = Math.PI; // full 360 degrees, over the top and under
    this.controls.screenSpacePanning = true;
    this.controls.autoRotateSpeed = 2;
    this.controls.addEventListener('change', () => this.requestRender());

    this.draco = new DRACOLoader();
    this.draco.setDecoderPath(options.dracoPath);
    this.draco.setDecoderConfig({ type: 'wasm' });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
  }

  private resize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    // Capped pixel ratio: a 3rd-gen i5 with integrated graphics should not shade 4K worth of pixels.
    this.renderer.setPixelRatio(Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 1.5));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  /** Render once on the next animation frame. While auto-rotate is on, the loop keeps going until it is stopped. */
  requestRender() {
    if (this.disposed || this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.disposed) return;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.onChange?.();
      if (this.controls.autoRotate) this.requestRender();
    });
  }

  async load(bytes: Uint8Array): Promise<void> {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const loader = new GLTFLoader();
    loader.setDRACOLoader(this.draco);
    const gltf = await new Promise<{ scene: Object3D }>((resolve, reject) => loader.parse(buffer, GLTF_BASE, resolve, (error) => reject(error instanceof Error ? error : new Error('تعذر قراءة النموذج'))));
    if (this.disposed) {
      disposeObject(gltf.scene);
      return;
    }
    this.clearModel();
    this.root = gltf.scene;
    this.scene.add(this.root);
    this.partNodes.clear();
    let id = 0;
    this.root.traverse((node) => {
      if ((node as Mesh).isMesh && node.name.trim()) this.partNodes.set(id++, node);
    });
    this.frameModel();
    this.requestRender();
  }

  private frameModel() {
    if (!this.root) return;
    const box = new Box3().setFromObject(this.root);
    const sphere = box.getBoundingSphere(new Sphere());
    const radius = Math.max(sphere.radius, 1e-3);
    // Fit the sphere in both directions: on a portrait screen the horizontal field of view is the narrow one.
    const verticalHalf = (this.camera.fov * Math.PI) / 360;
    const horizontalHalf = Math.atan(Math.tan(verticalHalf) * Math.max(this.camera.aspect, 0.1));
    const distance = radius / Math.sin(Math.min(verticalHalf, horizontalHalf)) * 1.1;
    this.home.target.copy(sphere.center);
    this.home.position.copy(sphere.center).add(new Vector3(0.55, 0.6, 0.9).normalize().multiplyScalar(distance));
    this.camera.near = Math.max(radius / 1000, 1e-4);
    this.camera.far = distance + radius * 20;
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = radius * 0.15;
    this.controls.maxDistance = distance * 6;
    this.resetCamera();
  }

  resetCamera() {
    this.camera.position.copy(this.home.position);
    this.controls.target.copy(this.home.target);
    this.controls.update();
    this.requestRender();
  }

  setAutoRotate(on: boolean) {
    this.controls.autoRotate = on;
    if (on) this.requestRender();
  }

  /** 0.2 to 3: lighting strength from dim to bright. */
  setLightLevel(level: number) {
    const scale = Math.min(3, Math.max(0.2, level));
    this.hemi.intensity = 1.1 * scale;
    this.key.intensity = 2.2 * scale;
    this.fill.intensity = 0.8 * scale;
    this.requestRender();
  }

  parts(): ViewerPart[] {
    return [...this.partNodes].map(([id, node]) => ({ id, name: node.name, visible: node.visible }));
  }

  setPartVisible(id: number, visible: boolean) {
    const node = this.partNodes.get(id);
    if (!node) return;
    node.visible = visible;
    this.requestRender();
  }

  showAllParts() {
    for (const node of this.partNodes.values()) node.visible = true;
    this.requestRender();
  }

  /** Small JPEG of the current view for the library grid. Returns null if the canvas cannot be read. */
  thumbnail(size = 256): string | null {
    if (this.disposed || !this.root) return null;
    const width = this.renderer.domElement.width;
    const height = this.renderer.domElement.height;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const side = Math.min(width, height);
    context.fillStyle = '#0b1220';
    context.fillRect(0, 0, size, size);
    context.drawImage(this.renderer.domElement, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
    try {
      return canvas.toDataURL('image/jpeg', 0.72);
    } catch {
      return null;
    }
  }

  private clearModel() {
    if (this.root) {
      this.scene.remove(this.root);
      disposeObject(this.root);
      this.root = null;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    this.controls.dispose();
    this.clearModel();
    this.draco.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

function disposeObject(root: Object3D) {
  const textures = new Set<Texture>();
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    (mesh as SkinnedMesh).skeleton?.dispose(); // frees the bone texture of animated models
    const materials: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if (value && (value as Texture).isTexture) textures.add(value as Texture);
      }
      material.dispose();
    }
  });
  textures.forEach((texture) => texture.dispose());
}
