import type { MoldKit } from '../types';

export type ZipEntry = [string, Uint8Array<ArrayBuffer>];
export function zip(files: ZipEntry[]): Blob;
export function moldFiles(kit: MoldKit, forms: boolean): ZipEntry[];
export function moldZip(kit: MoldKit, forms: boolean): Blob;
