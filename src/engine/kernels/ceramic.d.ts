import type { MeshData, Rows, Triangles, Vector } from '../types';

export function ceramicSkin(
    rows: Rows,
    closed: boolean,
    thickness: number,
    closeTop?: boolean,
): MeshData[];
export function cap(ring: Vector[]): Triangles;
export function sub(a: Vector, b: Vector): Vector;
export function cross(a: Vector, b: Vector): Vector;
export function dot(a: Vector, b: Vector): number;
export function unit(a: Vector): Vector;
export function mix(a: number, b: number, t: number): number;
