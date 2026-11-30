'use client';
import { useState } from 'react';

import { useMobileLayout } from '@/hooks/useMobileLayout';
import { useStudio } from '@/hooks/useStudio';

import { AddPalette } from '../AddPalette/AddPalette';
import { Button } from '../Button/Button';
import { MoldDialog } from '../MoldDialog/MoldDialog';
import { ObjectTree } from '../ObjectTree/ObjectTree';
import { Parameters } from '../Parameters/Parameters';
import { Toolbar } from '../Toolbar/Toolbar';
import { Viewport } from '../Viewport/Viewport';

import styles from './Studio.module.css';

export function Studio() {
    const studio = useStudio();
    useMobileLayout();
    const [palette, setPalette] = useState(false),
        [molds, setMolds] = useState(false),
        [inspecting, setInspecting] = useState(false);
    return (
        <div className={styles.studio}>
            <Toolbar studio={studio} />
            <main className={styles.main}>
                <aside
                    className={`${styles.editor} ${inspecting ? styles.inspecting : ''}`}
                >
                    <div className={styles.tree}>
                        <ObjectTree
                            studio={studio}
                            onAdd={() => setPalette(true)}
                            onInspect={() => setInspecting(true)}
                        />
                    </div>
                    <div className={styles.parameters}>
                        <Parameters
                            studio={studio}
                            onBack={() => setInspecting(false)}
                        />
                    </div>
                </aside>
                <Viewport studio={studio} />
            </main>
            <AddPalette
                open={palette}
                onClose={() => setPalette(false)}
                onMolds={() => setMolds(true)}
                studio={studio}
            />
            <MoldDialog
                open={molds}
                onClose={() => setMolds(false)}
                studio={studio}
            />
            {(studio.state.message || studio.scene.errors.length > 0) && (
                <div className={styles.status} role="status">
                    {studio.state.message || studio.scene.errors.join(' ')}
                    {studio.state.message && (
                        <Button
                            aria-label="Dismiss message"
                            onClick={studio.clearMessage}
                        >
                            ×
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}
