// Validation of GLB / glTF files before they are stored. Pure functions, no DOM, no network.
// A model is accepted only when it is a self-contained glTF 2.0 asset: no external URIs, only known extensions.

export const MODEL_MAX_IMPORT_BYTES = 100 * 1024 * 1024; // keep equal to MAX_DOWNLOAD_BYTES in scientific_browser.rs
export const MODEL_HEAVY_TRIANGLES = 600_000; // warn: slow on integrated graphics (i5 3rd gen)
export const MODEL_MAX_TRIANGLES = 4_000_000; // refuse: would not load on the target PC
export const MODEL_MAX_JSON_BYTES = 32 * 1024 * 1024;

/** Extensions the bundled viewer can decode. Draco is decoded by the local decoder files; meshopt is not bundled. */
export const SUPPORTED_GLTF_EXTENSIONS = [
  'KHR_draco_mesh_compression',
  'KHR_materials_unlit',
  'KHR_materials_emissive_strength',
  'KHR_materials_clearcoat',
  'KHR_materials_transmission',
  'KHR_materials_ior',
  'KHR_materials_specular',
  'KHR_materials_sheen',
  'KHR_materials_volume',
  'KHR_materials_pbrSpecularGlossiness',
  'KHR_texture_transform',
  'KHR_mesh_quantization',
  'KHR_lights_punctual',
  'EXT_texture_webp',
] as const;

export type ModelRejectReason =
  | 'too-large'
  | 'empty'
  | 'not-gltf'
  | 'corrupt'
  | 'unsupported-version'
  | 'external-resources'
  | 'unsupported-extension'
  | 'too-heavy'
  | 'no-geometry'
  | 'bad-file-name';

export class ModelRejectedError extends Error {
  constructor(public reason: ModelRejectReason, message: string) {
    super(message);
    this.name = 'ModelRejectedError';
  }
}

export type ModelFormat = 'glb' | 'gltf';

export type ModelInspection = {
  format: ModelFormat;
  byteSize: number;
  triangles: number;
  meshCount: number;
  materialCount: number;
  textureCount: number;
  extensionsUsed: string[];
  /** Names of nodes that carry a mesh, in file order, when the model names them. */
  partNames: string[];
  heavy: boolean;
  json: GltfJson;
};

type GltfJson = {
  asset?: { version?: string };
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  buffers?: { uri?: string; byteLength?: number }[];
  images?: { uri?: string; bufferView?: number; mimeType?: string }[];
  nodes?: { name?: string; mesh?: number; children?: number[] }[];
  meshes?: { name?: string; primitives?: { mode?: number; indices?: number; attributes?: Record<string, number>; extensions?: Record<string, unknown> }[] }[];
  materials?: unknown[];
  textures?: unknown[];
  accessors?: { count?: number }[];
  scenes?: unknown[];
};

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;

const SUPPORTED = new Set<string>(SUPPORTED_GLTF_EXTENSIONS);

function reject(reason: ModelRejectReason, message: string): never {
  throw new ModelRejectedError(reason, message);
}

/** Model files are stored under the user's own name; keep it plain. */
export function cleanModelName(raw: string): string {
  return raw.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.(glb|gltf)$/i, '').trim().slice(0, 80);
}

export function detectModelFormat(fileName: string): ModelFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.glb')) return 'glb';
  if (lower.endsWith('.gltf')) return 'gltf';
  return null;
}

function readGlb(bytes: Uint8Array): GltfJson {
  if (bytes.byteLength < 20) reject('corrupt', 'ملف GLB ناقص');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) reject('not-gltf', 'الملف مش GLB حقيقي');
  if (view.getUint32(4, true) !== 2) reject('unsupported-version', 'إصدار GLB غير مدعوم');
  if (view.getUint32(8, true) !== bytes.byteLength) reject('corrupt', 'حجم GLB لا يطابق رأس الملف، الملف تالف أو ناقص');
  let offset = 12;
  let json: GltfJson | null = null;
  let first = true;
  let binBytes = 0;
  while (offset + 8 <= bytes.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + length;
    if (end > bytes.byteLength || length % 4 !== 0) reject('corrupt', 'جزء داخل GLB خارج حدود الملف');
    if (first) {
      if (type !== CHUNK_JSON) reject('corrupt', 'أول جزء في GLB لازم يكون JSON');
      if (length > MODEL_MAX_JSON_BYTES) reject('too-large', 'وصف النموذج داخل الملف كبير جدًا');
      try {
        json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(start, end))) as GltfJson;
      } catch {
        reject('corrupt', 'وصف النموذج داخل GLB تالف');
      }
      first = false;
    } else if (type === 0x004e4942) {
      binBytes += length;
    }
    offset = end;
  }
  if (!json) reject('corrupt', 'GLB من غير وصف للنموذج');
  const declared = (json.buffers ?? []).reduce((sum, buffer) => sum + (buffer.uri ? 0 : (buffer.byteLength ?? 0)), 0);
  if (declared > binBytes) reject('corrupt', 'بيانات النموذج داخل GLB أقصر من المعلن');
  return json;
}

function readGltfText(bytes: Uint8Array): GltfJson {
  if (bytes.byteLength > MODEL_MAX_JSON_BYTES * 4) reject('too-large', 'ملف glTF كبير جدًا');
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as GltfJson;
  } catch {
    reject('corrupt', 'ملف glTF مش JSON سليم');
  }
}

const DATA_URI_RE = /^data:(image\/(png|jpeg|webp)|application\/(octet-stream|gltf-buffer));base64,/i;

