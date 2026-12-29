import { expect, it, vi } from 'vitest';
import type { App, Setting, SettingGroup } from 'obsidian';
import { TFile } from './mocks/obsidian';
import type StyleContextPlugin from '../main';
import { SettingsTab } from '../src/settings/SettingsTab';
import { getMessages } from '../src/i18n/i18n';
import { DEFAULT_SETTINGS } from '../src/types';

vi.mock('obsidian', async importOriginal => ({
	...await importOriginal<typeof import('obsidian')>(),
	AbstractInputSuggest: class {},
	PluginSettingTab: class {
		containerEl = document.body;
		constructor(public app: App) {}
		update = vi.fn();
	},
	setTooltip: vi.fn(),
}));

// Exercise the actual row callbacks. A full host update would replace the
// focused button and focus the first input in its replacement row.
it('applies a background without rebuilding or focusing the path input', async () => {
	const rule = { id: 'a', filePath: 'a.png', variableName: '--a', enabled: false };
	const settings = { ...structuredClone(DEFAULT_SETTINGS), resourceRules: [rule] };
	settings.backgroundImage.perModeEnabled = false;
	const plugin = {
		settings, saveSettings: vi.fn(), applyAll: vi.fn(),
		resourceVarCtx: { applyToDocument: vi.fn() },
		backgroundImageCtx: { applyToDocumentNow: vi.fn() },
	};
	const app = {
		workspace: { containerEl: document.body },
		vault: { getAbstractFileByPath: () => new TFile('a.png') },
	};
	const tab = new SettingsTab(app as unknown as App, plugin as unknown as StyleContextPlugin);
	vi.spyOn(tab as unknown as { refreshRuleTile(): void }, 'refreshRuleTile').mockImplementation(() => {});
	const row = document.body.createDiv();
	const toggle = { toggleEl: row.createDiv(), setValue: vi.fn().mockReturnThis(), onChange: vi.fn() };
	const setting = {
		settingEl: row, controlEl: row, setClass() {},
		addText(fn: (text: unknown) => void) {
			fn({ inputEl: row.createEl('input'), setPlaceholder: vi.fn().mockReturnThis(),
				setValue: vi.fn().mockReturnThis(), getValue: () => rule.variableName, onChange: vi.fn() });
			return this;
		},
		addToggle(fn: (value: unknown) => void) { fn(toggle); return this; },
		addExtraButton(fn: (value: unknown) => void) {
			const el = row.createEl('button');
			fn({
				extraSettingsEl: Object.assign(el, {
					addClass: (name: string) => el.classList.add(name),
					toggleClass: (name: string, on: boolean) => el.classList.toggle(name, on),
				}),
				setIcon: vi.fn().mockReturnThis(), setTooltip: vi.fn().mockReturnThis(),
				onClick: (handler: () => void) => el.addEventListener('click', handler),
			});
			return this;
		},
	};
	const definition = tab['buildResourceRuleRow'](getMessages(), rule);
	if (!('render' in definition) || !definition.render) throw new Error('Missing row');
	definition.render(setting as unknown as Setting, {} as SettingGroup);
	const button = row.querySelector<HTMLElement>('.sc-set-background')!;
	button.focus();
	button.click();
	await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'));
	expect(plugin.saveSettings).toHaveBeenCalledOnce();
	expect(settings.backgroundImage.imageValue).toBe('var(--a)');
	expect(toggle.setValue).toHaveBeenLastCalledWith(true);
	expect(tab.update).not.toHaveBeenCalled();
	expect(document.activeElement).toBe(button);
	row.remove();
});

it('moves focus off a deleted rule before the host rebuilds it', () => {
	const page = document.body.createDiv({ cls: 'setting-page' });
	const filter = page.createDiv({ cls: 'sc-rule-toolbar' }).createEl('input');
	filter.className = 'sc-resource-filter-input';
	const row = page.createDiv();
	const remove = row.createEl('button');
	const tab = new SettingsTab({} as App, {} as StyleContextPlugin);
	vi.mocked(tab.update).mockImplementation(() => {
		expect(document.activeElement).toBe(filter);
	});
	remove.focus();
	tab['updateAfterDelete'](row);
	expect(tab.update).toHaveBeenCalledOnce();
	page.remove();
});
