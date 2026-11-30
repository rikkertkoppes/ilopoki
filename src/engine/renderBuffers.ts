import { shadedGeometry } from './kernels/surfaceShading.js';
import type { MeshData } from './types';

export function meshBuffers(mesh: MeshData) {
    return shadedGeometry(mesh.rows ?? null, mesh.triangles ?? null);
}
