import { useState } from 'react';

import { type Studio, defaultMoldSettings, nodeName } from '@/hooks/useStudio';

import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { NumberField } from '../NumberField/NumberField';

import styles from './MoldDialog.module.css';

export function MoldDialog({
    studio,
    open,
    onClose,
}: {
    studio: Studio;
    open: boolean;
    onClose: () => void;
}) {
    const [settings, setSettings] = useState(
        studio.state.project.recipe?.settings ?? defaultMoldSettings,
    );
    const [source, setSource] = useState<number | null>(
        studio.state.project.recipe?.sourceId ?? null,
    );
    const sources = studio.state.project.roots.filter(
        (node) =>
            studio.scene.rows.has(node.id) ||
            (node.type === 'union' && studio.scene.objects.has(node.id)),
    );
    const sourceId = sources.some((n) => n.id === source)
        ? source!
        : sources[0]?.id;
    return (
        <Dialog title="Slip casting" open={open} onClose={onClose}>
            <form
                className={styles.form}
                onSubmit={(event) => {
                    event.preventDefault();
                    if (sourceId !== undefined) {
                        studio.generateMold(sourceId, settings);
                        onClose();
                    }
                }}
            >
                <label>
                    Vase exterior
                    <select
                        value={sourceId ?? ''}
                        onChange={(event) =>
                            setSource(Number(event.target.value))
                        }
                    >
                        {sources.map((node) => (
                            <option key={node.id} value={node.id}>
                                {nodeName(node)}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Radial pieces
                    <select
                        value={settings.count}
                        onChange={(event) =>
                            setSettings({
                                ...settings,
                                count: Number(event.target.value),
                            })
                        }
                    >
                        <option value="0">Automatic · 2–12</option>
                        {Array.from({ length: 11 }, (_, i) => (
                            <option key={i + 2}>{i + 2}</option>
                        ))}
                    </select>
                </label>
                <NumberField
                    plain
                    label="Gypsum wall (mm)"
                    min={8}
                    max={200}
                    value={settings.wall}
                    onChange={(wall) => setSettings({ ...settings, wall })}
                />
                <NumberField
                    plain
                    label="Form sheet thickness (mm)"
                    min={1}
                    max={20}
                    value={settings.tool}
                    onChange={(tool) => setSettings({ ...settings, tool })}
                />
                <NumberField
                    plain
                    label="Retainer hole diameter (mm)"
                    min={0.1}
                    value={settings.holeDiameter}
                    onChange={(holeDiameter) =>
                        setSettings({ ...settings, holeDiameter })
                    }
                />
                <p>
                    Tilted profiles are supported around a common vertical axis.
                    A slanted planar foot adds a printed base pattern. Each
                    sector is checked against the whole model along its pull
                    direction. Union cavity meshing currently requires one
                    outline per height; release feasibility is checked
                    separately.
                </p>
                <Button
                    variant="primary"
                    type="submit"
                    disabled={!sources.length}
                >
                    Generate mold
                </Button>
                {!sources.length && (
                    <p role="status">
                        Create a Loft, Lathe, or Union surface to generate a
                        mold.
                    </p>
                )}
            </form>
        </Dialog>
    );
}
