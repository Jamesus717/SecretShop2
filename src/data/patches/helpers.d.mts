export type ChangeKind = 'buff' | 'nerf' | 'rework' | 'neutral';
export interface Segment { text: string; bold: boolean }
export interface ParsedChange { stat: string; direction: 'up' | 'down' | null; from: number; to: number }
export function cleanNote(raw: string | null | undefined): string;
export function toSegments(text: string): Segment[];
export function parseChange(text: string): ParsedChange | null;
export function magnitudeFor(from: number, to: number): 1 | 2 | 3;
export function statPolarity(stat: string): 'higherBetter' | 'lowerBetter';
export function classifyLine(text: string): { kind: ChangeKind; magnitude: 1 | 2 | 3; directional: boolean };

export interface LineLike { text?: string; heading?: boolean; kind: ChangeKind; magnitude: 1 | 2 | 3; layer?: string }
export interface SummaryLike { buff: number; nerf: number; rework: number; neutral: number; score: number }
export interface Score { buff: number; nerf: number; rework: number; net: number }
export type VerdictName = 'buffed' | 'nerfed' | 'reworked' | 'mixed';
export function summarise(lines: LineLike[]): SummaryLike;
export function heroLines<L extends LineLike>(h: { notes: L[]; talents: L[]; abilities: { lines: L[] }[] }): L[];
export function scoreLines(lines: LineLike[]): Score;
export function verdictFor(score: Score): VerdictName;
/** Lay a follow-up patch on its base: follow-up lines go after the base lines, tagged `layer: tag`. Pure. */
export function mergeLayer<T extends { general: unknown[]; heroes: unknown[]; items: unknown[] }>(base: T, layer: T, tag: string): T;
export interface LayerCounts { general: number; heroes: number; items: number; neutralItems: number; neutralCreeps: number; lines: number }
export function layerCounts(layer: { general: unknown[]; heroes: unknown[]; items: unknown[]; neutral_items: unknown; neutral_creeps: unknown }): LayerCounts;
