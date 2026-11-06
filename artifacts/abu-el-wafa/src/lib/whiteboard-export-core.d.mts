export interface WhiteboardPdfImagePage {
  jpeg: Uint8Array;
  pixelWidth: number;
  pixelHeight: number;
  pageWidth: number;
  pageHeight: number;
}

export function makeImagePdf(pages: WhiteboardPdfImagePage[]): Uint8Array;
export function makeZip(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array;
