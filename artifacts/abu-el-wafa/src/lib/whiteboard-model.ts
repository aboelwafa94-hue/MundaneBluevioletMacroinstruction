export type WhiteboardCanvasMode = 'standard' | 'infinite';
export type WhiteboardOrientation = 'portrait' | 'landscape';
export type WhiteboardViewMode = 'fill' | 'stretch' | 'fit-page';
export type WhiteboardPattern = 'blank' | 'lined' | 'grid' | 'dotted';
export type WhiteboardLayout =
  | 'blank' | 'cover' | 'line' | 'grid' | 'dotted' | 'two-column' | 'cornell'
  | 'mind-map' | 'science-explanation' | 'comparison-interview';

export interface BoardImage {
  id: string;
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SolutionCover {
  id: string;
  kind: 'rect' | 'freeform';
  x: number;
  y: number;
  width: number;
  height: number;
  /** Absolute page-space points for freeform covers. */
  points?: number[];
  /** True reveals the original PDF area; annotations remain visible above it. */
  revealed: boolean;
}

export interface BoardExamCard {
  question: string;
  choices: string[];
  correctIndex: number | null;
  revealed: boolean;
  selectedIndex: number | null;
}

export interface WhiteboardTemplate {
  id: string;
  title: string;
  category: string;
  pattern?: WhiteboardPattern;
  paperColor: string;
  lineColor: string;
  spacing: number;
  margin: number;
  layout: WhiteboardLayout;
  canvasMode: WhiteboardCanvasMode;
  userCreated: boolean;
}

export interface WhiteboardPage {
  id: string;
  projectId: string;
  title: string;
  templateId: string;
  pattern: WhiteboardPattern;
  paperColor: string;
  lineColor: string;
  spacing: number;
  margin: number;
  layout: WhiteboardLayout;
  canvasMode: WhiteboardCanvasMode;
  width: number;
  height: number;
  /** Optional for backward compatibility with existing locally saved board pages. */
  orientation?: WhiteboardOrientation;
  /** Optional for backward compatibility; old pages open using Fit Page. */
  viewMode?: WhiteboardViewMode;
  sourceDocId?: string;
  sourcePage?: number;
  images: BoardImage[];
  /** Covers are lesson-project objects; they never alter the source PDF. */
  solutionCovers?: SolutionCover[];
  examCard?: BoardExamCard | null;
}

export interface WhiteboardProject {
  id: string;
  title: string;
  sourceDocId: string | null;
  pageIds: string[];
  activePageId: string;
  scrollTop: number;
  scrollLeft: number;
  swipeToAdd: boolean;
  canvasMode: WhiteboardCanvasMode;
  customTemplates: WhiteboardTemplate[];
  createdAt: number;
  updatedAt: number;
}

const PAPER = '#fffdf8';
const RULE = '#d8e2e6';

export const WHITEBOARD_TEMPLATES: WhiteboardTemplate[] = [
  { id: 'blank', title: 'فارغة', category: 'Basic', pattern: 'blank', paperColor: PAPER, lineColor: RULE, spacing: 28, margin: 34, layout: 'blank', canvasMode: 'standard', userCreated: false },
  { id: 'cover', title: 'غلاف', category: 'Basic', pattern: 'blank', paperColor: '#f4f0e6', lineColor: '#b9d2dc', spacing: 28, margin: 52, layout: 'cover', canvasMode: 'standard', userCreated: false },
  { id: 'line', title: 'مسطرة', category: 'Basic', pattern: 'lined', paperColor: PAPER, lineColor: '#c8d9e4', spacing: 28, margin: 34, layout: 'line', canvasMode: 'standard', userCreated: false },
  { id: 'grid', title: 'شبكة مربعات', category: 'Basic', pattern: 'grid', paperColor: PAPER, lineColor: '#d5e0e2', spacing: 24, margin: 32, layout: 'grid', canvasMode: 'standard', userCreated: false },
  { id: 'dotted', title: 'منقطة', category: 'Basic', pattern: 'dotted', paperColor: PAPER, lineColor: '#bdcbd0', spacing: 24, margin: 32, layout: 'dotted', canvasMode: 'standard', userCreated: false },
  { id: 'two-column', title: 'مقارنة بعمودين', category: 'Lesson', pattern: 'blank', paperColor: PAPER, lineColor: RULE, spacing: 28, margin: 34, layout: 'two-column', canvasMode: 'standard', userCreated: false },
  { id: 'cornell', title: 'ملاحظات كورنيل', category: 'Lesson', pattern: 'lined', paperColor: PAPER, lineColor: '#c8d9e4', spacing: 28, margin: 34, layout: 'cornell', canvasMode: 'standard', userCreated: false },
  { id: 'mind-map', title: 'خريطة ذهنية', category: 'Lesson', pattern: 'blank', paperColor: PAPER, lineColor: '#c8d9e4', spacing: 28, margin: 34, layout: 'mind-map', canvasMode: 'infinite', userCreated: false },
  { id: 'science-explanation', title: 'شرح علمي', category: 'Science', pattern: 'lined', paperColor: PAPER, lineColor: '#c8d9e4', spacing: 32, margin: 44, layout: 'science-explanation', canvasMode: 'standard', userCreated: false },
  { id: 'comparison-interview', title: 'مقارنة / مقابلة', category: 'Lesson', pattern: 'blank', paperColor: PAPER, lineColor: RULE, spacing: 30, margin: 44, layout: 'comparison-interview', canvasMode: 'standard', userCreated: false },
];

export function createWhiteboardId(prefix = 'board'): string {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${id}`;
}

export function createWhiteboardPage(
  projectId: string,
  template: WhiteboardTemplate = WHITEBOARD_TEMPLATES[0],
  id = createWhiteboardId('page'),
  sourceRef: { docId: string; page: number } | null = null,
): WhiteboardPage {
  const canvasMode = template.canvasMode;
  const pattern = template.pattern ?? (template.layout === 'line' || template.layout === 'cornell' ? 'lined' : template.layout === 'grid' ? 'grid' : template.layout === 'dotted' ? 'dotted' : 'blank');
  const width = canvasMode === 'infinite' ? 2400 : 612;
  const height = canvasMode === 'infinite' ? 1600 : 792;
  return {
    id, projectId, title: template.title, templateId: template.id,
    pattern, paperColor: template.paperColor, lineColor: template.lineColor,
    spacing: template.spacing, margin: template.margin, layout: template.layout, canvasMode,
    width, height, orientation: width >= height ? 'landscape' : 'portrait', viewMode: 'fill',
    ...(sourceRef ? { sourceDocId: sourceRef.docId, sourcePage: sourceRef.page } : {}),
    images: [],
  };
}

export function resolveWhiteboardOrientation(page: Pick<WhiteboardPage, 'orientation' | 'width' | 'height'>): WhiteboardOrientation {
  return page.orientation ?? (page.width >= page.height ? 'landscape' : 'portrait');
}

export function resolveWhiteboardViewMode(page: Pick<WhiteboardPage, 'viewMode'>): WhiteboardViewMode {
  return page.viewMode ?? 'fill';
}

export function createWhiteboardProject(
  id: string,
  title: string,
  firstPage: WhiteboardPage,
  sourceDocId: string | null = null,
  now = Date.now(),
): WhiteboardProject {
  return {
    id, title: title.trim() || 'شرح جديد', sourceDocId,
    pageIds: [firstPage.id], activePageId: firstPage.id, scrollTop: 0, scrollLeft: 0,
    swipeToAdd: true, canvasMode: firstPage.canvasMode, customTemplates: [],
    createdAt: now, updatedAt: now,
  };
}

export function addWhiteboardPage(project: WhiteboardProject, page: WhiteboardPage): WhiteboardProject {
  if (project.pageIds.includes(page.id)) return project;
  const activeIndex = Math.max(0, project.pageIds.indexOf(project.activePageId));
  const pageIds = [...project.pageIds];
  pageIds.splice(activeIndex + 1, 0, page.id);
  return { ...project, pageIds, activePageId: page.id, scrollTop: 0, scrollLeft: 0, updatedAt: Date.now() };
}

export function duplicateWhiteboardPage(
  project: WhiteboardProject,
  source: WhiteboardPage,
  id = createWhiteboardId('page'),
): WhiteboardPage {
  return {
    ...source,
    id,
    title: `${source.title} — نسخة`,
    images: (source.images ?? []).map((image) => ({ ...image, id: createWhiteboardId('image') })),
    solutionCovers: (source.solutionCovers ?? []).map((cover) => ({ ...cover, id: createWhiteboardId('cover'), points: cover.points ? [...cover.points] : undefined })),
    examCard: source.examCard ? { ...source.examCard, choices: [...source.examCard.choices] } : source.examCard,
  };
}

export function reorderWhiteboardPage(project: WhiteboardProject, from: number, to: number): WhiteboardProject {
  if (from < 0 || from >= project.pageIds.length || to < 0 || to >= project.pageIds.length || from === to) return project;
  const pageIds = [...project.pageIds];
  const [moved] = pageIds.splice(from, 1);
  pageIds.splice(to, 0, moved);
  return { ...project, pageIds, updatedAt: Date.now() };
}

export function deleteWhiteboardPage(project: WhiteboardProject, pageId: string): WhiteboardProject {
  if (project.pageIds.length <= 1 || !project.pageIds.includes(pageId)) return project;
  const deletedIndex = project.pageIds.indexOf(pageId);
  const pageIds = project.pageIds.filter((id) => id !== pageId);
  const activePageId = project.activePageId === pageId
    ? pageIds[Math.min(deletedIndex, pageIds.length - 1)]
    : project.activePageId;
  return { ...project, pageIds, activePageId, scrollTop: 0, scrollLeft: 0, updatedAt: Date.now() };
}

export function whiteboardAnnotationKey(projectId: string, pageId: string): string {
  return `${projectId}::whiteboard::${pageId}`;
}
