import type { AnnObj, SolutionCoverObj } from './annotations';

export function solutionCoverProgress(cover: Pick<SolutionCoverObj, 'revealed' | 'revealProgress'>): number;
export function solutionCoverProgressAfterDrag(startProgress: number, deltaY: number, coverHeight: number): number;
export function setSolutionCoverProgress(objects: AnnObj[], id: string, progress: number): AnnObj[];
export function setAllSolutionCoversProgress(objects: AnnObj[], progress: number): AnnObj[];
export function toggledSolutionCover(cover: SolutionCoverObj): SolutionCoverObj;
