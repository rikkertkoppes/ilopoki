import { type CSSProperties, useRef, useState } from 'react';

import {
    type GeometryNode,
    type Studio,
    nodeKind,
    nodeName,
    takesArguments,
} from '@/hooks/useStudio';
import { useTreeTouch } from '@/hooks/useTreeTouch';

import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { Icon, type IconName } from '../Icon/Icon';

import styles from './ObjectTree.module.css';

export function ObjectTree({
    studio,
    onAdd,
    onInspect,
}: {
    studio: Studio;
    onAdd: () => void;
    onInspect: () => void;
}) {
    const [collapsed, setCollapsed] = useState(new Set<number>([-1, -2]));
    const [slot, setSlot] = useState<{
        node: GeometryNode;
        index: number;
    } | null>(null);
    const [multi, setMulti] = useState(false);
    const panel = useTreeTouch(studio, multi, setMulti);
    const dragged = useRef<number | null>(null);

    function branch(node: GeometryNode, path: boolean[] = []) {
        const depth = path.length;
        const expandable = !!node.children.length || takesArguments(node),
            open = !collapsed.has(node.id),
            selected = studio.state.project.selection.includes(node.id);
        const special = ['part', 'plaster', 'forms'].includes(node.type);
        return (
            <li key={node.id}>
                <div
                    className={`${styles.row} ${selected ? styles.selected : ''} ${studio.state.project.hidden.includes(node.id) ? styles.hidden : ''}`}
                    style={{ '--depth': depth } as CSSProperties}
                    data-object-id={node.id}
                    draggable={!special}
                    onDragStart={(event) => {
                        dragged.current = node.id;
                        event.dataTransfer.setData(
                            'text/plain',
                            String(node.id),
                        );
                        event.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(event) => {
                        if (!special) {
                            event.preventDefault();
                            const rect =
                                    event.currentTarget.getBoundingClientRect(),
                                fraction =
                                    (event.clientY - rect.top) / rect.height;
                            event.currentTarget.dataset.drop =
                                takesArguments(node) &&
                                fraction > 0.28 &&
                                fraction < 0.72
                                    ? 'inside'
                                    : fraction < 0.5
                                      ? 'before'
                                      : 'after';
                        }
                    }}
                    onDragLeave={(event) =>
                        delete event.currentTarget.dataset.drop
                    }
                    onDragEnd={(event) => {
                        delete event.currentTarget.dataset.drop;
                        dragged.current = null;
                    }}
                    onDrop={(event) => {
                        event.preventDefault();
                        delete event.currentTarget.dataset.drop;
                        const source = dragged.current;
                        if (source === null || source === node.id) return;
                        const rect =
                                event.currentTarget.getBoundingClientRect(),
                            fraction = (event.clientY - rect.top) / rect.height;
                        if (
                            takesArguments(node) &&
                            fraction > 0.28 &&
                            fraction < 0.72
                        )
                            studio.command({
                                type: 'attach',
                                source,
                                target: node.id,
                            });
                        else
                            studio.command({
                                type: 'reorder',
                                source,
                                target: node.id,
                                after: fraction > 0.5,
                            });
                        dragged.current = null;
                    }}
                >
                    <span className={styles.guides} aria-hidden="true">
                        {path.map(
                            (continues, column) =>
                                (column === path.length - 1 || continues) && (
                                    <span
                                        key={column}
                                        className={`${styles.guide} ${column === path.length - 1 ? (continues ? styles.junction : styles.elbow) : ''}`}
                                        style={
                                            {
                                                '--column': column,
                                            } as CSSProperties
                                        }
                                    />
                                ),
                        )}
                        {expandable && open && (
                            <span
                                className={`${styles.guide} ${styles.stem}`}
                                style={{ '--column': depth } as CSSProperties}
                            />
                        )}
                    </span>
                    <Button
                        className={styles.disclosure}
                        aria-label={`Toggle ${nodeName(node)} arguments`}
                        aria-expanded={expandable ? open : undefined}
                        disabled={!expandable}
                        onClick={() =>
                            setCollapsed((previous) => {
                                const next = new Set(previous);
                                if (next.has(node.id)) next.delete(node.id);
                                else next.add(node.id);
                                return next;
                            })
                        }
                    >
                        {expandable ? (open ? '▾' : '▸') : '·'}
                    </Button>
                    <button
                        className={styles.name}
                        draggable={!special}
                        aria-pressed={selected}
                        title={`${nodeName(node)} · ${nodeKind(node) ?? 'Unresolved'}`}
                        data-select-object
                        onKeyDown={(event) => {
                            if (
                                event.altKey &&
                                (event.key === 'ArrowUp' ||
                                    event.key === 'ArrowDown')
                            ) {
                                event.preventDefault();
                                const parent = studio.all.find((n) =>
                                    n.children.some((c) => c.id === node.id),
                                );
                                const siblings =
                                    parent?.children ??
                                    studio.state.project.roots;
                                const index = siblings.findIndex(
                                        (n) => n.id === node.id,
                                    ),
                                    target =
                                        siblings[
                                            index +
                                                (event.key === 'ArrowUp'
                                                    ? -1
                                                    : 1)
                                        ];
                                if (target)
                                    studio.command({
                                        type: 'reorder',
                                        source: node.id,
                                        target: target.id,
                                        after: event.key === 'ArrowDown',
                                    });
                            }
                        }}
                        onClick={(event) => {
                            if (
                                event.ctrlKey ||
                                event.metaKey ||
                                event.shiftKey
                            )
                                setMulti(true);
                            studio.select(
                                !multi &&
                                    !event.ctrlKey &&
                                    !event.metaKey &&
                                    !event.shiftKey &&
                                    selected &&
                                    studio.state.project.selection.length === 1
                                    ? null
                                    : node.id,
                                multi ||
                                    event.ctrlKey ||
                                    event.metaKey ||
                                    event.shiftKey,
                            );
                        }}
                    >
                        <span className={styles.symbol}>
                            <Icon name={node.type as IconName} />
                        </span>
                        {nodeName(node)}
                    </button>
                    <Button
                        className={styles.action}
                        aria-label={`${studio.state.project.hidden.includes(node.id) ? 'Show' : 'Hide'} ${nodeName(node)}`}
                        aria-pressed={
                            !studio.state.project.hidden.includes(node.id)
                        }
                        onClick={() =>
                            studio.command({ type: 'visibility', id: node.id })
                        }
                    >
                        <Icon
                            name={
                                studio.state.project.hidden.includes(node.id)
                                    ? 'off'
                                    : 'eye'
                            }
                        />
                    </Button>
                    <Button
                        className={`${styles.action} ${styles.inspect}`}
                        aria-label={`Edit ${nodeName(node)} parameters`}
                        onClick={() => {
                            studio.select(node.id);
                            onInspect();
                        }}
                    >
                        ›
                    </Button>
                    {!special && (
                        <Button
                            className={`${styles.action} ${styles.remove}`}
                            aria-label={`Delete ${nodeName(node)}`}
                            onClick={() =>
                                studio.command({ type: 'remove', id: node.id })
                            }
                        >
                            <Icon name="trash" />
                        </Button>
                    )}
                </div>
                {open &&
                ['lathe', 'union', 'polar', 'planar'].includes(node.type) ? (
                    <ul className={styles.list}>
                        {(node.type === 'lathe'
                            ? ['Section (u)', 'Profile (v)']
                            : node.type === 'union'
                              ? ['Surface', 'Surface']
                              : ['Scalar']
                        ).map((label, index) => {
                            const continues =
                                index === 0 &&
                                ['lathe', 'union'].includes(node.type);
                            const child =
                                node.type === 'lathe' &&
                                node.children.length === 1
                                    ? (node.profileOnly ? 1 : 0) === index
                                        ? node.children[0]
                                        : undefined
                                    : node.children[index];
                            return child ? (
                                branch(child, [...path, continues])
                            ) : (
                                <li
                                    key={index}
                                    className={styles.slotRow}
                                    style={
                                        { '--depth': depth } as CSSProperties
                                    }
                                >
                                    <span
                                        className={styles.guides}
                                        aria-hidden="true"
                                    >
                                        {[...path, continues].map(
                                            (continues, column) =>
                                                (column === depth ||
                                                    continues) && (
                                                    <span
                                                        key={column}
                                                        className={`${styles.guide} ${column === depth ? (continues ? styles.junction : styles.elbow) : ''}`}
                                                        style={
                                                            {
                                                                '--column':
                                                                    column,
                                                            } as CSSProperties
                                                        }
                                                    />
                                                ),
                                        )}
                                    </span>
                                    <button
                                        className={styles.emptySlot}
                                        data-object-id={node.id}
                                        data-argument-index={index}
                                        onDragOver={(event) => {
                                            event.preventDefault();
                                            event.currentTarget.dataset.drop =
                                                'inside';
                                        }}
                                        onDragLeave={(event) => {
                                            delete event.currentTarget.dataset
                                                .drop;
                                        }}
                                        onDrop={(event) => {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            delete event.currentTarget.dataset
                                                .drop;
                                            if (dragged.current !== null)
                                                studio.command({
                                                    type: 'attach',
                                                    source: dragged.current,
                                                    target: node.id,
                                                    index,
                                                });
                                            dragged.current = null;
                                        }}
                                        onClick={() => setSlot({ node, index })}
                                    >
                                        <Icon name="sum" />
                                        <span>
                                            {index + 1} · {label} · Empty
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <>
                        {open && node.children.length > 0 && (
                            <ul className={styles.list}>
                                {node.children.map((child, index) =>
                                    branch(child, [
                                        ...path,
                                        index < node.children.length - 1,
                                    ]),
                                )}
                            </ul>
                        )}
                    </>
                )}
            </li>
        );
    }

    return (
        <section
            ref={panel}
            className={`${styles.panel} ${multi ? styles.multi : ''}`}
            aria-label="Object tree"
        >
            <div className={styles.heading}>
                <h2>
                    {multi
                        ? `SELECTION · ${studio.state.project.selection.length}`
                        : 'OBJECT TREE'}
                </h2>
                <div>
                    {multi && (
                        <Button onClick={() => studio.select(null)}>
                            Clear
                        </Button>
                    )}
                    <Button
                        className={styles.selectMode}
                        aria-pressed={multi}
                        onClick={() => setMulti(!multi)}
                    >
                        {multi ? 'Done' : 'Select'}
                    </Button>
                    <Button
                        id="addMore"
                        aria-label="Add object"
                        onClick={() => {
                            setMulti(false);
                            onAdd();
                        }}
                    >
                        <Icon name="sum" />
                    </Button>
                </div>
            </div>
            <ul className={styles.list}>
                {[
                    ...studio.state.project.roots,
                    ...studio.state.project.references,
                    ...studio.scene.generated,
                ].map((node) => branch(node))}
            </ul>
            <Dialog
                title="Choose argument"
                open={!!slot}
                onClose={() => setSlot(null)}
            >
                {slot &&
                    studio.candidates(slot.node).map((candidate) => (
                        <Button
                            key={candidate.id}
                            onClick={() => {
                                studio.command({
                                    type: 'attach',
                                    source: candidate.id,
                                    target: slot.node.id,
                                    index: slot.index,
                                });
                                setSlot(null);
                            }}
                        >
                            {nodeName(candidate)}
                        </Button>
                    ))}
                {slot && !studio.candidates(slot.node).length && (
                    <p>
                        {slot.node.type === 'union'
                            ? 'Add a surface first.'
                            : ['polar', 'planar'].includes(slot.node.type)
                              ? 'Add a scalar function first.'
                              : 'Add a curve first. Wrap a scalar function in Planar or Polar.'}
                    </p>
                )}
            </Dialog>
            <button
                className={styles.rootDrop}
                data-root-drop
                onDragEnter={(event) => {
                    event.preventDefault();
                }}
                onDragOver={(event) => {
                    event.preventDefault();
                    event.currentTarget.dataset.drop = 'inside';
                    event.dataTransfer.dropEffect = 'move';
                }}
                onDragLeave={(event) => {
                    delete event.currentTarget.dataset.drop;
                }}
                onDrop={(event) => {
                    event.preventDefault();
                    delete event.currentTarget.dataset.drop;
                    if (dragged.current !== null)
                        studio.command({ type: 'detach', id: dragged.current });
                    dragged.current = null;
                }}
                onClick={() =>
                    studio.command({
                        type: 'detach',
                        id: studio.selected.map((node) => node.id),
                    })
                }
            >
                Move to root · drop here
            </button>
            {!studio.all.length && (
                <p className={styles.empty}>Add a profile to begin.</p>
            )}
        </section>
    );
}
