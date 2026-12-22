import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class LerdGlancePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        window.add(page);

        const connection = new Adw.PreferencesGroup({title: 'Connection'});
        page.add(connection);
        for (const [key, title] of [['endpoint', 'API address'], ['dashboard-url', 'Dashboard address']]) {
            const row = new Adw.EntryRow({title, show_apply_button: true});
            row.text = settings.get_string(key);
            row.connect('apply', () => {
                const value = row.text.trim();
                if (/^https?:\/\/[^\s/]+/i.test(value)) {
                    row.remove_css_class('error');
                    settings.set_string(key, value);
                } else if (value === '') {
                    settings.reset(key);
                    row.text = settings.get_string(key);
                } else {
                    row.add_css_class('error');
                }
            });
            connection.add(row);
        }

        const appearance = new Adw.PreferencesGroup({title: 'Popup'});
        page.add(appearance);
        const values = ['table', 'columns'];
        const view = new Adw.ComboRow({
            title: 'View',
            subtitle: 'You can also press v in the popup',
            model: Gtk.StringList.new(['Dense table', 'Three columns']),
        });
        const syncView = () => (view.selected = Math.max(0, values.indexOf(settings.get_string('view'))));
        syncView();
        view.connect('notify::selected', () => settings.set_string('view', values[view.selected]));
        const changedId = settings.connect('changed::view', syncView);
        window.connect('close-request', () => {
            settings.disconnect(changedId);
            return false;
        });
        appearance.add(view);

        const polling = new Adw.PreferencesGroup({
            title: 'Refresh interval',
            description: 'In seconds',
        });
        page.add(polling);
        for (const [key, title] of [['poll-interval-closed', 'While closed'], ['poll-interval-open', 'While open']]) {
            const row = Adw.SpinRow.new_with_range(1, 3600, 1);
            row.title = title;
            settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
            polling.add(row);
        }
    }
}
