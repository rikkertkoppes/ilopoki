import { useState } from 'react';

import {
    type GeometryNode,
    type NodePatch,
    type Studio,
    nodeKind,
    nodeName,
    referenceInfo,
    takesArguments,
} from '@/hooks/useStudio';

import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { Icon, type IconName } from '../Icon/Icon';
import { NumberField } from '../NumberField/NumberField';
import { PlaneFields } from '../PlaneFields/PlaneFields';

import styles from './Parameters.module.css';

type NumericKey =
    | 'radius'
    | 'radiusX'
    | 'radiusY'
    | 'n'
    | 'phase'
    | 'bulge'
    | 'amplitude'
    | 'frequency'
    | 'offset'
    | 'referenceRadius'
    | 'lengthCm';
const fields: Partial<
    Record<
        GeometryNode['type'],
        [NumericKey, string, string, number?, number?, number?][]
    >
> = {
    circle: [['radius', 'Radius', 'mm', 0]],
    ellipse: [
        ['radiusX', 'X radius', 'mm', 0],
        ['radiusY', 'Y radius', 'mm', 0],
        ['phase', 'Phase', 'turns', 0, 1],
    ],
    polygon: [
        ['n', 'Sides (n)', '', 3, 8192, 1],
        ['radius', 'Vertex radius', 'mm', 0],
        ['bulge', 'Bulge', '', -1, 1],
        ['phase', 'Phase', 'turns', 0, 1],
    ],
    sine: [
        ['amplitude', 'Amplitude', ''],
        ['frequency', 'Frequency', '', 1, 8192, 1],
    ],
    triangular: [
        ['amplitude', 'Amplitude', ''],
        ['frequency', 'Frequency', '', 1, 8192, 1],
    ],
    polar: [
        ['offset', 'Offset', 'mm'],
        ['phase', 'Phase', 'turns', 0, 1],
    ],
    planar: [['offset', 'Offset', 'mm']],
    lathe: [['referenceRadius', 'Reference radius', 'mm', 0.001]],
    ruler: [['lengthCm', 'Length', 'cm', 0.1, 300]],
};

export function Parameters({
    studio,
    onBack,
}: {
    studio: Studio;
    onBack: () => void;
}) {
    const node = studio.selected.length === 1 ? studio.selected[0] : undefined;
    return (
        <section className={styles.panel} aria-label="Parameters">
            <div className={styles.heading}>
                <Button
                    className={styles.back}
                    aria-label="Back to object tree"
                    onClick={onBack}
                >
                    ←
                </Button>
                <h2>PARAMETERS</h2>
                <span>{node ? nodeKind(node) : ''}</span>
            </div>
            {node ? (
                <NodeParameters key={node.id} node={node} studio={studio} />
            ) : (
                <p className={styles.empty}>
                    {studio.selected.length
                        ? `${studio.selected.length} objects selected.`
                        : 'Select an object to edit its parameters.'}
                </p>
            )}
        </section>
    );
}

