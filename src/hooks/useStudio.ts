'use client';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';

import {
    type Command,
    type GeometryNode,
    type MoldSettings,
    type ProjectState,
    type ViewState,
    argumentCandidates,
    cloneGraph,
    createNode,
    createSceneEngine,
    defaultMoldSettings,
    emptyProject,
    exportBundle,
    exportMolds,
    exportPart,
    flatten,
    geometryKey,
    moldSettingsSchema,
    nodeKind,
    nodeName,
    projectBlob,
    readProject,
    referenceInfo,
    serializeProject,
    stlBlob,
    takesArguments,
    toolDescriptions,
} from '@/engine';
import { downloadFile } from '@/services/download';

import { editorReducer, initialEditor } from './editorState';

export type {
    GeometryNode,
    NodeType,
    NodePatch,
    Scene,
    ViewState,
    MoldSettings,
    DisplayMesh,
} from '@/engine';
export {
    nodeName,
    nodeKind,
    toolDescriptions,
    referenceInfo,
    takesArguments,
    defaultMoldSettings,
};
const storageKey = 'ilopoki-project-v1';

export function useStudio() {
    const [state, dispatch] = useReducer(
        editorReducer,
        undefined,
        initialEditor,
    );
    const [fitRequest, requestFit] = useState(0);
    const engine = useMemo(() => createSceneEngine(), []);
    const {
        roots,
        references,
        selection,
        hidden,
        shownProfiles,
        spreads,
        recipe,
        viewport: { wire },
    } = state.project;
    const scene = useMemo(
        () =>
            engine.build({
                roots,
                references,
                selection,
                hidden,
                shownProfiles,
                spreads,
                recipe,
                viewport: { wire },
            }),
        [
            engine,
            roots,
            references,
            selection,
            hidden,
            shownProfiles,
            spreads,
            recipe,
            wire,
        ],
    );
    const all = useMemo(
        () =>
            flatten([
                ...state.project.roots,
                ...state.project.references,
                ...scene.generated,
            ]),
        [state.project.roots, state.project.references, scene.generated],
    );
    const selected = all.filter((n) => state.project.selection.includes(n.id));
    const projectRef = useRef(state.project);
    useEffect(() => {
        projectRef.current = state.project;
    }, [state.project]);
    useEffect(() => {
        try {
            const saved = localStorage.getItem(storageKey);
            const legacy = localStorage.getItem('forma-v1');
            let project: ProjectState;
            if (saved) project = readProject(saved);
            else if (legacy) {
                const old = JSON.parse(legacy);
                project = readProject(
                    JSON.stringify({
                        ...old,
                        format: 'forma-project',
                        version: 1,
                        units: 'mm',
                        selection: old.sel,
                        mold: old.recipe
                            ? {
                                  sourceId: old.recipe.sourceId,
                                  ...old.recipe.settings,
                                  generated: true,
                              }
                            : undefined,
                    }),
                );
            } else project = projectRef.current;
            dispatch({ type: 'load', project });
        } catch (error) {
            dispatch({ type: 'load', project: projectRef.current });
            dispatch({
                type: 'message',
                message:
                    'Could not restore saved project: ' +
                    (error instanceof Error ? error.message : String(error)),
            });
        }
    }, []);
    useEffect(() => {
        if (!state.loaded) return;
        const timer = setTimeout(() => {
            try {
                localStorage.setItem(
                    storageKey,
                    serializeProject(state.project),
                );
            } catch {
                dispatch({
                    type: 'message',
                    message:
                        'Could not save changes in this browser. Use Save project.',
                });
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [state.project, state.loaded]);
    useEffect(() => {
        function flush() {
            try {
                localStorage.setItem(
                    storageKey,
                    serializeProject(projectRef.current),
                );
            } catch {
                /* The regular save effect reports storage failures. */
            }
        }

        window.addEventListener('pagehide', flush);
        return () => window.removeEventListener('pagehide', flush);
    }, []);
    useEffect(() => {
        function onKey(event: KeyboardEvent) {
            if (
                !(event.ctrlKey || event.metaKey) ||
                event.key.toLowerCase() !== 'z' ||
                (event.target instanceof HTMLElement &&
                    event.target.closest(
                        'input,textarea,select,[contenteditable]',
                    ))
            )
                return;
            event.preventDefault();
            dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
        }

        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    function command(command: Command) {
        dispatch({ type: 'command', command });
        if (command.type === 'add' && command.kind in referenceInfo)
            requestFit((value) => value + 1);
    }

    async function attempt(action: () => void | Promise<void>) {
        try {
            await action();
        } catch (error) {
            dispatch({
                type: 'message',
                message: error instanceof Error ? error.message : String(error),
            });
        }
    }

    function generateMold(sourceId: number, settings: MoldSettings) {
        void attempt(() => {
            moldSettingsSchema.parse(settings);
            const source = state.project.roots.find((n) => n.id === sourceId);
            if (!source) throw Error('Choose a vase exterior.');
            const effective = cloneGraph(state.project.roots).resolve(source);
            if (!effective) throw Error('The source contains a missing clone.');
            const project = {
                ...state.project,
                recipe: { sourceId, source: geometryKey(effective), settings },
                spreads: { plaster: 200, forms: 30 },
                selection: [-1],
                hidden: state.project.hidden.filter((id) => id > 0),
            };
            const preview = engine.build(project);
            if (!preview.kit) throw Error(preview.errors.join('\n'));
            project.hidden.push(
                ...flatten(preview.generated)
                    .filter((n) => n.part?.name === 'base-floor-blank')
                    .map((n) => n.id),
            );
            dispatch({ type: 'replace', project });
            requestFit((value) => value + 1);
        });
    }

    return {
        state,
        scene,
        fitRequest,
        all,
        selected,
        command,
        beginEdit: () => dispatch({ type: 'beginEdit' }),
        endEdit: () => dispatch({ type: 'endEdit' }),
        select: (id: number | null, multiple = false) =>
            dispatch({ type: 'select', id, multiple }),
        setViewport: (viewport: ViewState) =>
            dispatch({ type: 'viewport', viewport }),
        undo: () => dispatch({ type: 'undo' }),
        redo: () => dispatch({ type: 'redo' }),
        newProject: () =>
            dispatch({
                type: 'replace',
                project: {
                    ...emptyProject(),
                    references: [createNode('ruler', 1, { t: [-150, 0, 0] })],
                },
            }),
        openProject: (file: File) =>
            attempt(async () => {
                dispatch({
                    type: 'replace',
                    project: readProject(await file.text()),
                });
            }),
        saveProject: () =>
            attempt(() =>
                downloadFile(
                    projectBlob(state.project),
                    'ilopoki-project.json',
                ),
            ),
        exportProject: () =>
            attempt(() =>
                downloadFile(
                    exportBundle(state.project, scene),
                    'ilopoki-project.zip',
                ),
            ),
        exportObject: (node: GeometryNode) =>
            attempt(() =>
                downloadFile(
                    node.part
                        ? exportPart(node.part)
                        : stlBlob(scene.objects.get(node.id) ?? []),
                    (node.part?.name ?? nodeName(node)) + '.stl',
                ),
            ),
        exportGroup: (forms: boolean) =>
            attempt(() =>
                downloadFile(
                    exportMolds(scene, forms),
                    forms
                        ? 'ilopoki-printable-forms.zip'
                        : 'ilopoki-gypsum-pieces.zip',
                ),
            ),
        candidates: (target: GeometryNode) =>
            argumentCandidates(state.project, target),
        cloneCandidates: (node: GeometryNode) => {
            const graph = cloneGraph([
                ...state.project.roots,
                ...state.project.references,
                ...scene.generated,
            ]);
            return all.filter((source) => !graph.depends(source, node));
        },
        generateMold,
        clearMessage: () => dispatch({ type: 'message', message: '' }),
    };
}

export type Studio = ReturnType<typeof useStudio>;
