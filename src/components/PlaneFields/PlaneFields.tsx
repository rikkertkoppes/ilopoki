import type { GeometryNode, NodePatch, Studio } from '@/hooks/useStudio';

import { NumberField } from '../NumberField/NumberField';

import styles from './PlaneFields.module.css';

const presets = ['xy', 'yx', 'xz', 'zx', 'yz', 'zy'];

function axisVector(axis: string) {
    return ['x', 'y', 'z'].map((name) => Number(name === axis));
}

export function PlaneFields({
    node,
    patch,
    studio,
}: {
    node: GeometryNode;
    patch: (patch: NodePatch) => void;
    studio: Studio;
}) {
    const preset =
        presets.find(
            (pair) =>
                axisVector(pair[0]).every((v, i) => v === node.planeU[i]) &&
                axisVector(pair[1]).every((v, i) => v === node.planeV[i]),
        ) ?? '';
    return (
        <div className={styles.fields}>
            <label>
                Plane{' '}
                <select
                    value={preset}
                    onChange={(event) => {
                        const pair = event.target.value;
                        if (pair)
                            patch({
                                planeU: axisVector(pair[0]),
                                planeV: axisVector(pair[1]),
                            });
                    }}
                >
                    <option value="">Custom</option>
                    {presets.map((pair) => (
                        <option key={pair} value={pair}>
                            {pair.toUpperCase()}
                        </option>
                    ))}
                </select>
            </label>
            {(['planeU', 'planeV'] as const).map((key, index) => (
                <fieldset key={key}>
                    <legend>Vector {index + 1}</legend>
                    {['X', 'Y', 'Z'].map((axis, i) => (
                        <NumberField
                            key={axis}
                            label={axis}
                            ariaLabel={`Plane vector ${index + 1} ${axis}`}
                            compact
                            value={node[key][i]}
                            onEditStart={studio.beginEdit}
                            onEditEnd={studio.endEdit}
                            onChange={(value) => {
                                const vector = [...node[key]];
                                vector[i] = value;
                                patch({ [key]: vector });
                            }}
                        />
                    ))}
                </fieldset>
            ))}
            <p>
                {node.type === 'planar'
                    ? 'Point = u × vector 1 + (f(u) + offset) × vector 2. Use ZX for a lathe height/radius profile.'
                    : 'Vector 1 and vector 2 define the radial plane.'}
            </p>
        </div>
    );
}