function NodeParameters({
    node,
    studio,
}: {
    node: GeometryNode;
    studio: Studio;
}) {
    const [choosing, setChoosing] = useState(false);
    const [tuple, setTuple] = useState<string | null>(null);
    const kind = nodeKind(node),
        group = studio.scene.generated.find(
            (g) => g.id === node.id || g.children.some((c) => c.id === node.id),
        );

    function patch(patch: NodePatch) {
        studio.command({ type: 'update', id: node.id, patch });
    }

    return (
        <div className={styles.content}>
            <div className={styles.selectedName}>
                <Icon name={node.type as IconName} />
                <strong>{nodeName(node)}</strong>
                {!group && (
                    <Button
                        aria-label="Remove function"
                        onClick={() =>
                            studio.command({ type: 'remove', id: node.id })
                        }
                    >
                        <Icon name="trash" />
                    </Button>
                )}
            </div>
            {group ? (
                <>
                    <label className={styles.line}>
                        Explode
                        <input
                            aria-label={`Explode ${nodeName(group)}`}
                            type="range"
                            min="0"
                            max="100"
                            step=".5"
                            value={
                                studio.state.project.spreads[
                                    group.type as 'plaster' | 'forms'
                                ] / 2
                            }
                            onChange={(event) =>
                                studio.command({
                                    type: 'explode',
                                    group: group.type as 'plaster' | 'forms',
                                    value: 2 * Number(event.target.value),
                                })
                            }
                        />
                        <output>
                            {studio.state.project.spreads[
                                group.type as 'plaster' | 'forms'
                            ] / 2}
                            %
                        </output>
                    </label>
                    <Button
                        onClick={() =>
                            node.part
                                ? void studio.exportObject(node)
                                : void studio.exportGroup(
                                      group.type === 'forms',
                                  )
                        }
                    >
                        <Icon name="export" />
                        {node.part ? 'Download STL' : 'Download STLs (ZIP)'}
                    </Button>
                </>
            ) : (
                <>
                    {node.type in referenceInfo && (
                        <p className={styles.referenceNote}>
                            {
                                referenceInfo[
                                    node.type as keyof typeof referenceInfo
                                ].description
                            }
                        </p>
                    )}
                    {node.type === 'clone' && (
                        <label className={styles.line}>
                            Reference object
                            <select
                                aria-label="Reference object"
                                value={node.referenceId ?? ''}
                                onChange={(event) =>
                                    patch({
                                        referenceId: event.target.value
                                            ? Number(event.target.value)
                                            : null,
                                    })
                                }
                            >
                                <option value="">None</option>
                                {studio
                                    .cloneCandidates(node)
                                    .map((candidate) => (
                                        <option
                                            key={candidate.id}
                                            value={candidate.id}
                                        >
                                            {nodeName(candidate)}
                                        </option>
                                    ))}
                            </select>
                        </label>
                    )}
                    {kind === 'Surface' && node.type !== 'clone' && (
                        <>
                            <label className={styles.line}>
                                Close bottom (v = 0)
                                <input
                                    type="checkbox"
                                    checked={node.closeBottom}
                                    onChange={(event) =>
                                        patch({
                                            closeBottom: event.target.checked,
                                        })
                                    }
                                />
                            </label>
                            {['loft', 'lathe'].includes(node.type) && (
                                <label className={styles.line}>
                                    Close top (v = 1)
                                    <input
                                        type="checkbox"
                                        checked={node.closeTop}
                                        onChange={(event) =>
                                            patch({
                                                closeTop: event.target.checked,
                                            })
                                        }
                                    />
                                </label>
                            )}
                            <NumberField
                                onEditStart={studio.beginEdit}
                                onEditEnd={studio.endEdit}
                                label="Wall thickness"
                                unit="mm"
                                value={node.thickness}
                                min={0}
                                onChange={(thickness) => patch({ thickness })}
                            />
                        </>
                    )}
                    {node.type === 'loft' && (
                        <>
                            <label className={styles.line}>
                                Glaze
                                <input
                                    type="checkbox"
                                    checked={node.glaze}
                                    onChange={(event) =>
                                        patch({ glaze: event.target.checked })
                                    }
                                />
                            </label>
                            <label className={styles.line}>
                                Glaze color
                                <input
                                    type="color"
                                    value={node.glazeColor}
                                    onChange={(event) =>
                                        patch({
                                            glazeColor: event.target.value,
                                        })
                                    }
                                />
                            </label>
                            <label className={styles.line}>
                                Interpolate
                                <select
                                    value={node.interpolate}
                                    onChange={(event) =>
                                        patch({
                                            interpolate: event.target.value as
                                                'linear' | 'smooth',
                                        })
                                    }
                                >
                                    <option value="smooth">Smooth</option>
                                    <option value="linear">Linear</option>
                                </select>
                            </label>
                        </>
                    )}
                    {node.type === 'const' && (
                        <>
                            <label className={styles.line}>
                                Value type
                                <select
                                    value={
                                        Array.isArray(node.value)
                                            ? 'Tuple'
                                            : 'Number'
                                    }
                                    onChange={(event) =>
                                        patch({
                                            value:
                                                event.target.value === 'Tuple'
                                                    ? [Number(node.value), 0]
                                                    : (
                                                          node.value as number[]
                                                      )[0],
                                        })
                                    }
                                >
                                    <option>Number</option>
                                    <option>Tuple</option>
                                </select>
                            </label>
                            {Array.isArray(node.value) ? (
                                <label className={styles.line}>
                                    Components
                                    <input
                                        aria-label="Tuple components"
                                        value={tuple ?? node.value.join(', ')}
                                        onChange={(event) =>
                                            setTuple(event.target.value)
                                        }
                                        onBlur={() => {
                                            if (tuple !== null) {
                                                patch({
                                                    value: tuple
                                                        .split(',')
                                                        .map((v) =>
                                                            v.trim()
                                                                ? Number(v)
                                                                : NaN,
                                                        ),
                                                });
                                                setTuple(null);
                                            }
                                        }}
                                    />
                                </label>
                            ) : (
                                <NumberField
                                    onEditStart={studio.beginEdit}
                                    onEditEnd={studio.endEdit}
                                    label="Value"
                                    value={node.value}
                                    onChange={(value) => patch({ value })}
                                />
                            )}
                        </>
                    )}
                    {fields[node.type]?.map(
                        ([key, label, unit, min, max, step]) => (
                            <NumberField
                                onEditStart={studio.beginEdit}
                                onEditEnd={studio.endEdit}
                                key={key}
                                label={label}
                                unit={unit}
                                value={node[key]}
                                min={min}
                                max={max}
                                step={step ?? 'any'}
                                onChange={(value) => patch({ [key]: value })}
                            />
                        ),
                    )}
                    {['polar', 'planar'].includes(node.type) && (
                        <PlaneFields
                            node={node}
                            patch={patch}
                            studio={studio}
                        />
                    )}
                    {node.type === 'lathe' && (
                        <p className={styles.empty}>
                            Section (u) sets circumference. Profile (v) sets
                            radius, twist and height around Z.
                        </p>
                    )}
                    {node.children.length > 0 && (
                        <div className={styles.line}>
                            {node.type === 'lathe'
                                ? '1 · Section (u)   2 · Profile (v)'
                                : node.type === 'difference'
                                  ? 'First argument minus each following argument'
                                  : `${node.children.length} ordered argument${node.children.length === 1 ? '' : 's'}`}
                        </div>
                    )}
                    {takesArguments(node) &&
                        (!['polar', 'planar'].includes(node.type) ||
                            !node.children.length) &&
                        (!['lathe', 'union'].includes(node.type) ||
                            node.children.length < 2) && (
                            <Button
                                className={styles.chooseArgument}
                                onClick={() => setChoosing(true)}
                            >
                                ＋ Add argument
                            </Button>
                        )}
                    <Dialog
                        title="Choose argument"
                        open={choosing}
                        onClose={() => setChoosing(false)}
                    >
                        <div className={styles.choices}>
                            {studio.candidates(node).map((candidate) => (
                                <Button
                                    key={candidate.id}
                                    onClick={() => {
                                        studio.command({
                                            type: 'attach',
                                            source: candidate.id,
                                            target: node.id,
                                        });
                                        setChoosing(false);
                                    }}
                                >
                                    <Icon name={candidate.type as IconName} />
                                    {nodeName(candidate)}
                                    <small>{nodeKind(candidate)}</small>
                                </Button>
                            ))}
                            {!studio.candidates(node).length && (
                                <p className={styles.empty}>
                                    No compatible objects available. Add a
                                    profile first.
                                </p>
                            )}
                        </div>
                    </Dialog>
                    {([
                        'Curve',
                        'Surface',
                        'Mesh surface',
                        'Reference',
                    ].includes(kind ?? '') ||
                        node.type === 'clone') &&
                        (['t', 'r'] as const).map((key) => (
                            <fieldset key={key} className={styles.transform}>
                                <legend>
                                    {key === 't' ? 'TRANSLATION' : 'ROTATION'}
                                </legend>
                                {['X', 'Y', 'Z'].map((axis, index) => (
                                    <NumberField
                                        onEditStart={studio.beginEdit}
                                        onEditEnd={studio.endEdit}
                                        key={axis}
                                        label={axis}
                                        ariaLabel={`${key === 't' ? 'Translation' : 'Rotation'} ${axis}`}
                                        compact
                                        unit={key === 't' ? 'mm' : '°'}
                                        value={node[key][index]}
                                        onChange={(value) => {
                                            const vector = [...node[key]];
                                            vector[index] = value;
                                            patch({ [key]: vector });
                                        }}
                                    />
                                ))}
                            </fieldset>
                        ))}
                </>
            )}
        </div>
    );
}
