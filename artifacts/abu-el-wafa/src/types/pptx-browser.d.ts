declare module 'pptx-browser' {
  export interface PptxSlideSize {
    cx: number;
    cy: number;
  }

  export interface PptxInfo {
    slideCount: number;
    width: number;
    height: number;
    widthEmu: number;
    heightEmu: number;
    aspectRatio: number;
  }

  export interface PptxSlideTransition {
    type: string;
    duration: number;
    dir: string;
  }

  export type PptxLoadProgress = (progress: number, message: string) => void;

  export class PptxWriter {
    addImage(
      slideIndex: number,
      imageBytes: Uint8Array,
      mimeType?: string,
      rect?: { x?: number; y?: number; w?: number; h?: number },
    ): Promise<this>;
    save(): Promise<Uint8Array>;
  }

  export class PptxRenderer {
    slideCount: number;
    slideSize: PptxSlideSize;
    load(source: File | Blob | ArrayBuffer | Uint8Array, onProgress?: PptxLoadProgress): Promise<void>;
    renderSlide(slideIndex: number, canvas: HTMLCanvasElement | OffscreenCanvas, width?: number): Promise<void>;
    getTransition(slideIndex: number): PptxSlideTransition | null;
    getInfo(): PptxInfo;
    edit(): PptxWriter;
    toPdf(options?: {
      width?: number;
      dpi?: number;
      quality?: number;
      slides?: number[];
      onProgress?: (done: number, total: number) => void;
    }): Promise<Uint8Array>;
    destroy(): void;
  }

  export function exportToPdf(
    renderer: Pick<PptxRenderer, 'slideCount' | 'slideSize' | 'renderSlide'>,
    options?: {
      width?: number;
      dpi?: number;
      quality?: number;
      slides?: number[];
      onProgress?: (done: number, total: number) => void;
    },
  ): Promise<Uint8Array>;
}

declare module 'pptx-browser/animation' {
  import type { PptxSlideTransition } from 'pptx-browser';
  export function renderTransitionFrame(
    outCtx: CanvasRenderingContext2D,
    fromCanvas: HTMLCanvasElement,
    toCanvas: HTMLCanvasElement,
    transition: PptxSlideTransition,
    progress: number,
  ): void;
}
