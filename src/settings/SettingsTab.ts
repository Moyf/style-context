import {
	App,
	Menu,
	Notice,
	PluginSettingTab,
	TFile,
	TextComponent,
	normalizePath,
	setTooltip,
	type ExtraButtonComponent,
	type ButtonComponent,
	type SliderComponent,
	type ToggleComponent,
	type Setting,
	type SettingDefinition,
	type SettingDefinitionItem,
	type SettingGroupItem,
} from 'obsidian';
import type StyleContextPlugin from '../../main';
import {
	BACKGROUND_BLEND_MODES,
	BACKGROUND_POSITION_OPTIONS,
	BACKGROUND_REPEAT_OPTIONS,
	BACKGROUND_SIZE_OPTIONS,
	DEFAULT_THEME_SLUG,
} from '../constants';
import { ContextInspector } from '../services/ContextInspector';
import { resolveBackgroundImageStyle } from '../services/BackgroundImageService';
import { FolderSuggest } from '../ui/FolderSuggest';
import { ImageVariableSuggest } from '../ui/ImageVariableSuggest';
import { FileSuggest } from '../ui/FileSuggest';
import { generateId } from '../utils/array';
import {
	isValidCssVarName,
	isValidThemePrefix,
	areValidClassNames,
} from '../utils/validation';
import { isImageFile } from '../utils/media';
import { readThemeName } from '../utils/internals';
import { themeSlug } from '../utils/slug';
import {
	isValidBackgroundImageValue,
	normalizeBackgroundImageValue,
	pickRandomBackgroundImageValue,
	nameNewImageVariable,
	referencesImageVariable,
	resolveBackgroundImageConfig,
	setImageVariableBackground,
	randomScopeIcon,
	resolveBackgroundImageMode,
	type RandomImageMode,
} from '../utils/background';
import { t } from '../i18n/i18n';
import type { Messages } from '../i18n/types';
import {
	DEFAULT_SETTINGS,
	type BackgroundModeSettings,
	type PathRule,
	type RandomImageScope,
	type ResourceRule,
} from '../types';

const DIAG_REFRESH_MS = 2000;

/**
 * Dot-path prefixes that own a full set of appearance controls: the global
 * background fields plus each per-mode config.
 */
type BackgroundAppearancePrefix =
	| 'backgroundImage'
	| 'backgroundImage.light'
	| 'backgroundImage.dark';

type BackgroundFilterControlKey =
	| 'brightness'
	| 'contrast'
	| 'saturate'
	| 'grayscale'
	| 'sepia'
	| 'invert'
	| 'hueRotate'
	| 'blur';

/** Which background config a row or page targets. */
type BackgroundImageMode = 'global' | 'light' | 'dark';

/**
 * Dot-paths into StyleContextSettings that declarative controls bind to.
 * A literal union gives compile-time checking for control keys, which plain
 * string keys would not catch.
 */
type ControlKey =
	| 'themeContextEnabled'
	| 'notePathContextEnabled'
	| 'backgroundImage.enabled'
	| 'backgroundImage.perModeEnabled'
	| 'backgroundImage.randomOnStartup'
	| 'backgroundImage.randomBackgroundRibbon'
	| 'backgroundImage.attachment'
	| 'backgroundImage.mobileToolbarTransparent'
	| 'backgroundImage.statusBarTransparent'
	| 'backgroundImage.ribbonTransparent'
	| 'backgroundImage.titlebarTransparent'
	| 'backgroundImage.modalTransparent'
	| 'backgroundImage.activeTabTransparent'
	| `${BackgroundAppearancePrefix}.overlayEnabled`
	| `${BackgroundAppearancePrefix}.overlayColor`
	| `${BackgroundAppearancePrefix}.overlayOpacity`
	| `${BackgroundAppearancePrefix}.overlayBlendMode`
	| `${BackgroundAppearancePrefix}.opacity`
	| `${BackgroundAppearancePrefix}.blendMode`
	| `${BackgroundAppearancePrefix}.size`
	| `${BackgroundAppearancePrefix}.position`
	| `${BackgroundAppearancePrefix}.repeat`
	| `${BackgroundAppearancePrefix}.filter.${BackgroundFilterControlKey}`;

function getPath(source: unknown, path: string): unknown {
	let cursor = source;
	for (const part of path.split('.')) {
		if (cursor === null || typeof cursor !== 'object') return undefined;
		cursor = (cursor as Record<string, unknown>)[part];
	}
	return cursor;
}

function setPath(
	target: Record<string, unknown>,
	path: string,
	value: unknown,
): void {
	const parts = path.split('.');
	const last = parts.pop();
	if (!last) return;
	let cursor = target;
	for (const part of parts) {
		const next = cursor[part];
		if (next === null || typeof next !== 'object') {
			cursor[part] = {};
		}
		cursor = cursor[part] as Record<string, unknown>;
	}
	cursor[last] = value;
}

function optionsRecord(options: readonly string[]): Record<string, string> {
	return Object.fromEntries(options.map((option) => [option, option]));
}

const formatPercent = (value: number): string => `${Math.round(value * 100)}%`;
const formatPixels = (value: number): string => `${value}px`;
const formatDegrees = (value: number): string => `${value}°`;

export class SettingsTab extends PluginSettingTab {
	plugin: StyleContextPlugin;
	icon = 'palette';

	private diagnosticsEl: HTMLElement | null = null;
	private refreshHandle: number | null = null;
	/** Preview tiles keyed by rule id, refreshed independently to preserve input focus. */
	private rulePreviewTiles = new Map<string, HTMLElement>();
	/** Resource rule rows keyed by rule id, for live filtering without a rebuild. */
	private resourceRuleRowEls = new Map<string, HTMLElement>();
	private refreshResourceRows = new Set<() => void>();
	/** Path rule rows keyed by rule id, to focus a fresh row after adding. */
	private pathRuleRowEls = new Map<string, HTMLElement>();
	/**
	 * True while a path-rule add click is rebuilding + saving. The rebuild
	 * replaces the button element, so the flag — not the element — carries
	 * the disabled state across the render.
	 */
	private pathRuleAdding = false;
	/** The path toolbar's add button, re-resolved on every toolbar render. */
	private pathAddButton: ButtonComponent | null = null;
	/** Current image-variable filter query; kept across tab re-renders. */
	private resourceFilter = '';
	/** Current path-rule filter query; kept across tab re-renders. */
	private pathFilter = '';
	/**
	 * True while an add-variable click is rebuilding + saving. The rebuild
	 * replaces the button element, so the flag — not the element — carries
	 * the disabled state across the render.
	 */
	private resourceAdding = false;
	/**
	 * The toolbar's add button component, re-resolved on every toolbar
	 * render. Kept as the component (not the raw element) so re-enabling
	 * goes through Obsidian's own setDisabled, which also cleans up the
	 * disabled state classes the component added.
	 */
	private resourceAddButton: ButtonComponent | null = null;
	/** Image-value preview tiles keyed by the config they reflect. */
	private backgroundImageValuePreviews = new Map<
		BackgroundImageMode,
		HTMLElement
	>();
	/** Appearance-page previews keyed by the config they reflect. */
	private backgroundImagePreviews = new Map<BackgroundImageMode, HTMLElement>();
	/** True while the settings UI has rendered definitions and not yet hidden. */
	private isRendered = false;

