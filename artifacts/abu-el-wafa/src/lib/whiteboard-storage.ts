import {
  createDoc,
  deleteDoc,
  getDoc,
  getWhiteboardPages,
  getWhiteboardProject,
  listLegacyBoardAnnotations,
  saveWhiteboardProject,
  updateDoc,
  uid,
  type DocMeta,
} from '@/lib/db';
import {
  createWhiteboardPage,
  createWhiteboardProject,
  WHITEBOARD_TEMPLATES,
  type WhiteboardPage,
  type WhiteboardProject,
} from '@/lib/whiteboard-model';

export interface OpenWhiteboardResult {
  project: WhiteboardProject;
  pages: WhiteboardPage[];
  doc: DocMeta;
}

function boardDocId(sourceDocId?: string | null) {
  return sourceDocId ? `whiteboard-${sourceDocId}` : uid();
}

function boardTitle(title: string, sourceDocId?: string | null) {
  const clean = title.replace(/\.(pdf|pptx)$/i, '').trim();
  return sourceDocId ? `${clean || 'مستند'} — السبورة` : (clean || 'سبورة شرح جديدة');
}

function makeDoc(project: WhiteboardProject, folderId: string | null, sourceDocId?: string | null, existing?: DocMeta): DocMeta {
  const now = Date.now();
  return {
    id: project.id,
    kind: 'note',
    title: project.title,
    createdAt: existing?.createdAt ?? project.createdAt ?? now,
    updatedAt: now,
    openedAt: now,
    favorite: existing?.favorite ?? false,
    folderId: existing?.folderId ?? folderId,
    pageCount: project.pageIds.length,
    size: 0,
    thumbnail: existing?.thumbnail ?? null,
    lastPage: Math.max(1, project.pageIds.indexOf(project.activePageId) + 1),
    whiteboard: true,
    whiteboardSourceDocId: sourceDocId ?? null,
  };
}

async function readResult(id: string): Promise<OpenWhiteboardResult | undefined> {
  const [project, doc] = await Promise.all([getWhiteboardProject(id), getDoc(id)]);
  if (!project || !doc?.whiteboard) return undefined;
  const pages = await getWhiteboardPages(id);
  const byId = new Map(pages.map((page) => [page.id, page]));
  const ordered = project.pageIds.map((pageId) => byId.get(pageId)).filter((page): page is WhiteboardPage => Boolean(page));
  if (!ordered.length) return undefined;
  return { project, pages: ordered, doc };
}

/** Creates a local, independently navigable board. Existing PDF data is only read, never moved or deleted. */
export async function createWhiteboard(title = 'سبورة شرح جديدة', folderId: string | null = null): Promise<OpenWhiteboardResult> {
  const id = boardDocId();
  const firstPage = createWhiteboardPage(id, WHITEBOARD_TEMPLATES[0]);
  const project = createWhiteboardProject(id, title, firstPage);
  const doc = makeDoc(project, folderId);
  await createDoc(doc);
  try {
    await saveWhiteboardProject(project, [firstPage]);
  } catch (error) {
    await deleteDoc(id);
    throw error;
  }
  return { project, pages: [firstPage], doc };
}

