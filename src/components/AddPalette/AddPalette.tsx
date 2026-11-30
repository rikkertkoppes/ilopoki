import {
    type NodeType,
    type Studio,
    referenceInfo,
    toolDescriptions,
} from '@/hooks/useStudio';

import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { Icon, type IconName } from '../Icon/Icon';

import styles from './AddPalette.module.css';

export function AddPalette({
    open,
    onClose,
    onMolds,
    studio,
}: {
    open: boolean;
    onClose: () => void;
    onMolds: () => void;
    studio: Studio;
}) {
    function add(type: NodeType) {
        studio.command({ type: 'add', kind: type });
        onClose();
    }

    return (
        <Dialog title="Add object" open={open} onClose={onClose} palette>
            <div className={styles.list}>
                {Object.entries(toolDescriptions)
                    .filter(([type]) => type !== 'clone')
                    .map(([type, description]) => (
                        <Button
                            key={type}
                            onClick={() => add(type as NodeType)}
                        >
                            <Icon name={type as IconName} />
                            <strong>
                                {type[0].toUpperCase() + type.slice(1)}
                            </strong>
                            <span>{description}</span>
                        </Button>
                    ))}
                <h3>SCALE REFERENCES</h3>
                {Object.entries(referenceInfo).map(([type, info]) => (
                    <Button key={type} onClick={() => add(type as NodeType)}>
                        <Icon name={type as IconName} />
                        <strong>{info.label}</strong>
                    </Button>
                ))}
                <h3>CASTING</h3>
                <Button
                    onClick={() => {
                        onClose();
                        onMolds();
                    }}
                >
                    <Icon name="plaster" />
                    <strong>Slip casting molds…</strong>
                </Button>
                <hr />
                <Button
                    disabled={
                        !studio.selected.length ||
                        studio.selected.some((n) =>
                            ['part', 'plaster', 'forms'].includes(n.type),
                        )
                    }
                    onClick={() => {
                        studio.command({ type: 'duplicate' });
                        onClose();
                    }}
                >
                    <Icon name="multi" />
                    <strong>Copy selected</strong>
                </Button>
                <Button onClick={() => add('clone')}>
                    <Icon name="clone" />
                    <strong>Clone</strong>
                </Button>
            </div>
        </Dialog>
    );
}