	constructor(app: App, plugin: StyleContextPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	// ------------------------------------------------------------------
	// Declarative settings (Obsidian 1.13+)
	// ------------------------------------------------------------------

	getSettingDefinitions(): SettingDefinitionItem<ControlKey>[] {
		this.isRendered = true;
		// A detached Settings window has its own Document. Republish before
		// rendering so image variables and live previews are immediately
		// available there without forcing the user to reselect an image.
		this.plugin.applyAll();
		// applyAll() resolves documents through activeDocument, which can
		// still miss a freshly opened detached window; publish this tab's
		// own document directly so resource variables and the background
		// layer are never stale there.
		const tabDocument = this.containerEl.ownerDocument;
		this.plugin.resourceVarCtx.applyToDocument(tabDocument);
		this.plugin.backgroundImageCtx.applyToDocumentNow(tabDocument);
		const messages = t();
		return [
			this.buildIntroDefinition(messages),
			this.buildResourceGroup(messages),
			this.buildBackgroundGroup(messages),
			this.buildThemeGroup(messages),
			this.buildNotePathGroup(messages),
			this.buildDiagnosticsGroup(messages),
		];
	}

	/**
	 * Control bindings use dot-paths (e.g. 'backgroundImage.filter.blur') to
	 * reach nested settings. Persistence goes through the plugin's usual
	 * save + apply cycle instead of the framework's default saveData.
	 */
	getControlValue(key: string): unknown {
		return getPath(this.plugin.settings, key);
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		setPath(
			this.plugin.settings as unknown as Record<string, unknown>,
			key,
			value,
		);
		if (key.startsWith('backgroundImage.')) {
			await this.persistAndApplyBackgroundImage();
			if (key === 'backgroundImage.randomBackgroundRibbon') {
				this.plugin.syncRandomBackgroundRibbon();
			}
			const messages = t();
			for (const mode of ['global', 'light', 'dark'] as const) {
				this.refreshBackgroundImageValuePreview(mode, messages);
				this.refreshBackgroundImagePreview(mode, messages);
			}
			return;
		}
		await this.persistAndApply();
	}

	hide(): void {
		this.isRendered = false;
		this.stopDiagnosticsRefresh();
		// Saves may still be in flight when the tab closes; never let the
		// flags disable the add buttons in the next open tab.
		this.resourceAdding = false;
		this.pathRuleAdding = false;
		super.hide();
	}

	refreshIfRendered(): void {
		if (this.isRendered) this.update();
	}

	// ------------------------------------------------------------------
	// General intro (no heading)
	// ------------------------------------------------------------------

	private buildIntroDefinition(
		messages: Messages,
	): SettingDefinitionItem<ControlKey> {
		return {
			name: '',
			searchable: false,
			render: (setting) => {
				setting.setClass('sc-general-intro');
				const descEl = setting.descEl;
				descEl.empty();
				descEl.appendText(messages.settings.intro);
				const linkLine = descEl.createDiv();
				linkLine.createEl('a', {
					text: messages.settings.documentation.link,
					href: 'https://obsidian.md/help/snippets',
					attr: { target: '_blank', rel: 'noopener' },
				});
			},
		};
	}

	// ------------------------------------------------------------------
	// Theme context group
	// ------------------------------------------------------------------

	private buildThemeGroup(
		messages: Messages,
	): SettingDefinitionItem<ControlKey> {
		return {
			type: 'group',
			heading: messages.settings.groups.themeContext,
			items: [
				{
					name: messages.settings.labels.publishThemeClass,
					desc: messages.settings.descriptions.publishThemeClass,
					control: { type: 'toggle', key: 'themeContextEnabled' },
				},
				{
					name: messages.settings.labels.themeClassPrefix,
					render: (setting) => {
						setting.setClass('sc-theme-prefix-row');
						this.renderThemePrefixDesc(setting);
						setting.addText((text) => {
							text.setPlaceholder(messages.settings.placeholders.themeClassPrefix)
								.setValue(this.plugin.settings.themeClassPrefix)
								.onChange(async (value) => {
									if (!isValidThemePrefix(value)) {
										this.showInputError(
											text.inputEl,
											messages.settings.validation.invalidPrefix,
										);
										return;
									}
									this.clearInputError(text.inputEl);
									this.plugin.settings.themeClassPrefix = value;
									await this.persistAndApply();
									this.renderThemePrefixDesc(setting);
								});
						});
					},
				},
			],
		};
	}

	/**
	 * Renders the prefix description with a conversion-rule example and
	 * a live preview of the current theme's full CSS selector. Called
	 * initially and after every prefix change to keep the preview fresh
	 * without rebuilding the whole tab.
	 */
	private renderThemePrefixDesc(setting: Setting): void {
		const messages = t();
		const descEl = setting.descEl;
		descEl.empty();
		const prefix = this.plugin.settings.themeClassPrefix;

		// Conversion rule and example flow together in one paragraph,
		// with the class name inline as code.
		const ruleLine = descEl.createDiv();
		ruleLine.appendText(messages.settings.descriptions.themePrefixBefore);
		ruleLine.appendText(' ');
		ruleLine.appendText(
			messages.settings.descriptions.themePrefixExampleBefore,
		);
		ruleLine.createEl('code', { text: `${prefix}brutal-gum` });
		ruleLine.appendText(
			messages.settings.descriptions.themePrefixExampleAfter,
		);

		// Current preview — clickable to copy the full selector
		const rawName = readThemeName(this.app);
		const slug = themeSlug(rawName || DEFAULT_THEME_SLUG);
		const selector = `body.${prefix}${slug}`;
		const previewLine = descEl.createDiv();
		previewLine.addClass('sc-theme-prefix-preview');
		previewLine.appendText(messages.settings.descriptions.currentThemeClass);
		const previewCode = previewLine.createEl('code', { text: selector });
		previewCode.addClass('sc-clickable-code');
		previewLine.appendText(' ');
		previewLine.appendText(
			messages.settings.descriptions.themeClassCopyHint,
		);
		setTooltip(previewCode, messages.settings.tooltips.clickToCopy(selector), {
			placement: 'top',
		});
		previewCode.onclick = async () => {
			await navigator.clipboard.writeText(selector);
			new Notice(messages.notices.copied(selector));
		};
	}

	// ------------------------------------------------------------------
	// Note path rules group
	// ------------------------------------------------------------------

	private buildNotePathGroup(
		messages: Messages,
	): SettingDefinitionItem<ControlKey> {
		const items: SettingGroupItem<ControlKey>[] = [
			{
				name: messages.settings.labels.publishPathClasses,
				desc: messages.settings.descriptions.publishPathClasses,
				control: { type: 'toggle', key: 'notePathContextEnabled' },
			},
			this.buildPathRuleListPage(messages),
		];
		return {
			type: 'group',
			heading: messages.settings.groups.notePathRules,
			items,
		};
	}

	/**
	 * The path rule list as its own subpage: the add button on top, then
	 * one row per rule. A subpage keeps the main tab short no matter how
	 * many rules are registered.
	 */
	private buildPathRuleListPage(
		messages: Messages,
	): SettingGroupItem<ControlKey> {
		return {
			type: 'page',
			name: messages.settings.pages.managePathRules,
			desc: `${messages.settings.pages.managePathRulesDesc} ${messages.settings.pages.pathRuleCount(this.plugin.settings.pathRules.length)}`,
			items: [
				{
					name: '',
					searchable: false,
					render: (setting) => {
						setting.settingEl.removeClass(
							'sc-path-rule-row',
							'sc-resource-rule-row',
							'mod-toggle',
						);
						setting.setClass('sc-rule-toolbar');
						// Filter sits on the left of the same row; the add
						// button stays on the right. Filter lives in-memory
						// only, matching the image variable toolbar.
						setting.addText((text) => {
							text.setPlaceholder(
								messages.settings.placeholders.filter,
							)
								.setValue(this.pathFilter)
								.onChange((value) => {
									this.pathFilter = value;
									this.applyPathFilter();
								});
							text.inputEl.addClass('sc-resource-filter-input');
						});
						setting.addButton((button) => {
							this.pathAddButton = button;
							if (this.pathRuleAdding) {
								button.setDisabled(true);
							}
							button
								.setButtonText(
									messages.settings.buttons.addPathRule,
								)
								.setCta()
								.onClick(async () => {
									if (this.pathRuleAdding) return;
									this.pathRuleAdding = true;
									button.setDisabled(true);
									// Insert at the top so the new row appears
									// right under the toolbar, ready to edit
									// immediately.
									const newRule: PathRule = {
										id: generateId('pr'),
										matchMode: 'folder',
										pattern: '',
										className: '',
										enabled: true,
									};
									this.plugin.settings.pathRules.unshift(newRule);
									// Reset the filter so the freshly added
									// (empty) row is visible after the rebuild.
									this.pathFilter = '';
									await this.persistAndApply();
									this.update();
									this.pathRuleAdding = false;
									// The rebuild swapped the component —
									// re-enable the current one through Obsidian's
									// own setDisabled so its disabled state
									// classes are cleaned up too.
									this.pathAddButton?.setDisabled(false);
									// Move the caret into the new row's pattern
									// input; the rebuild would otherwise drop
									// focus.
									window.setTimeout(() => {
										const rowEl = this.pathRuleRowEls.get(
											newRule.id,
										);
										rowEl
											?.querySelector<HTMLInputElement>(
												'input[type="text"]',
											)
											?.focus();
									}, 0);
								});
						});
					},
				},
				...this.plugin.settings.pathRules.map((rule) =>
					this.buildPathRuleRow(messages, rule),
				),
			],
		};
	}

	/** Give the host a stable focus target before it rebuilds a deleted row. */
	private updateAfterDelete(row: HTMLElement): void {
		if (row.contains(row.ownerDocument.activeElement)) {
			row.closest('.setting-page')?.querySelector<HTMLInputElement>(
				'.sc-rule-toolbar .sc-resource-filter-input',
			)?.focus({ preventScroll: true });
		}
		this.update();
	}

	private buildPathRuleRow(
		messages: Messages,
		rule: PathRule,
	): SettingGroupItem<ControlKey> {
		return {
			name: '',
			searchable: false,
			render: (setting) => {
				setting.setClass('sc-path-rule-row');
				// Register the row so the toolbar can focus a fresh row
				// right after adding it, and apply the current filter so a
				// rebuild keeps it.
				this.pathRuleRowEls.set(rule.id, setting.settingEl);
				const query = this.pathFilter.trim().toLowerCase();
				const rowMatches =
					query.length === 0 ||
					rule.pattern.toLowerCase().includes(query) ||
					rule.className.toLowerCase().includes(query);
				setting.settingEl.style.display = rowMatches ? '' : 'none';
				setting
					// Match-mode dropdown (leftmost) — switches the pattern
					// input's behavior and placeholder below. Defaults to
					// Folder for new and legacy rules.
					.addDropdown((dropdown) => {
						dropdown.addOption('folder', messages.settings.labels.folder);
						dropdown.addOption('keyword', messages.settings.labels.keyword);
						dropdown.setValue(rule.matchMode ?? 'folder');
						dropdown.onChange(async (value) => {
							rule.matchMode = value === 'keyword' ? 'keyword' : 'folder';
							await this.persistAndApply();
							// Rebuild the row so the suggester / placeholder updates.
							this.update();
						});
					})
					.addText((text) => {
						if (rule.matchMode === 'folder') {
							text.setPlaceholder(messages.settings.placeholders.folderPrefix);
							new FolderSuggest(this.app, text.inputEl);
						} else {
							text.setPlaceholder(messages.settings.placeholders.keywordInPath);
						}
						text.setValue(rule.pattern).onChange(async (value) => {
							rule.pattern = value;
							await this.persistAndApply();
						});
					})
					.addText((text) => {
						text.setPlaceholder(messages.settings.placeholders.classNames)
							.setValue(rule.className)
							.onChange(async (value) => {
								if (
									value.trim().length > 0 &&
									!areValidClassNames(value)
								) {
									this.showInputError(
										text.inputEl,
										messages.settings.validation.invalidClassNames,
									);
									return;
								}
								this.clearInputError(text.inputEl);
								rule.className = value;
								await this.persistAndApply();
							});
					})
					.addToggle((toggle) =>
						toggle.setValue(rule.enabled).onChange(async (value) => {
							rule.enabled = value;
							await this.persistAndApply();
						}),
					)
					.addExtraButton((button) =>
						button
							.setIcon('trash')
							.setTooltip(messages.settings.buttons.deleteRule)
							.onClick(async () => {
								this.plugin.settings.pathRules =
									this.plugin.settings.pathRules.filter(
										(r) => r.id !== rule.id,
									);
								await this.persistAndApply();
								this.updateAfterDelete(setting.settingEl);
							}),
					);

				return () => {
					this.pathRuleRowEls.delete(rule.id);
				};
			},
		};
	}

	// ------------------------------------------------------------------
	// Background image group
	// ------------------------------------------------------------------

	private buildBackgroundGroup(
		messages: Messages,
	): SettingDefinitionItem<ControlKey> {
		const labels = messages.settings.labels;
		const descriptions = messages.settings.descriptions;
		const pages = messages.settings.pages;
		return {
			type: 'group',
			heading: messages.settings.groups.backgroundImage,
			items: [
				{
					name: labels.publishBackgroundImage,
					desc: descriptions.publishBackgroundImage,
					control: { type: 'toggle', key: 'backgroundImage.enabled' },
				},
				{
					name: labels.perModeBackground,
					desc: descriptions.perModeBackground,
					visible: () => this.plugin.settings.backgroundImage.enabled,
					control: { type: 'toggle', key: 'backgroundImage.perModeEnabled' },
				},
				this.buildBackgroundImageValueRow(
					messages,
					'global',
					labels.backgroundImageValue,
				),
				this.buildBackgroundAppearancePage(messages, 'global'),
				this.buildBackgroundImageValueRow(
					messages,
					'light',
					labels.lightBackgroundImageValue,
				),
				this.buildBackgroundAppearancePage(messages, 'light'),
				this.buildBackgroundImageValueRow(
					messages,
					'dark',
					labels.darkBackgroundImageValue,
				),
				this.buildBackgroundAppearancePage(messages, 'dark'),
				{
					type: 'page',
					name: pages.backgroundRandomization,
					desc: pages.backgroundRandomizationDesc,
					visible: () => this.plugin.settings.backgroundImage.enabled,
					items: [
						{
							name: labels.randomBackgroundOnStartup,
							desc: descriptions.randomBackgroundOnStartup,
							control: { type: 'toggle', key: 'backgroundImage.randomOnStartup' },
						},
						{
							name: labels.addRandomBackgroundRibbon,
							desc: descriptions.addRandomBackgroundRibbon,
							control: { type: 'toggle', key: 'backgroundImage.randomBackgroundRibbon' },
						},
					],
				},
				{
					type: 'page',
					name: pages.interfaceTransparency,
					desc: pages.interfaceTransparencyDesc,
					visible: () => this.plugin.settings.backgroundImage.enabled,
					items: [
						{
							name: '',
							searchable: false,
							render: (setting) => {
								setting.setClass('sc-interface-transparency-note');
								setting.setDesc(pages.interfaceTransparencyImportantNote);
							},
						},
						{
							name: labels.mobileToolbarTransparent,
							desc: descriptions.mobileToolbarTransparent,
							control: {
								type: 'toggle',
								key: 'backgroundImage.mobileToolbarTransparent',
							},
						},
						{
							name: labels.statusBarTransparent,
							desc: descriptions.statusBarTransparent,
							control: {
								type: 'toggle',
								key: 'backgroundImage.statusBarTransparent',
							},
						},
						{
							name: labels.ribbonTransparent,
							desc: descriptions.ribbonTransparent,
							control: {
								type: 'toggle',
								key: 'backgroundImage.ribbonTransparent',
							},
						},
						{
							name: labels.activeTabTransparent,
							desc: descriptions.activeTabTransparent,
							control: { type: 'toggle', key: 'backgroundImage.activeTabTransparent' },
						},
						{
							name: labels.titlebarTransparent,
							desc: descriptions.titlebarTransparent,
							control: {
								type: 'toggle',
								key: 'backgroundImage.titlebarTransparent',
							},
						},
						{
							name: labels.modalTransparent,
							desc: descriptions.modalTransparent,
							control: {
								type: 'toggle',
								key: 'backgroundImage.modalTransparent',
							},
						},
					],
				},
			],
		};
	}

	/**
	 * The Appearance page for one config target. The global page mirrors the
	 * historical layout; the per-mode pages bind the same controls to the
	 * `light` / `dark` config objects instead of the global fields.
	 */
	private buildBackgroundAppearancePage(
		messages: Messages,
		mode: BackgroundImageMode,
	): SettingGroupItem<ControlKey> {
		const labels = messages.settings.labels;
		const descriptions = messages.settings.descriptions;
		const pages = messages.settings.pages;
		const groups = messages.settings.groups;
		const prefix: BackgroundAppearancePrefix =
			mode === 'global' ? 'backgroundImage' : `backgroundImage.${mode}`;
		let name = pages.backgroundAppearance;
		if (mode === 'light') name = pages.lightBackgroundAppearance;
		if (mode === 'dark') name = pages.darkBackgroundAppearance;
		const config = this.backgroundImageConfig(mode);
		return {
			type: 'page',
			name,
			desc: pages.backgroundAppearanceDesc,
			visible: () => {
				const background = this.plugin.settings.backgroundImage;
				return mode === 'global'
					? !background.perModeEnabled
					: background.enabled && background.perModeEnabled;
			},
			items: [
				this.buildBackgroundImagePreview(messages, mode),
				{
					type: 'group',
					heading: groups.backgroundDisplay,
					items: [
						this.buildSlider(
							labels.backgroundOpacity,
							`${prefix}.opacity`,
							0,
							1,
							0.05,
							config.opacity,
							formatPercent,
							descriptions.backgroundOpacity,
							DEFAULT_SETTINGS.backgroundImage.opacity,
						),
						this.buildBackgroundDropdown(
							labels.backgroundBlendMode,
							descriptions.backgroundBlendMode,
							BACKGROUND_BLEND_MODES,
							`${prefix}.blendMode`,
						),
					],
				},
				{
					type: 'group',
					heading: groups.backgroundOverlay,
					items: [
						{
							name: labels.backgroundOverlayEnabled,
							desc: descriptions.backgroundOverlay,
							control: { type: 'toggle', key: `${prefix}.overlayEnabled` },
						},
						{
							name: labels.backgroundOverlayColor,
							visible: () => this.backgroundImageConfig(mode).overlayEnabled,
							control: { type: 'color', key: `${prefix}.overlayColor` },
						},
						{
							...this.buildBackgroundDropdown(labels.backgroundOverlayBlendMode,
								descriptions.backgroundOverlayBlendMode, BACKGROUND_BLEND_MODES, `${prefix}.overlayBlendMode`),
							visible: () => this.backgroundImageConfig(mode).overlayEnabled,
						},
						{
							...this.buildSlider(labels.backgroundOverlayOpacity, `${prefix}.overlayOpacity`,
								0, 1, 0.01, config.overlayOpacity, formatPercent, undefined,
								DEFAULT_SETTINGS.backgroundImage.overlayOpacity),
							visible: () => this.backgroundImageConfig(mode).overlayEnabled,
						},
					],
				},
				{
					type: 'group',
					heading: groups.backgroundFilter,
					items: [
						this.buildFilterSlider(
							labels.filterBrightness,
							`${prefix}.filter.brightness`,
							0,
							1.5,
							formatPercent,
							DEFAULT_SETTINGS.backgroundImage.filter.brightness,
						),
						this.buildFilterSlider(
							labels.filterBlur,
							`${prefix}.filter.blur`,
							0,
							20,
							formatPixels,
							DEFAULT_SETTINGS.backgroundImage.filter.blur,
							1,
						),
						this.buildFilterSlider(
							labels.filterContrast,
							`${prefix}.filter.contrast`,
							0,
							1.5,
							formatPercent,
							DEFAULT_SETTINGS.backgroundImage.filter.contrast,
						),
						this.buildFilterSlider(
							labels.filterSaturate,
							`${prefix}.filter.saturate`,
							0,
							1.5,
							formatPercent,
							DEFAULT_SETTINGS.backgroundImage.filter.saturate,
						),
						this.buildFilterSlider(
							labels.filterGrayscale,
							`${prefix}.filter.grayscale`,
							0,
							1,
							formatPercent,
							DEFAULT_SETTINGS.backgroundImage.filter.grayscale,
						),
						this.buildFilterSlider(
							labels.filterHueRotate,
							`${prefix}.filter.hueRotate`,
							0,
							360,
							formatDegrees,
							DEFAULT_SETTINGS.backgroundImage.filter.hueRotate,
							5,
						),
						this.buildFilterSlider(
							labels.filterSepia,
							`${prefix}.filter.sepia`,
							0,
							1,
							formatPercent,
							DEFAULT_SETTINGS.backgroundImage.filter.sepia,
						),
						this.buildFilterSlider(
							labels.filterInvert,
							`${prefix}.filter.invert`,
							0,
							1,
							formatPercent,
							DEFAULT_SETTINGS.backgroundImage.filter.invert,
						),
					],
				},
				{
					type: 'group',
					heading: groups.backgroundLayout,
					items: [
						this.buildBackgroundDropdown(
							labels.backgroundSize,
							descriptions.backgroundSize,
							BACKGROUND_SIZE_OPTIONS,
							`${prefix}.size`,
						),
						this.buildBackgroundDropdown(
							labels.backgroundPosition,
							descriptions.backgroundPosition,
							BACKGROUND_POSITION_OPTIONS,
							`${prefix}.position`,
						),
						this.buildBackgroundDropdown(
							labels.backgroundRepeat,
							descriptions.backgroundRepeat,
							BACKGROUND_REPEAT_OPTIONS,
							`${prefix}.repeat`,
						),
					],
				},
				{
					name: '',
					searchable: false,
					render: (setting) => {
						setting.addButton((button) =>
							button
								.setButtonText(messages.settings.buttons.resetAll)
								.onClick(async () => {
									await this.resetBackgroundAppearance(mode);
								}),
						);
					},
				},
			],
		};
	}

	/**
	 * Restores every parameter on one Appearance page (display, filter,
	 * layout) to the defaults for its mode. The image value itself is not
	 * part of the page and is left untouched.
	 */
	private async resetBackgroundAppearance(
		mode: BackgroundImageMode,
	): Promise<void> {
		const defaults =
			mode === 'light'
				? DEFAULT_SETTINGS.backgroundImage.light
				: mode === 'dark'
					? DEFAULT_SETTINGS.backgroundImage.dark
					: DEFAULT_SETTINGS.backgroundImage;
		const config = this.backgroundImageConfig(mode);
		config.opacity = defaults.opacity;
		config.overlayEnabled = defaults.overlayEnabled;
		config.overlayColor = defaults.overlayColor;
		config.overlayOpacity = defaults.overlayOpacity;
		config.overlayBlendMode = defaults.overlayBlendMode;
		config.blendMode = defaults.blendMode;
		config.size = defaults.size;
		config.position = defaults.position;
		config.repeat = defaults.repeat;
		// Fresh filter object so the shared default never gets mutated.
		config.filter = { ...defaults.filter };
		await this.persistAndApplyBackgroundImage();
		this.update();
	}

	/** Returns the config object a row or page reads from and writes to. */
	private backgroundImageConfig(
		mode: BackgroundImageMode,
	): BackgroundModeSettings {
		const background = this.plugin.settings.backgroundImage;
		if (mode === 'light') return background.light;
		if (mode === 'dark') return background.dark;
		return background;
	}

	private buildBackgroundImageValueRow(
		messages: Messages,
		mode: BackgroundImageMode,
		label: string,
	): SettingGroupItem<ControlKey> {
		return {
			name: label,
			visible: () => {
				const background = this.plugin.settings.backgroundImage;
				if (!background.enabled) return false;
				return mode === 'global'
					? !background.perModeEnabled
					: background.perModeEnabled;
			},
			render: (setting) => {
				setting.setDesc(messages.settings.descriptions.backgroundImageValue);
				const config = this.backgroundImageConfig(mode);
				let variableText: TextComponent | null = null;
				setting.setClass('sc-background-image-value-row');
				setting.addText((text) => {
					variableText = text;
					text.setPlaceholder(messages.settings.placeholders.backgroundImageValue)
						.setValue(normalizeBackgroundImageValue(config.imageValue))
						.onChange(async (value) => {
							const normalized = normalizeBackgroundImageValue(value);
							if (
								normalized.length > 0 &&
								!isValidBackgroundImageValue(normalized)
							) {
								this.showInputError(
									text.inputEl,
									messages.settings.validation
										.invalidBackgroundImageValue,
								);
								return;
							}
							this.clearInputError(text.inputEl);
							if (config.imageValue === normalized) return;
							config.imageValue = normalized;
							this.refreshBackgroundImageValuePreview(mode, messages);
							this.refreshBackgroundImagePreview(mode, messages);
							await this.persistAndApplyBackgroundImage();
						});
					new ImageVariableSuggest(this.app, text.inputEl, () => this.plugin.settings.resourceRules);
				});

				setting.addExtraButton((button) =>
					button
						.setIcon('shuffle')
						.setTooltip(messages.settings.buttons.randomBackgroundImageValue)
						.onClick(async () => {
							// Global rows resolve the mode from the row's own
							// document, so shuffling follows the current
							// light/dark mode even when per-mode is disabled.
							// Light/dark rows always pick for their own mode.
							const value = this.pickRandomBackgroundImageValue(
								config.imageValue,
								mode === 'global'
									? resolveBackgroundImageMode(
											setting.settingEl.ownerDocument,
										)
									: mode,
							);
							if (!value) {
								new Notice(messages.notices.noImageVariables);
								return;
							}
							config.imageValue = value;
							this.plugin.recordRandomImagePick(value);
							variableText?.setValue(value);
							if (variableText) {
								this.clearInputError(variableText.inputEl);
							}
							this.refreshBackgroundImageValuePreview(mode, messages);
							this.refreshBackgroundImagePreview(mode, messages);
							await this.persistAndApplyBackgroundImage();
						}),
				);

				const previewRow = setting.controlEl.createDiv({
					cls: 'sc-background-image-value-preview-row',
				});
				const preview = previewRow.createDiv({
					cls: ['sc-rule-preview-tile', 'sc-background-image-value-preview'],
				});
				this.backgroundImageValuePreviews.set(mode, preview);
				this.refreshBackgroundImageValuePreview(mode, messages);
				return () => {
					if (this.backgroundImageValuePreviews.get(mode) === preview) {
						this.backgroundImageValuePreviews.delete(mode);
					}
				};
			},
		};
	}

	private refreshBackgroundImageValuePreview(
		mode: BackgroundImageMode,
		messages: Messages,
	): void {
		const preview = this.backgroundImageValuePreviews.get(mode);
		if (!preview) return;
		preview.style.removeProperty('background-image');
		preview.removeClass('is-valid');

		const config = this.backgroundImageConfig(mode);
		const resolved = resolveBackgroundImageStyle(config);
		if (!resolved) {
			setTooltip(
				preview,
				messages.settings.validation.invalidBackgroundImageValue,
				{ placement: 'top' },
			);
			return;
		}

		preview.style.setProperty('background-image', resolved.imageValue);
		preview.addClass('is-valid');
		setTooltip(preview, resolved.imageValue, { placement: 'top' });
	}

	private buildBackgroundImagePreview(
		messages: Messages,
		mode: BackgroundImageMode,
	): SettingGroupItem<ControlKey> {
		return {
			name: messages.settings.labels.backgroundImageValue,
			render: (setting) => {
				setting.setClass('sc-background-image-preview-row');
				const preview = setting.controlEl.createDiv({
					cls: ['sc-rule-preview-tile', 'sc-background-image-preview'],
				});
				this.backgroundImagePreviews.set(mode, preview);
				this.refreshBackgroundImagePreview(mode, messages);
				return () => {
					if (this.backgroundImagePreviews.get(mode) === preview) {
						this.backgroundImagePreviews.delete(mode);
					}
				};
			},
		};
	}

	private refreshBackgroundImagePreview(
		mode: BackgroundImageMode,
		messages: Messages,
	): void {
		const preview = this.backgroundImagePreviews.get(mode);
		if (!preview) return;
		const properties = {
			image: '--sc-background-image-preview-value',
			inset: '--sc-background-image-preview-inset',
			blendMode: '--sc-background-image-preview-blend-mode',
			size: '--sc-background-image-preview-size',
			position: '--sc-background-image-preview-position',
			repeat: '--sc-background-image-preview-repeat',
			opacity: '--sc-background-image-preview-opacity',
			filter: '--sc-background-image-preview-filter',
			overlayColor: '--sc-background-image-preview-overlay-color',
			overlayOpacity: '--sc-background-image-preview-overlay-opacity',
			overlayBlendMode: '--sc-background-image-preview-overlay-blend-mode',
		} as const;
		for (const property of Object.values(properties)) {
			preview.style.removeProperty(property);
		}
		preview.removeClass('is-valid');

		const config = this.backgroundImageConfig(mode);
		const resolved = resolveBackgroundImageStyle(config);
		if (!resolved) {
			setTooltip(
				preview,
				messages.settings.validation.invalidBackgroundImageValue,
				{ placement: 'top' },
			);
			return;
		}

		preview.style.setProperty(properties.image, resolved.imageValue);
		preview.style.setProperty(properties.inset, resolved.inset);
		preview.style.setProperty(properties.blendMode, resolved.blendMode);
		preview.style.setProperty(properties.size, resolved.size);
		preview.style.setProperty(properties.position, resolved.position);
		preview.style.setProperty(properties.repeat, resolved.repeat);
		preview.style.setProperty(properties.opacity, resolved.opacity);
		preview.style.setProperty(properties.filter, resolved.filter);
		preview.style.setProperty(properties.overlayColor, resolved.overlayColor);
		preview.style.setProperty(properties.overlayOpacity, resolved.overlayOpacity);
		preview.style.setProperty(properties.overlayBlendMode, resolved.overlayBlendMode);
		preview.addClass('is-valid');
		setTooltip(preview, resolved.imageValue, { placement: 'top' });
	}

	private buildBackgroundDropdown(
		name: string,
		description: string,
		options: readonly string[],
		key: ControlKey,
	): SettingDefinition<ControlKey> {
		return {
			name,
			desc: description,
			control: {
				type: 'dropdown',
				key,
				options: optionsRecord(options),
			},
		};
	}

	private buildFilterSlider(
		name: string,
		key: ControlKey,
		min: number,
		max: number,
		displayFormat: (value: number) => string,
		defaultValue: number,
		step = 0.05,
	): SettingDefinition<ControlKey> {
		const value = getPath(this.plugin.settings, key);
		return this.buildSlider(
			name,
			key,
			min,
			max,
			step,
			typeof value === 'number' ? value : defaultValue,
			displayFormat,
			undefined,
			defaultValue,
		);
	}

	private buildSlider(
		name: string,
		key: ControlKey,
		min: number,
		max: number,
		step: number,
		value: number,
		displayFormat: (value: number) => string,
		description: string | undefined,
		defaultValue: number,
	): SettingDefinition<ControlKey> {
		return {
			name,
			desc: description,
			render: (setting) => {
				const currentValue = getPath(this.plugin.settings, key);
				const initialValue =
					typeof currentValue === 'number' ? currentValue : value;
				let slider: SliderComponent;
				let resetButton: ExtraButtonComponent;
				setting.addSlider((component) => {
					slider = component
						.setLimits(min, max, step)
						.setValue(initialValue)
						.setDisplayFormat(displayFormat)
						.onChange(async (newValue) => {
							resetButton.setDisabled(newValue === defaultValue);
							await this.setControlValue(key, newValue);
						});
				});
				setting.addExtraButton((button) => {
					resetButton = button
						.setIcon('rotate-ccw')
						.setTooltip(t().settings.buttons.reset)
						.setDisabled(initialValue === defaultValue)
						.onClick(async () => {
							slider.setValue(defaultValue);
							resetButton.setDisabled(true);
							await this.setControlValue(key, defaultValue);
						});
				});
			},
		};
	}

	private pickRandomBackgroundImageValue(
		currentValue: string,
		mode: RandomImageMode,
	): string | null {
		return pickRandomBackgroundImageValue(
			this.plugin.settings.resourceRules,
			currentValue,
			Math.random,
			mode,
			this.plugin.recentRandomImagePicks,
		);
	}

	// ------------------------------------------------------------------
	// Resource variables group
	// ------------------------------------------------------------------

	private buildResourceGroup(
		messages: Messages,
	): SettingDefinitionItem<ControlKey> {
		const items: SettingGroupItem<ControlKey>[] = [
			{
				name: messages.settings.labels.publishLocalImageVariables,
				render: (setting) => {
					// On the first detached-Settings render, activeDocument can still
					// point to the main window. The row's ownerDocument is definitive.
					this.plugin.resourceVarCtx.applyToDocument(
						setting.settingEl.ownerDocument,
					);
				setting.setClass('sc-resource-toggle');
				// Rich description: explain why this module exists. descEl is
				// rebuilt (not setDesc) so the copy stays plain text.
				const descEl = setting.descEl;
				descEl.empty();
				descEl.appendText(
					messages.settings.descriptions.publishLocalImageVariables,
				);
				setting.addToggle((toggle) =>
						toggle
							.setValue(this.plugin.settings.resourceVariablesEnabled)
							.onChange(async (value) => {
								this.plugin.settings.resourceVariablesEnabled = value;
								await this.persistAndApply();
							}),
					);
				},
			},
			this.buildResourceListPage(messages),
			{
				name: '',
				searchable: false,
				visible: () => this.plugin.settings.resourceRules.length === 0,
				render: setting => {
					setting.setClass('sc-image-guide').setDesc(messages.settings.tooltips.imageGuide);
				},
			},
		];
		return {
			type: 'group',
			heading: messages.settings.groups.localImageVariable,
			items,
		};
	}

	private buildResourceListPage(
		messages: Messages,
	): SettingGroupItem<ControlKey> {
		return {
			type: 'page',
			name: messages.settings.pages.manageImageVariables,
			desc: `${messages.settings.pages.manageImageVariablesDesc} ${messages.settings.pages.imageVariableCount(this.plugin.settings.resourceRules.length)}`,
			items: [
				{
					name: '',
					searchable: false,
					render: (setting) => {
						setting.setHeading().setName(messages.settings.groups.localImageVariable);
						setting.setClass('sc-image-header');
						setting.addButton((button) => {
							this.resourceAddButton = button;
							if (this.resourceAdding) {
								button.setDisabled(true);
							}
							button
								.setButtonText(
									messages.settings.buttons.addImageVariable,
								)
								.setCta()
								.onClick(async () => {
									if (this.resourceAdding) return;
									this.resourceAdding = true;
									button.setDisabled(true);
									// Insert at the top so the new row appears
									// right under the toolbar, ready to edit
									// immediately.
									const newRule: ResourceRule = {
										id: generateId('rr'),
										filePath: '',
										variableName: this.generateDefaultVarName(),
										autoNamePending: true,
										enabled: true,
										randomScope: 'all',
									};
									this.plugin.settings.resourceRules.unshift(
										newRule,
									);
									// Reset the filter so the freshly added
									// (empty) row is visible after the rebuild.
									this.resourceFilter = '';
									await this.persistAndApply();
									this.update();
									this.resourceAdding = false;
									// The rebuild swapped the component —
									// re-enable the current one through Obsidian's
									// own setDisabled so its disabled state
									// classes are cleaned up too.
									this.resourceAddButton?.setDisabled(false);
									// Move the caret into the new row's vault
									// file path input; the rebuild would
									// otherwise drop focus on the toolbar filter.
									window.setTimeout(() => {
										const rowEl = this.resourceRuleRowEls.get(
											newRule.id,
										);
										rowEl
											?.querySelector<HTMLInputElement>(
												'input[type="text"]',
											)
											?.focus();
									}, 0);
								});
						});
						// Declarative pages have no title action API. Keep the heading
						// as a fallback if the host changes its title bar markup.
						const row = setting.settingEl;
						const action = setting.controlEl.querySelector('button');
						const frame = row.win.requestAnimationFrame(() => {
							const title = row.closest('.setting-page')?.querySelector('.setting-page-titlebar');
							if (!title || !action || !row.isConnected) return;
							action.addClass('sc-image-add');
							title.appendChild(action);
							row.addClass('sc-header-relocated');
						});
						return () => {
							row.win.cancelAnimationFrame(frame);
							action?.remove();
						};
					},
				},
				{
					name: '',
					searchable: false,
					render: setting => {
						setting.setClass('sc-rule-toolbar').setClass('sc-image-filter');
						setting.addText((text) => {
							text.setPlaceholder(
								messages.settings.placeholders.filter,
							)
								.setValue(this.resourceFilter)
								.onChange((value) => {
									this.resourceFilter = value;
									this.applyResourceFilter();
								});
							text.inputEl.addClass('sc-resource-filter-input');
						});
					},
				},
				...this.plugin.settings.resourceRules.map((rule) =>
					this.buildResourceRuleRow(messages, rule),
				),
			],
		};
	}

	/**
	 * Generates a non-conflicting default variable name for a new rule,
	 * e.g. `--image-1`, `--image-2`, etc. The user can rename it.
	 * Always returns the first unused `--image-N` starting from 1.
	 */
	private generateDefaultVarName(): string {
		const existing = new Set(
			this.plugin.settings.resourceRules.map((r) => r.variableName),
		);
		let n = 1;
		let name = `--image-${n}`;
		while (existing.has(name)) {
			n++;
			name = `--image-${n}`;
		}
		return name;
	}

	/**
	 * Applies the current filter query to every registered rule row.
	 * Called on each keystroke in the toolbar filter input.
	 */
	private applyResourceFilter(): void {
		const query = this.resourceFilter.trim().toLowerCase();
		for (const [ruleId, rowEl] of this.resourceRuleRowEls) {
			const rule = this.plugin.settings.resourceRules.find(
				(r) => r.id === ruleId,
			);
			this.applyResourceFilterToRow(rule, rowEl, query);
		}
	}

	/**
	 * Shows or hides a single rule row based on the filter query. A row
	 * matches when the query is empty or appears in the image path or
	 * the variable name (case-insensitive).
	 */
	private applyResourceFilterToRow(
		rule: ResourceRule | undefined,
		rowEl: HTMLElement,
		query = this.resourceFilter.trim().toLowerCase(),
	): void {
		const matches =
			query.length === 0 ||
			(rule !== undefined &&
				(rule.filePath.toLowerCase().includes(query) ||
					rule.variableName.toLowerCase().includes(query)));
		rowEl.style.display = matches ? '' : 'none';
	}

	/**
	 * Applies the current path-rule filter query to every registered rule
	 * row. Called on each keystroke in the toolbar filter input.
	 */
	private applyPathFilter(): void {
		const query = this.pathFilter.trim().toLowerCase();
		for (const [ruleId, rowEl] of this.pathRuleRowEls) {
			const rule = this.plugin.settings.pathRules.find(
				(r) => r.id === ruleId,
			);
			const matches =
				query.length === 0 ||
				(rule !== undefined &&
					(rule.pattern.toLowerCase().includes(query) ||
						rule.className.toLowerCase().includes(query)));
			rowEl.style.display = matches ? '' : 'none';
		}
	}

	private buildResourceRuleRow(
		messages: Messages,
		rule: ResourceRule,
	): SettingGroupItem<ControlKey> {
		return {
			name: '',
			searchable: false,
			render: (setting) => {
				setting.setClass('sc-resource-rule-row');
				// Register the row so the toolbar filter can toggle it live;
				// apply the current filter immediately so a rebuild keeps it.
				this.resourceRuleRowEls.set(rule.id, setting.settingEl);
				this.applyResourceFilterToRow(rule, setting.settingEl);
				let nameInput: TextComponent;
				let backgroundButton: ExtraButtonComponent;
				let enabledToggle: ToggleComponent;
				const target = this.app.workspace.containerEl.ownerDocument;
				const refreshButton = () => {
					const settings = this.plugin.settings;
					const bg = settings.backgroundImage;
					const current = bg.enabled && settings.resourceVariablesEnabled && rule.enabled &&
						referencesImageVariable(resolveBackgroundImageConfig(bg, target).imageValue, [rule.variableName]);
					backgroundButton.setIcon(current ? 'check-circle' : 'image')
						.setTooltip(current ? messages.settings.tooltips.currentBackground : messages.settings.tooltips.setBackground);
					backgroundButton.extraSettingsEl.toggleClass('is-active', current);
					backgroundButton.extraSettingsEl.setAttribute('aria-pressed', String(current));
				};
				setting
					.addText((text) => {
						text.setPlaceholder(messages.settings.placeholders.vaultFilePath)
							.setValue(rule.filePath)
							.onChange(async (value) => {
								if (rule.filePath === value) return;
								rule.filePath = value;
								const file = this.resolveResourceFile(value);
								if (file && isImageFile(file) && rule.autoNamePending) {
									nameNewImageVariable(this.plugin.settings, rule, file.basename);
									nameInput.setValue(rule.variableName);
								}
								await this.persistAndApply();
								refreshButton();
								this.refreshRuleTile(rule);
							});
						new FileSuggest(this.app, text.inputEl);
					})
					.addText((text) => {
						nameInput = text;
						text.setPlaceholder(messages.settings.placeholders.cssVariable)
							.setValue(rule.variableName)
							.onChange(async (value) => {
								delete rule.autoNamePending;
								if (
									value.trim().length === 0 ||
									!isValidCssVarName(value)
								) {
									this.showInputError(
										text.inputEl,
										messages.settings.validation.invalidCssVariableName,
									);
									return;
								}
								this.clearInputError(text.inputEl);
								// Warn (not block) on duplicate variable name across rules
								const dupCount = this.plugin.settings.resourceRules.filter(
									(r) => r.id !== rule.id && r.variableName === value,
								).length;
								if (dupCount > 0) {
									this.showInputWarning(
										text.inputEl,
										messages.settings.validation.duplicateVariableName(
											dupCount,
										),
									);
								} else {
									this.clearInputWarning(text.inputEl);
								}
								rule.variableName = value;
								await this.persistAndApply();
								refreshButton();
								this.refreshRuleTile(rule);
							});
					})
					.addToggle((toggle) => {
						enabledToggle = toggle;
						toggle.setValue(rule.enabled).onChange(async (value) => {
							rule.enabled = value;
							await this.persistAndApply();
							refreshButton();
							this.refreshRuleTile(rule);
						});
						setTooltip(
							toggle.toggleEl,
							messages.settings.tooltips.resourceVariableEnabled,
							{ placement: 'top' },
						);
					})
					.addExtraButton((button) => {
						const currentScope = (): RandomImageScope =>
							rule.randomScope ?? 'all';
						const scopeOptions: readonly [
							RandomImageScope,
							string,
						][] = [
							['all', messages.settings.tooltips.randomScopeAll],
							['light', messages.settings.tooltips.randomScopeLightOnly],
							['dark', messages.settings.tooltips.randomScopeDarkOnly],
							['none', messages.settings.tooltips.randomScopeNone],
						];
						button
							.setIcon(randomScopeIcon(currentScope()))
							.setTooltip(messages.settings.tooltips.randomScope, {
								placement: 'top',
							})
							.onClick(() => {
								// Compact picker: the button itself only shows the
								// current scope's icon; choices live in this menu.
								const menu = new Menu();
								for (const [value, label] of scopeOptions) {
									menu.addItem((item) =>
										item
											.setTitle(label)
											.setIcon(randomScopeIcon(value))
											.setChecked(value === currentScope())
											.onClick(async () => {
												rule.randomScope = value;
												// Keep the legacy flag in sync for downgrade safety.
												rule.useForBackgroundImage = value !== 'none';
												button.setIcon(randomScopeIcon(value));
												await this.persistAndApply();
												this.refreshRuleTile(rule);
											}),
									);
								}
								// ExtraButtonComponent.onClick exposes no event, so
								// anchor the menu to the button's own bounding box.
								const rect = button.extraSettingsEl.getBoundingClientRect();
								menu.showAtPosition({ x: rect.left, y: rect.bottom });
							});
					})
					.addExtraButton(button => {
						backgroundButton = button;
						button.extraSettingsEl.addClass('sc-set-background');
						refreshButton();
						button.onClick(async () => {
							const tips = messages.settings.tooltips;
							const file = this.resolveResourceFile(rule.filePath);
							if (!file || !isImageFile(file)) {
								new Notice(!rule.filePath ? tips.setVaultImagePath : !file ? tips.imageFileNotFound : tips.notAnImageFile);
								return;
							}
							const name = nameInput.getValue();
							if (!isValidCssVarName(name)) {
								new Notice(tips.variableNameInvalid);
								return;
							}
							const duplicates = this.plugin.settings.resourceRules.filter(r => r !== rule && r.variableName === name);
							if (duplicates.length) {
								new Notice(messages.settings.validation.duplicateVariableName(duplicates.length));
								return;
							}
							setImageVariableBackground(this.plugin.settings, rule, target);
							await this.persistAndApply();
							this.plugin.backgroundImageCtx.applyToDocumentNow(setting.settingEl.ownerDocument);
							// Rebuilding restores focus to the row's first input,
							// which opens FileSuggest and loses the button and scroll position.
							for (const refresh of this.refreshResourceRows) refresh();
						});
					})
					.addExtraButton((button) =>
						button
							.setIcon('trash')
							.setTooltip(messages.settings.buttons.deleteRule)
							.onClick(async () => {
								this.plugin.settings.resourceRules =
									this.plugin.settings.resourceRules.filter(
										(r) => r.id !== rule.id,
									);
								await this.persistAndApply();
								this.updateAfterDelete(setting.settingEl);
							}),
					);

				// Prepend a per-rule preview tile to the control area so each
				// rule shows its own live image preview on the left side.
				const tile = setting.controlEl.createDiv({
					cls: 'sc-rule-preview-tile',
				});
				tile.setAttribute('data-rule-id', rule.id);
				setting.controlEl.prepend(tile);
				this.rulePreviewTiles.set(rule.id, tile);
				const refreshRow = () => {
					enabledToggle.setValue(rule.enabled);
					refreshButton();
					this.refreshRuleTile(rule);
				};
				this.refreshResourceRows.add(refreshRow);
				this.refreshRuleTile(rule);

				return () => {
					this.refreshResourceRows.delete(refreshRow);
					this.rulePreviewTiles.delete(rule.id);
					this.resourceRuleRowEls.delete(rule.id);
				};
			},
		};
	}

	/**
	 * Refreshes a single rule's preview tile without rebuilding the tab.
	 * The tile is always present (placeholder when invalid, image when
	 * the rule resolves to a usable image file with a valid var name).
	 */
	private refreshRuleTile(rule: ResourceRule): void {
		const messages = t();
		const tile = this.rulePreviewTiles.get(rule.id);
		if (!tile) return;

		// Reset to placeholder state (checkerboard background shows through)
		tile.style.removeProperty('background-image');
		tile.removeClass('is-valid');
		tile.onclick = null;

		const placeholder = (msg: string) =>
			setTooltip(tile, msg, { placement: 'top' });

		// Walk through each requirement; the first unmet one produces a
		// specific placeholder tooltip so the user knows exactly what to fix.
		if (!rule.enabled) {
			placeholder(messages.settings.tooltips.ruleDisabled);
			return;
		}
		const varName = rule.variableName;
		if (varName.trim().length === 0) {
			placeholder(messages.settings.tooltips.setCssVariableName);
			return;
		}
		if (!isValidCssVarName(varName)) {
			placeholder(messages.settings.tooltips.variableNameInvalid);
			return;
		}
		if (rule.filePath.trim().length === 0) {
			placeholder(messages.settings.tooltips.setVaultImagePath);
			return;
		}
		const file = this.resolveResourceFile(rule.filePath);
		if (!file) {
			placeholder(messages.settings.tooltips.imageFileNotFound);
			return;
		}
		if (!isImageFile(file)) {
			placeholder(messages.settings.tooltips.notAnImageFile);
			return;
		}
		// Final guard: confirm the variable is actually published on :root.
		// Without this, an unset var() would resolve to nothing but still
		// override the checkerboard via inline style — leaving the tile blank.
		// Read the tile's OWN document: activeDocument can lag behind on the
		// first detached-Settings open and would check the wrong window.
		const tileDocument = tile.ownerDocument;
		const published = tileDocument.defaultView
			?.getComputedStyle(tileDocument.documentElement)
			.getPropertyValue(varName);
		if (!published) {
			placeholder(messages.settings.tooltips.variableNotPublished);
			return;
		}

		// Valid + published: cover the checkerboard with the resolved
		// image and wire up the copy-on-click handler.
		tile.addClass('is-valid');
		tile.style.setProperty('background-image', `var(${varName})`);
		setTooltip(tile, messages.settings.tooltips.clickToCopy(`var(${varName})`), {
			placement: 'top',
		});
		tile.onclick = async () => {
			const text = `var(${varName})`;
			await navigator.clipboard.writeText(text);
			new Notice(messages.notices.copied(text));
		};
	}

	private resolveResourceFile(filePath: string): TFile | null {
		const path = normalizePath(filePath);
		if (path.length === 0) return null;
		const abstract = this.app.vault.getAbstractFileByPath(path);
		if (abstract instanceof TFile) return abstract;
		return null;
	}

	private resourceResolutionText(error?: string): string {
		const messages = t().settings.diagnostics;
		if (error === 'File path is empty') return messages.filePathEmpty;
		if (error?.startsWith('File not found: ')) {
			return messages.fileNotFound(error.slice('File not found: '.length));
		}
		return messages.unresolved;
	}

	// ------------------------------------------------------------------
	// Diagnostics panel (SC-04)
	// ------------------------------------------------------------------

	private buildDiagnosticsGroup(
		messages: Messages,
	): SettingDefinitionItem<ControlKey> {
		return {
			type: 'group',
			heading: messages.settings.groups.diagnostics,
			items: [
				{
					name: messages.settings.labels.liveStatus,
					desc: messages.settings.descriptions.liveStatus,
					render: (setting) => {
						setting
							.addExtraButton((button) =>
								button
									.setIcon('refresh-cw')
									.setTooltip(messages.settings.buttons.refresh)
									.onClick(() => this.refreshDiagnostics()),
							)
							.addExtraButton((button) =>
								button
									.setIcon('copy')
									.setTooltip(messages.settings.buttons.copySnapshot)
									.onClick(async () => {
										const snapshot = ContextInspector.collect(
											this.plugin,
										);
										await navigator.clipboard.writeText(
											JSON.stringify(snapshot, null, 2),
										);
										new Notice(messages.notices.styleContextCopied);
									}),
							);

						// The live panel must live INSIDE the setting row: the
						// declarative settings framework owns the group list
						// container and silently detaches any sibling it did
						// not create on every re-render.
						setting.settingEl.addClass('sc-has-diagnostics');
						const panel = setting.settingEl.createDiv({
							cls: 'sc-settings-diagnostics',
						});
						this.diagnosticsEl = panel;
						this.refreshDiagnostics();
						this.startDiagnosticsRefresh();

						return () => {
							this.stopDiagnosticsRefresh();
							this.diagnosticsEl = null;
						};
					},
				},
			],
		};
	}

	private refreshDiagnostics(): void {
		const messages = t();
		const diagnostics = messages.settings.diagnostics;
		const panel = this.diagnosticsEl;
		if (!panel) return;
		panel.empty();

		const snapshot = ContextInspector.collect(this.plugin);

		const title = panel.createDiv({
			cls: 'sc-diagnostics-title',
			text: diagnostics.currentStyleContext,
		});
		void title;

		// Local images
		const resSection = panel.createDiv('sc-diagnostics-section');
		resSection.createDiv({
			cls: 'sc-diagnostics-label',
			text: diagnostics.localImageVariables,
		});
		if (snapshot.resources.length === 0) {
			resSection.createDiv({
				cls: 'sc-diagnostics-mono',
				text: diagnostics.noEnabledResourceRules,
			});
		} else {
			this.renderTable(
				resSection,
				[diagnostics.headers.variable, diagnostics.headers.status],
				snapshot.resources.map((row) => [
					row.variableName,
					row.resolved
						? diagnostics.resolved
						: this.resourceResolutionText(row.error),
				]),
			);
		}

		// Theme
		const themeSection = panel.createDiv('sc-diagnostics-section');
		themeSection.createDiv({
			cls: 'sc-diagnostics-label',
			text: diagnostics.theme,
		});
		const themeRow = themeSection.createDiv({ cls: 'sc-diagnostics-mono' });
		themeRow.createEl('code', {
			text: `${snapshot.theme.appliedClass}`,
		});
		themeRow.appendText(
			diagnostics.rawTheme(snapshot.theme.rawName, snapshot.theme.slug),
		);

		// Note path
		const pathSection = panel.createDiv('sc-diagnostics-section');
		pathSection.createDiv({
			cls: 'sc-diagnostics-label',
			text: diagnostics.notePathClasses,
		});
		if (snapshot.notePath.length === 0) {
			pathSection.createDiv({
				cls: 'sc-diagnostics-mono',
				text: diagnostics.noOpenMarkdownViews,
			});
		} else {
			this.renderTable(
				pathSection,
				[
					diagnostics.headers.leafPath,
					diagnostics.headers.appliedClass,
					diagnostics.headers.rule,
				],
				snapshot.notePath.map((row) => [
					row.leafPath || diagnostics.unsaved,
					row.appliedClass ?? '\u2014',
					row.matchedRuleId ?? '\u2014',
				]),
			);
		}
	}

	private renderTable(
		container: HTMLElement,
		headers: string[],
		rows: string[][],
	): void {
		const diagnostics = t().settings.diagnostics;
		const table = container.createEl('table', {
			cls: 'sc-diagnostics-table',
		});
		const thead = table.createEl('thead');
		const headRow = thead.createEl('tr');
		for (const h of headers) {
			headRow.createEl('th', { text: h });
		}
		const tbody = table.createEl('tbody');
		for (const row of rows) {
			const tr = tbody.createEl('tr');
			for (const cell of row) {
				const td = tr.createEl('td');
				if (cell === diagnostics.resolved) {
					td.createSpan({
						cls: 'sc-diagnostics-ok',
						text: cell,
					});
				} else if (
					cell !== '\u2014' &&
					(cell.startsWith(diagnostics.fileNotFound('')) ||
						cell === diagnostics.unresolved)
				) {
					td.createSpan({
						cls: 'sc-diagnostics-error',
						text: cell,
					});
				} else {
					td.createEl('code', { text: cell });
				}
			}
		}
	}

	// ------------------------------------------------------------------
	// Inline validation helpers
	// ------------------------------------------------------------------

	private showInputError(inputEl: HTMLInputElement, message: string): void {
		const control = inputEl.closest('.setting-item-control');
		if (!control) return;
		let err = control.querySelector(':scope > .sc-setting-error');
		if (!err) {
			err = control.createDiv({
				cls: 'sc-setting-error',
				text: message,
			});
		} else {
			err.textContent = message;
		}
	}

	private clearInputError(inputEl: HTMLInputElement): void {
		const control = inputEl.closest('.setting-item-control');
		if (!control) return;
		const err = control.querySelector(':scope > .sc-setting-error');
		if (err) err.detach();
	}

	private showInputWarning(
		inputEl: HTMLInputElement,
		message: string,
	): void {
		const control = inputEl.closest('.setting-item-control');
		if (!control) return;
		let warn = control.querySelector(':scope > .sc-setting-warning');
		if (!warn) {
			warn = control.createDiv({
				cls: 'sc-setting-warning',
				text: message,
			});
		} else {
			warn.textContent = message;
		}
	}

	private clearInputWarning(inputEl: HTMLInputElement): void {
		const control = inputEl.closest('.setting-item-control');
		if (!control) return;
		const warn = control.querySelector(':scope > .sc-setting-warning');
		if (warn) warn.detach();
	}

	// ------------------------------------------------------------------
	// Diagnostics refresh lifecycle
	// ------------------------------------------------------------------

	private startDiagnosticsRefresh(): void {
		this.stopDiagnosticsRefresh();
		this.refreshHandle = this.plugin.registerInterval(
			window.setInterval(() => this.refreshDiagnostics(), DIAG_REFRESH_MS),
		);
	}

	private stopDiagnosticsRefresh(): void {
		if (this.refreshHandle !== null) {
			window.clearInterval(this.refreshHandle);
			this.refreshHandle = null;
		}
	}

	private async persistAndApply(): Promise<void> {
		await this.plugin.saveSettings();
		this.plugin.applyAll();
		// On the first detached-Settings open, getAppDocuments() can miss
		// this tab's window (activeDocument race), so a freshly typed rule's
		// variable would never reach the preview's document. Republish
		// directly into the tab's own document.
		this.plugin.resourceVarCtx.applyToDocument(
			this.containerEl.ownerDocument,
		);
	}

	private async persistAndApplyBackgroundImage(): Promise<void> {
		await this.plugin.saveSettings();
		this.plugin.applyBackgroundImage();
	}
}
