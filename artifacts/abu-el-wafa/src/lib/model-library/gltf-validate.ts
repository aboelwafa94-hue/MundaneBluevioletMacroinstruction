// Validation of GLB / glTF files before they are stored. Pure functions, no DOM, no network.
// A model is accepted only when it is a self-contained glTF 2.0 asset: no external URIs, only known extensions.

export const MODEL_MAX_IMPORT_BYTES = 100 * 1024 * 1024; // keep equal to MAX_DOWNLOAD_BYTES in scientific_browser.rs
export const MODEL_HEAVY_TRIANGLES = 600_000; // warn: slow on integrated graphics (i5 3rd gen)
export const MODEL_MAX_TRIANGLES = 4_000_000; // refuse: would not load on the target PC
export const MODEL_MAX_JSON_BYTES = 32 * 1024 * 1024;
/** Decoded texture limits. A 4 KB PNG can decode to hundreds of MB, so file size alone says nothing about memory. */
export const MODEL_MAX_TEXTURE_SIDE = 8192; // common GPU limit on older integrated graphics
export const MODEL_HEAVY_TEXTURE_BYTES = 256 * 1024 * 1024;
export const MODEL_MAX_TEXTURE_BYTES = 768 * 1024 * 1024; // decoded RGBA plus mip chain, 8GB PC budget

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
  | 'bad-file-name'
  | 'texture-too-large'
  | 'unsupported-texture';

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
  /** Largest texture side in pixels and the estimated GPU memory for all textures (RGBA + mipmaps). */
  maxTextureSide: number;
  textureBytes: number;
  json: GltfJson;
};

type GltfJson = {
  asset?: { version?: string };
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  buffers?: { uri?: string; byteLength?: number }[];
  images?: { uri?: string; bufferView?: number; mimeType?: string }[];
  bufferViews?: { buffer?: number; byteOffset?: number; byteLength?: number }[];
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

function readGlb(bytes: Uint8Array): { json: GltfJson; bin: Uint8Array | null } {
  if (bytes.byteLength < 20) reject('corrupt', 'ملف GLB ناقص');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) reject('not-gltf', 'الملف مش GLB حقيقي');
  if (view.getUint32(4, true) !== 2) reject('unsupported-version', 'إصدار GLB غير مدعوم');
  if (view.getUint32(8, true) !== bytes.byteLength) reject('corrupt', 'حجم GLB لا يطابق رأس الملف، الملف تالف أو ناقص');
  let offset = 12;
  let json: GltfJson | null = null;
  let first = true;
  let binBytes = 0;
  let bin: Uint8Array | null = null;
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
      if (!bin) bin = bytes.subarray(start, end);
    }
    offset = end;
  }
  if (!json) reject('corrupt', 'GLB من غير وصف للنموذج');
  const declared = (json.buffers ?? []).reduce((sum, buffer) => sum + (buffer.uri ? 0 : (buffer.byteLength ?? 0)), 0);
  if (declared > binBytes) reject('corrupt', 'بيانات النموذج داخل GLB أقصر من المعلن');
  return { json, bin };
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


/** Reads width and height from the file header only. Returns null for formats the viewer cannot decode. */
export function imageDimensions(data: Uint8Array): { width: number; height: number; type: 'png' | 'jpeg' | 'webp' } | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && view.getUint32(12) === 0x49484452) {
    return { width: view.getUint32(16), height: view.getUint32(20), type: 'png' };
  }
  if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < data.length) {
      if (data[offset] !== 0xff) { offset += 1; continue; }
      const marker = data[offset + 1];
      if (marker === 0xff) { offset += 1; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { offset += 2; continue; }
      const length = view.getUint16(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7), type: 'jpeg' };
      }
      offset += 2 + length;
    }
    return null;
  }
  if (data.length >= 30 && view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) {
    const chunk = view.getUint32(12);
    if (chunk === 0x56503820) return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff, type: 'webp' };
    if (chunk === 0x5650384c) {
      const bits = view.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, type: 'webp' };
    }
    if (chunk === 0x56503858) {
      return { width: (data[24] | (data[25] << 8) | (data[26] << 16)) + 1, height: (data[27] | (data[28] << 8) | (data[29] << 16)) + 1, type: 'webp' };
    }
  }
  return null;
}

