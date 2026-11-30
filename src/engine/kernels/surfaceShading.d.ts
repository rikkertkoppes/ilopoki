import type { Rows, Triangles } from '../types';

export function shadedGeometry(
    rows: Rows | null,
    triangles: Triangles | null,
): { vertices: Float32Array; indices: Uint32Array; wire: Uint32Array | null };
