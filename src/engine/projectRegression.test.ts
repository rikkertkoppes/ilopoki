import { expect, it } from 'vitest';

import { geometryKey } from './glaze';
import { defaultMoldSettings, exampleProject } from './nodes';
import { readProject, serializeProject } from './project';

it('preserves mold invalidation through save and reload', () => {
    const state = exampleProject();
    const source = state.roots[0];
    state.recipe = {
        sourceId: source.id,
        source: geometryKey(source),
        settings: defaultMoldSettings,
    };
    source.children[0].radius += 10;
    const restored = readProject(serializeProject(state));
    expect(restored.recipe?.source).toBe(state.recipe.source);
    expect(restored.recipe?.source).not.toBe(geometryKey(restored.roots[0]));
});

it('explains invalid files without exposing schema JSON', () => {
    expect(() => readProject('{')).toThrow('not valid JSON');
    expect(() =>
        readProject('{"format":"invalid-project","version":99}'),
    ).toThrow('not a valid ilo poki project');
});