function decodeDataUriPrefix(uri: string): Uint8Array {
  const comma = uri.indexOf(',');
  const payload = uri.slice(comma + 1, comma + 1 + 4 * 65536); // first 192 KB is enough for any header
  const binary = atob(payload.slice(0, payload.length - (payload.length % 4)));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function imageHeaderBytes(json: GltfJson, bin: Uint8Array | null, image: { uri?: string; bufferView?: number }): Uint8Array | null {
  if (image.uri !== undefined) {
    try { return decodeDataUriPrefix(image.uri); } catch { return null; }
  }
  if (image.bufferView === undefined || !bin) return null;
  const view = json.bufferViews?.[image.bufferView];
  if (!view || (view.buffer ?? 0) !== 0) return null;
  const start = view.byteOffset ?? 0;
  const length = view.byteLength ?? 0;
  if (start < 0 || length <= 0 || start + length > bin.byteLength) return null;
  return bin.subarray(start, Math.min(start + length, start + 196608));
}

function measureTextures(json: GltfJson, bin: Uint8Array | null): { maxSide: number; bytes: number } {
  let maxSide = 0;
  let bytes = 0;
  for (const image of json.images ?? []) {
    const header = imageHeaderBytes(json, bin, image);
    const size = header ? imageDimensions(header) : null;
    if (!size) reject('unsupported-texture', 'نوع صورة داخل النموذج غير مدعوم أو تالف (المدعوم PNG وJPEG وWebP)');
    if (size.width < 1 || size.height < 1) reject('corrupt', 'أبعاد صورة داخل النموذج غير صالحة');
    maxSide = Math.max(maxSide, size.width, size.height);
    if (size.width > MODEL_MAX_TEXTURE_SIDE || size.height > MODEL_MAX_TEXTURE_SIDE) {
      reject('texture-too-large', `صورة داخل النموذج أكبر من ${MODEL_MAX_TEXTURE_SIDE}px، الجهاز مش هيقدر يعرضها`);
    }
    bytes += Math.round(size.width * size.height * 4 * 1.34);
    if (bytes > MODEL_MAX_TEXTURE_BYTES) {
      reject('texture-too-large', 'صور النموذج هتستهلك ذاكرة أكبر من المتاح على الجهاز');
    }
  }
  return { maxSide, bytes };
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
  let bin: Uint8Array | null = null;
  let json: GltfJson;
  if (format === 'glb') {
    const parsed = readGlb(bytes);
    json = parsed.json;
    bin = parsed.bin;
  } else {
    json = readGltfText(bytes);
  }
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
  const textures = measureTextures(json, bin);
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
    heavy: triangles > MODEL_HEAVY_TRIANGLES || textures.bytes > MODEL_HEAVY_TEXTURE_BYTES,
    maxTextureSide: textures.maxSide,
    textureBytes: textures.bytes,
    json,
  };
}

/** Normalises a glTF uri to a path relative to the .gltf folder. Returns null for anything unsafe. */
export function normalizeRelativeAssetPath(raw: string): string | null {
  let decoded = raw;
  try { decoded = decodeURIComponent(raw); } catch { return null; }
  decoded = decoded.replace(/\\/g, '/');
  if (!decoded || /^[a-z][a-z0-9+.-]*:/i.test(decoded) || decoded.startsWith('/') || decoded.includes('\u0000')) return null;
  const parts: string[] = [];
  for (const part of decoded.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (!parts.length) return null; // would leave the model folder
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.length ? parts.join('/') : null;
}

/**
 * Builds a self-contained .gltf from a .gltf plus the other files picked with it.
 * `files` is keyed by path relative to the .gltf folder (for a flat selection that is just the file name).
 * Ordinary relative folders (textures/a.png, ./model.bin) work. Absolute paths, URLs and paths that leave the model folder are refused.
 * When the exact path was not picked but exactly one picked file has the same name, that file is used.
 */
export function bundleGltfFiles(gltfBytes: Uint8Array, files: Map<string, Uint8Array>): Uint8Array {
  const json = readGltfText(gltfBytes);
  if (!json?.asset?.version) reject('not-gltf', 'الملف مش glTF صالح');
  const toBase64 = (data: Uint8Array) => {
    let binary = '';
    for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
    return btoa(binary);
  };
  const byPath = new Map<string, Uint8Array>();
  const byName = new Map<string, Uint8Array[]>();
  for (const [name, data] of files) {
    const path = normalizeRelativeAssetPath(name);
    if (!path) continue;
    byPath.set(path.toLowerCase(), data);
    const base = path.split('/').pop()!.toLowerCase();
    byName.set(base, [...(byName.get(base) ?? []), data]);
  }
  const embed = (entry: { uri?: string }, kind: 'buffer' | 'image') => {
    const uri = entry.uri;
    if (uri === undefined || uri.startsWith('data:')) return;
    const path = normalizeRelativeAssetPath(uri);
    if (!path) reject('external-resources', 'glTF بيشاور على مسار مطلق أو رابط أو خارج فولدر النموذج، مش مسموح.');
    let data = byPath.get(path.toLowerCase());
    if (!data) {
      const candidates = byName.get(path.split('/').pop()!.toLowerCase()) ?? [];
      if (candidates.length === 1) data = candidates[0];
      else if (candidates.length > 1) reject('external-resources', `في أكثر من ملف بنفس الاسم: ${path}. اختار فولدر النموذج كامل.`);
    }
    if (!data) reject('external-resources', `ملف ناقص: ${path}. اختاره مع ملف glTF أو اختار فولدر النموذج كامل.`);
    const lower = path.toLowerCase();
    const mime = kind === 'buffer' ? 'application/octet-stream' : lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : /\.jpe?g$/.test(lower) ? 'image/jpeg' : null;
    if (!mime) reject('unsupported-texture', `نوع صورة غير مدعوم: ${path}`);
    entry.uri = `data:${mime};base64,${toBase64(data)}`;
  };
  for (const buffer of json.buffers ?? []) embed(buffer, 'buffer');
  for (const image of json.images ?? []) embed(image, 'image');
  return new TextEncoder().encode(JSON.stringify(json));
}
