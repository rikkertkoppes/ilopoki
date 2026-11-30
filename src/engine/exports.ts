import { type ZipEntry, moldFiles, moldZip, zip } from './kernels/kitExport.js';
import { fabricationMesh } from './kernels/sheets.js';
import { binarySTL } from './kernels/stl.js';
import { serializeProject } from './project';
import type { FabricationPart, MeshData, ProjectState, Scene } from './types';

export function stlBlob(mesh: MeshData[]) {
    const data = binarySTL(mesh);
    if (!data) throw Error('Add a surface with nonzero area to export STL.');
    return new Blob([data], { type: 'model/stl' });
}

export function projectBlob(state: ProjectState) {
    return new Blob([serializeProject(state)], { type: 'application/json' });
}

export function exportBundle(state: ProjectState, scene: Scene) {
    if (scene.errors.length) throw Error(scene.errors.join('\n'));
    const encoder = new TextEncoder();
    const entries: ZipEntry[] = [
        ['object/', new Uint8Array()],
        ['molds/', new Uint8Array()],
        ['forms/', new Uint8Array()],
        ['ilopoki-project.json', encoder.encode(serializeProject(state))],
    ];
    for (const [id, meshes] of scene.objects) {
        const node = state.roots.find((n) => n.id === id)!;
        const label = (node.label ?? `${node.type}-${node.number ?? 1}`)
            .replace(/[^a-z0-9_-]+/gi, '-')
            .slice(0, 80);
        const data = binarySTL(meshes);
        if (!data) throw Error('No printable geometry for ' + label);
        entries.push([`object/${label}-${id}.stl`, new Uint8Array(data)]);
    }
    if (scene.kit)
        for (const forms of [false, true])
            for (const [name, bytes] of moldFiles(scene.kit, forms))
                if (forms || name !== 'assembly.txt')
                    entries.push([(forms ? 'forms/' : 'molds/') + name, bytes]);
    return zip(entries);
}

export function exportPart(part: FabricationPart) {
    return stlBlob([fabricationMesh(part)]);
}

export function exportMolds(scene: Scene, forms: boolean) {
    if (!scene.kit) throw Error('Generate a mold first.');
    return moldZip(scene.kit, forms);
}