function checkSelfContained(json: GltfJson) {
  for (const entry of [...(json.buffers ?? []), ...(json.images ?? [])]) {
    if (entry.uri !== undefined && !DATA_URI_RE.test(entry.uri)) {
      reject('external-resources', 'النموذج بيعتمد على ملفات أو روابط خارجية (bin أو صور). اختار كل ملفات glTF مع بعض، أو استخدم GLB.');
    }
  }
}

function countTriangles(json: GltfJson): number {
  const accessors = json.accessors ?? [];
  let triangles = 0;
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const mode = primitive.mode ?? 4;
      const source = primitive.indices !== undefined ? accessors[primitive.indices]?.count : accessors[primitive.attributes?.POSITION ?? -1]?.count;
      const count = typeof source === 'number' && source > 0 ? source : 0;
      if (mode === 4) triangles += Math.floor(count / 3);
      else if (mode === 5 || mode === 6) triangles += Math.max(0, count - 2);
    }
  }
  return triangles;
}

/** Throws ModelRejectedError (with a plain reason) when the file must not be stored. */
export function inspectModelBytes(bytes: Uint8Array, fileName: string): ModelInspection {
  const format = detectModelFormat(fileName);
  if (!format) reject('bad-file-name', 'المسموح GLB و glTF بس');
  if (bytes.byteLength === 0) reject('empty', 'الملف فاضي');
  if (bytes.byteLength > MODEL_MAX_IMPORT_BYTES) reject('too-large', `حجم الملف أكبر من ${Math.round(MODEL_MAX_IMPORT_BYTES / 1024 / 1024)}MB`);
  const json = format === 'glb' ? readGlb(bytes) : readGltfText(bytes);
  if (!json || typeof json !== 'object' || !json.asset || typeof json.asset.version !== 'string') reject('not-gltf', 'الملف مش glTF صالح');
  if (!json.asset.version.startsWith('2')) reject('unsupported-version', 'يدعم glTF 2.0 فقط');
  checkSelfContained(json);
  const used = [...new Set([...(json.extensionsUsed ?? []), ...(json.extensionsRequired ?? [])])];
  const required = json.extensionsRequired ?? [];
  const unsupported = required.filter((name) => !SUPPORTED.has(name));
  if (unsupported.length) reject('unsupported-extension', `النموذج محتاج امتداد غير مدعوم: ${unsupported.join(', ')}`);
  const meshCount = json.meshes?.length ?? 0;
  const triangles = countTriangles(json);
  const hasDraco = (json.meshes ?? []).some((mesh) => (mesh.primitives ?? []).some((p) => p.extensions && 'KHR_draco_mesh_compression' in p.extensions));
  if (meshCount === 0 || (triangles === 0 && !hasDraco)) reject('no-geometry', 'مفيش شكل ثلاثي الأبعاد داخل الملف');
  if (triangles > MODEL_MAX_TRIANGLES) reject('too-heavy', 'النموذج ثقيل أوي على الجهاز ده');
  const partNames = (json.nodes ?? []).filter((node) => node.mesh !== undefined && node.name && node.name.trim()).map((node) => node.name!.trim().slice(0, 80));
  return {
    format,
    byteSize: bytes.byteLength,
    triangles,
    meshCount,
    materialCount: json.materials?.length ?? 0,
    textureCount: json.textures?.length ?? 0,
    extensionsUsed: used,
    partNames: [...new Set(partNames)],
    heavy: triangles > MODEL_HEAVY_TRIANGLES,
    json,
  };
}

/**
 * Builds a self-contained .gltf from a .gltf plus the extra files the user picked with it.
 * Only bare file names that were actually supplied are used. Paths, URLs and anything else are refused.
 */
export function bundleGltfFiles(gltfBytes: Uint8Array, extraFiles: Map<string, Uint8Array>): Uint8Array {
  const json = readGltfText(gltfBytes);
  if (!json?.asset?.version) reject('not-gltf', 'الملف مش glTF صالح');
  const toBase64 = (data: Uint8Array) => {
    let binary = '';
    for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
    return btoa(binary);
  };
  const lowerFiles = new Map([...extraFiles].map(([name, data]) => [name.toLowerCase(), data]));
  const embed = (entry: { uri?: string }, kind: 'buffer' | 'image') => {
    const uri = entry.uri;
    if (uri === undefined || uri.startsWith('data:')) return;
    let decoded = uri;
    try { decoded = decodeURIComponent(uri); } catch { reject('external-resources', 'اسم ملف غير صالح داخل glTF'); }
    if (/^[a-z][a-z0-9+.-]*:/i.test(decoded) || decoded.includes('/') || decoded.includes('\\') || decoded.includes('..')) {
      reject('external-resources', 'glTF بيشاور على مسار أو رابط خارجي، مش مسموح.');
    }
    const data = lowerFiles.get(decoded.toLowerCase());
    if (!data) reject('external-resources', `ملف ناقص: ${decoded}. اختاره مع ملف glTF.`);
    const lower = decoded.toLowerCase();
    const mime = kind === 'buffer' ? 'application/octet-stream' : lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : lower.match(/\.jpe?g$/) ? 'image/jpeg' : null;
    if (!mime) reject('external-resources', `نوع صورة غير مدعوم: ${decoded}`);
    entry.uri = `data:${mime};base64,${toBase64(data)}`;
  };
  for (const buffer of json.buffers ?? []) embed(buffer, 'buffer');
  for (const image of json.images ?? []) embed(image, 'image');
  return new TextEncoder().encode(JSON.stringify(json));
}
