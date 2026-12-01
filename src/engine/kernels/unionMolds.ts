import type { MoldSettings, Triangles } from '../types';
import { MoldMeshingError, meshSections } from './meshSections';
import { generateMolds } from './molds';
import { checkRadialSplit } from './pullClearance';

/** Release feasibility is independent of the current ring-based cavity mesher. */
export function generateUnionMolds(
    mesh: Triangles,
    settings: Partial<MoldSettings> = {},
) {
    try {
        return generateMolds(meshSections(mesh), settings, mesh);
    } catch (error) {
        if (!(error instanceof MoldMeshingError)) throw error;
        const low = mesh.reduce(
            (z, triangle) => Math.min(z, ...triangle.map((p) => p[2])),
            Infinity,
        );
        const foot = mesh.flat().filter((p) => Math.abs(p[2] - low) < 1e-6);
        const center = [0, 1].map(
            (axis) =>
                (Math.min(...foot.map((p) => p[axis])) +
                    Math.max(...foot.map((p) => p[axis]))) /
                2,
        );
        center.push(0);
        for (
            let count = settings.count || 2;
            count <= (settings.count || 12);
            count++
        ) {
            for (let k = 0; k < 24; k++) {
                const phase = (k * 2 * Math.PI) / (24 * count);
                if (checkRadialSplit(mesh, center, count, phase).clear) {
                    throw new MoldMeshingError(
                        `Pull-direction check passes for ${count} pieces with a ${Number(((phase * 180) / Math.PI).toFixed(2))}° split angle. Mold generation is still limited by the cavity mesher: it cannot yet preserve this union's multiple contours. The design is not rejected for an undercut.`,
                    );
                }
            }
        }
        throw Error(
            'No tested radial split clears the model along every sector’s pull direction. Try another parting layout or change the undercut.',
        );
    }
}