/** Reopens or creates one companion board for a PDF, without changing the PDF's reading state. */
export async function openOrCreatePdfWhiteboard(
  source: Pick<DocMeta, 'id' | 'title' | 'folderId'>,
  sourcePage = 1,
  sourcePageSizes: Array<{ width: number; height: number }> = [],
): Promise<OpenWhiteboardResult> {
  const sourceMeta = await getDoc(source.id);
  let id = sourceMeta?.whiteboardProjectId || boardDocId(source.id);
  const collision = await getDoc(id);
  if (collision && !collision.whiteboard) id = uid();
  if (sourceMeta && sourceMeta.whiteboardProjectId !== id) {
    await updateDoc(source.id, { whiteboardProjectId: id }, true);
  }
  const existing = await readResult(id);
  if (existing) return existing;

  const oldBoardDoc = await getDoc(id);
  const legacy = await listLegacyBoardAnnotations(source.id);
  const templates = WHITEBOARD_TEMPLATES;
  const pages = legacy.length
    ? legacy.map(({ page, objects }) => {
      const boardPage = createWhiteboardPage(id, templates[0], `legacy-page-${page}`, { docId: source.id, page });
      const sourceSize = sourcePageSizes[page - 1];
      if (sourceSize && Number.isFinite(sourceSize.width) && Number.isFinite(sourceSize.height)) {
        boardPage.width = sourceSize.width;
        boardPage.height = sourceSize.height;
      }
      return { page: boardPage, objects };
    })
    : [{
      page: {
        ...createWhiteboardPage(id, templates[0], undefined, { docId: source.id, page: Math.max(1, sourcePage) }),
        ...(sourcePageSizes[sourcePage - 1] && Number.isFinite(sourcePageSizes[sourcePage - 1].width) && Number.isFinite(sourcePageSizes[sourcePage - 1].height)
          ? { width: sourcePageSizes[sourcePage - 1].width, height: sourcePageSizes[sourcePage - 1].height }
          : {}),
      },
      objects: [],
    }];
  const orderedPages = pages.map((entry) => entry.page);
  const project = createWhiteboardProject(id, boardTitle(source.title, source.id), orderedPages[0], source.id);
  project.pageIds = orderedPages.map((page) => page.id);
  const doc = makeDoc(project, source.folderId, source.id, oldBoardDoc);

  if (oldBoardDoc?.whiteboard) await updateDoc(id, doc);
  else await createDoc(doc);
  try {
    await saveWhiteboardProject(project, orderedPages, pages.map(({ page, objects }) => [page.id, objects]));
  } catch (error) {
    await deleteDoc(id);
    throw error;
  }
  return { project, pages: orderedPages, doc };
}

/** Gets the companion-project page for a PDF page, creating only project metadata when needed. */
export async function openPdfLessonPage(
  source: Pick<DocMeta, 'id' | 'title' | 'folderId'>,
  sourcePage: number,
  sourcePageSizes: Array<{ width: number; height: number }> = [],
) {
  const opened = await openOrCreatePdfWhiteboard(source, sourcePage, sourcePageSizes);
  const existing = opened.pages.find((page) => page.sourceDocId === source.id && page.sourcePage === sourcePage);
  if (existing) return { ...opened, page: existing };

  const page = createWhiteboardPage(opened.project.id, WHITEBOARD_TEMPLATES[0], uid(), { docId: source.id, page: sourcePage });
  const sourceSize = sourcePageSizes[sourcePage - 1];
  if (sourceSize && Number.isFinite(sourceSize.width) && Number.isFinite(sourceSize.height)
    && sourceSize.width > 0 && sourceSize.height > 0) {
    page.width = sourceSize.width;
    page.height = sourceSize.height;
  }
  const project = {
    ...opened.project,
    pageIds: [...opened.project.pageIds, page.id],
    activePageId: page.id,
    updatedAt: Date.now(),
  };
  const pages = [...opened.pages, page];
  await saveWhiteboardProject(project, pages);
  await updateDoc(project.id, { pageCount: project.pageIds.length, lastPage: project.pageIds.length, updatedAt: project.updatedAt }, true);
  return { ...opened, project, pages, page, doc: makeDoc(project, source.folderId, source.id, opened.doc) };
}

export async function saveWhiteboardSnapshot(project: WhiteboardProject, pages: WhiteboardPage[]) {
  const timestamped = { ...project, updatedAt: Date.now() };
  await saveWhiteboardProject(timestamped, pages);
  const meta = await getDoc(project.id);
  if (meta?.whiteboard) {
    await updateDoc(project.id, {
      title: timestamped.title,
      pageCount: timestamped.pageIds.length,
      lastPage: Math.max(1, timestamped.pageIds.indexOf(timestamped.activePageId) + 1),
      openedAt: Date.now(),
      whiteboardSourceDocId: timestamped.sourceDocId,
    }, true);
  }
}
