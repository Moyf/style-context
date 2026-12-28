import type {
	BackgroundImageSettings,
	BackgroundModeSettings,
	RandomImageScope,
	ResourceRule,
	StyleContextSettings,
} from '../types';
import { isValidCssVarName } from './validation';

const FALLBACK_IMAGE_FUNCTION_RE = /^(?:none|(?:-webkit-)?(?:url|var|image|image-set|cross-fade|element|paint|(?:repeating-)?(?:linear|radial|conic)-gradient)\s*\()/i;
const BARE_VAR_RE = /^var\(\s*(--[-_a-zA-Z][-_a-zA-Z0-9]*)\s*\)$/;

/**
 * Trims a user-supplied CSS background-image value. A bare custom property
 * name is accepted as shorthand for var(...) and wrapped automatically, so
 * `--image-1` and `var(--image-1)` both end up canonical and valid.
 */
export function normalizeBackgroundImageValue(value: unknown): string {
	if (typeof value !== 'string') return '';
	const trimmed = value.trim();
	if (isValidCssVarName(trimmed)) {
		return `var(${trimmed})`;
	}
	return trimmed;
}

/** Validates a complete value intended for the CSS background-image property. */
export function isValidBackgroundImageValue(value: unknown): boolean {
	const normalized = normalizeBackgroundImageValue(value);
	if (normalized.length === 0) return false;

	const css =
		typeof activeDocument === 'undefined'
			? undefined
			: activeDocument.defaultView?.CSS;
	if (css?.supports) {
		return css.supports('background-image', normalized);
	}

	// JSDOM and older webviews may not expose CSS.supports. Keep the fallback
	// conservative; the browser still parses the value through setProperty().
	return !/[;{}]/.test(normalized) && FALLBACK_IMAGE_FUNCTION_RE.test(normalized);
}

/** Returns true only for a bare `var(--name)` that references an updated image variable. */
export function referencesImageVariable(
	value: unknown,
	variableNames: readonly string[],
): boolean {
	const match = BARE_VAR_RE.exec(normalizeBackgroundImageValue(value));
	return match?.[1] !== undefined && variableNames.includes(match[1]);
}

/**
 * The color mode a randomization is picking for. 'any' means the target's
 * mode is unknown (no theme class on the body), in which case mode-scoped
 * images stay eligible — restriction only applies to a known mode.
 */
export type RandomImageMode = 'light' | 'dark' | 'any';

/** Effective scope of a rule; unmigrated rules default to 'all'. */
function randomImageScope(rule: ResourceRule): RandomImageScope {
	return rule.randomScope ?? 'all';
}

/** True when the rule may join a randomization for the given mode. */
function isEligibleForRandomMode(
	rule: ResourceRule,
	mode: RandomImageMode,
): boolean {
	const scope = randomImageScope(rule);
	if (scope === 'none') return false;
	if (mode === 'any') return true;
	return scope === 'all' || scope === mode;
}

/** Lucide icons for compact per-rule random-scope buttons. */
const RANDOM_SCOPE_ICONS: Record<RandomImageScope, string> = {
	all: 'dices',
	light: 'sun',
	dark: 'moon',
	none: 'circle-slash',
};

/** Icon representing a random scope in the settings UI. */
export function randomScopeIcon(scope: RandomImageScope): string {
	return RANDOM_SCOPE_ICONS[scope];
}

/**
 * How many of the most recent picks stay excluded from randomization.
 * Recent-but-older picks only matter while the pool is large enough;
 * exclusion relaxes progressively so a pick always happens.
 */
export const RANDOM_IMAGE_HISTORY_DEPTH = 3;

/**
 * Picks an enabled, valid image variable that is eligible for the given
 * mode's random pool. When possible, the current choice AND the recent
 * picks are excluded so repeated randomizing keeps producing visible
 * changes instead of bouncing between two images. Exclusion relaxes in
 * tiers — recent history first, then just the current value — so a small
 * pool never blocks a pick entirely.
 */
export function pickRandomBackgroundImageValue(
	rules: readonly ResourceRule[],
	currentImageValue = '',
	random = Math.random,
	mode: RandomImageMode = 'any',
	recentPicks: readonly string[] = [],
): string | null {
	const candidates = [
		...new Set(
			rules
				.filter(
					(rule) =>
						rule.enabled &&
						isEligibleForRandomMode(rule, mode) &&
						isValidCssVarName(rule.variableName.trim()),
				)
				.map((rule) => `var(${rule.variableName.trim()})`),
		),
	];
	if (candidates.length === 0) return null;

	const currentValue = normalizeBackgroundImageValue(currentImageValue);
	const exclusionTiers: ReadonlySet<string>[] = [
		new Set([currentValue, ...recentPicks.map(normalizeBackgroundImageValue)]),
		new Set([currentValue]),
	];
	for (const excluded of exclusionTiers) {
		const pool = candidates.filter(
			(variableName) => !excluded.has(variableName),
		);
		if (pool.length === 0) continue;
		const index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
		return pool[index] ?? null;
	}
	// The only candidate is the current value — nothing else to show.
	return candidates[candidates.length - 1] ?? null;
}

/** Obsidian publishes the active mode as one of these classes on each body. */
const THEME_LIGHT_BODY_CLASS = 'theme-light';
const THEME_DARK_BODY_CLASS = 'theme-dark';

/**
 * Picks the config one target document resolves to. With per-mode enabled,
 * a document whose body carries `theme-light` / `theme-dark` resolves its
 * own mode's config; a document with neither class falls back to the global
 * config. Selection never consults the community theme name/slug. The
 * returned object is a live reference, so writes land on the selected
 * config only.
 */
export function resolveBackgroundImageConfig(
	settings: BackgroundImageSettings,
	targetDocument: Document,
): BackgroundModeSettings {
	if (settings.perModeEnabled) {
		if (targetDocument.body.classList.contains(THEME_LIGHT_BODY_CLASS)) {
			return settings.light;
		}
		if (targetDocument.body.classList.contains(THEME_DARK_BODY_CLASS)) {
			return settings.dark;
		}
	}
	return settings;
}

/**
 * Reads the color mode a document currently displays from its body classes.
 * Returns 'any' when neither theme class is present, so mode-scoped images
 * remain eligible for documents without an explicit mode.
 */
export function resolveBackgroundImageMode(
	targetDocument: Document,
): RandomImageMode {
	if (targetDocument.body.classList.contains(THEME_LIGHT_BODY_CLASS)) {
		return 'light';
	}
	if (targetDocument.body.classList.contains(THEME_DARK_BODY_CLASS)) {
		return 'dark';
	}
	return 'any';
}

/**
 * Randomizes the image value of the config the target document currently
 * displays — with per-mode enabled, only that document's light/dark config;
 * never the global config or the opposite mode. Candidates respect each
 * rule's random scope: mode-scoped images only join when the target
 * document displays that mode. Returns the new value, or null when no
 * eligible variable exists (nothing is mutated then).
 */
export function randomizeBackgroundImageValue(
	settings: StyleContextSettings,
	targetDocument: Document,
	random = Math.random,
	recentPicks: readonly string[] = [],
): string | null {
	const config = resolveBackgroundImageConfig(
		settings.backgroundImage,
		targetDocument,
	);
	const value = pickRandomBackgroundImageValue(
		settings.resourceRules,
		config.imageValue,
		random,
		resolveBackgroundImageMode(targetDocument),
		recentPicks,
	);
	if (!value) return null;
	config.imageValue = value;
	return value;
}

/** Consume the suggestion once, even if this file has no usable name. */
export function nameNewImageVariable(
	settings: StyleContextSettings,
	rule: ResourceRule,
	basename: string,
): void {
	if (!rule.autoNamePending) return;
	delete rule.autoNamePending;
	if (!/^--image-[0-9]+$/.test(rule.variableName)) return;

	const bg = settings.backgroundImage;
	const used = new Set(settings.resourceRules.filter(r => r !== rule).map(r => r.variableName));
	// Keep references in inactive modes and compound CSS values intact too.
	for (const config of [bg, bg.light, bg.dark]) {
		for (const name of config.imageValue.match(/--[a-zA-Z_][a-zA-Z0-9_-]*/g) ?? []) {
			used.add(name);
		}
	}
	if (used.has(rule.variableName)) return;
	const slug = basename.replace(/[^a-zA-Z0-9_]+/g, '-')
		.replace(/^[0-9-]+|-+$/g, '');
	if (!slug) return;
	let name = `--${slug}`;
	for (let n = 2; used.has(name); n++) name = `--${slug}-${n}`;
	rule.variableName = name;
}

export function setImageVariableBackground(
	settings: StyleContextSettings,
	rule: ResourceRule,
	target: Document,
): void {
	rule.enabled = true;
	settings.resourceVariablesEnabled = true;
	settings.backgroundImage.enabled = true;
	resolveBackgroundImageConfig(settings.backgroundImage, target).imageValue =
		normalizeBackgroundImageValue(rule.variableName);
}

export function suggestImageVariables(rules: readonly ResourceRule[], query: string): string[] {
	const term = query.trim().toLowerCase().replace(/^var\(\s*/, '').replace(/\s*\)$/, '');
	const names = rules.map(rule => rule.variableName);
	return [...new Set(names.filter(name => isValidCssVarName(name) && name.toLowerCase().includes(term)))];
}
