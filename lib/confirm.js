import Clutter from 'gi://Clutter';

import * as Dialog from 'resource:///org/gnome/shell/ui/dialog.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';

// Asks before the cleanup. The reclaim removes images from the host, including
// ones other workloads left behind, so Cancel has the focus.
export function confirmCleanup({count, label}, {light, onConfirm, onClosed}) {
    const dialog = new ModalDialog.ModalDialog({
        styleClass: light ? 'lerd-dialog lerd-light' : 'lerd-dialog',
    });
    const images = `${count} image${count === 1 ? '' : 's'}`;
    dialog.contentLayout.add_child(new Dialog.MessageDialogContent({
        title: 'Clean up disk space?',
        description: `This removes ${images} from this computer and reclaims ${label}. ` +
            'That includes images that other tools left behind.',
    }));
    const cancel = dialog.addButton({
        label: 'Cancel',
        key: Clutter.KEY_Escape,
        action: () => dialog.close(),
    });
    dialog.addButton({
        label: 'Clean up',
        action: () => {
            onConfirm();
            dialog.close();
        },
    });
    dialog.setInitialKeyFocus(cancel);
    dialog.connect('closed', () => onClosed());
    if (!dialog.open()) {
        dialog.destroy();
        return null;
    }
    return dialog;
}
