import { describe, expect, it, beforeEach } from 'vitest';
import { isImageFile } from '../src/utils/media';
import {
	isValidBackgroundImageValue,
	normalizeBackgroundImageValue,
	pickRandomBackgroundImageValue,
	nameNewImageVariable,
	setImageVariableBackground,
	suggestImageVariables,
	randomScopeIcon,
	randomizeBackgroundImageValue,
	referencesImageVariable,
	resolveBackgroundImageMode,
} from '../src/utils/background';
import { DEFAULT_SETTINGS, type ResourceRule, type StyleContextSettings } from '../src/types';
import { themeSlug } from '../src/utils/slug';
import {
	areValidClassNames,
	isValidClassName,
	isValidCssVarName,
	isValidThemePrefix,
	parseClassNames,
} from '../src/utils/validation';

describe('themeSlug', () => {
	it.each([
		['Brutal Gum', 'brutal-gum'],
		['  MY__Theme!!! ', 'my-theme'],
		['***', 'default'],
	])('converts %j to %j', (input, expected) => {
		expect(themeSlug(input)).toBe(expected);
	});
});

describe('CSS name validation', () => {
	it('accepts conservative valid names', () => {
		expect(isValidClassName('note-context_2')).toBe(true);
		expect(isValidCssVarName('--hero-image')).toBe(true);
		expect(isValidThemePrefix('theme-mod-')).toBe(true);
	});

	it('rejects invalid names', () => {
		expect(isValidClassName('2notes')).toBe(false);
		expect(isValidCssVarName('hero-image')).toBe(false);
		expect(isValidCssVarName('--2hero')).toBe(false);
		expect(isValidThemePrefix('-theme-')).toBe(false);
	});

	it('parses class lists deterministically', () => {
		expect(parseClassNames(' note, focus, note, , focus ')).toEqual([
			'note',
			'focus',
		]);
		expect(areValidClassNames('note, focus')).toBe(true);
		expect(areValidClassNames('note, 2focus')).toBe(false);
	});
});

describe('isImageFile', () => {
	it('matches supported extensions case-insensitively', () => {
		expect(isImageFile({ extension: 'PNG' } as never)).toBe(true);
		expect(isImageFile({ extension: 'pdf' } as never)).toBe(false);
	});
});

describe('randomScopeIcon', () => {
	it('maps each scope to its Lucide icon', () => {
		expect(randomScopeIcon('all')).toBe('dices');
		expect(randomScopeIcon('light')).toBe('sun');
		expect(randomScopeIcon('dark')).toBe('moon');
		expect(randomScopeIcon('none')).toBe('circle-slash');
	});
});

describe('resolveBackgroundImageMode', () => {
	it.each([
		['theme-light', 'light'],
		['theme-dark', 'dark'],
	])('reads %j as the document mode', (bodyClass, expected) => {
		document.body.classList.remove('theme-light', 'theme-dark');
		document.body.classList.add(bodyClass);
		expect(resolveBackgroundImageMode(document)).toBe(expected);
	});

	it('returns "any" for a document without a theme class', () => {
		document.body.classList.remove('theme-light', 'theme-dark');
		expect(resolveBackgroundImageMode(document)).toBe('any');
	});
});

describe('pickRandomBackgroundImageValue', () => {
	const rules: ResourceRule[] = [
			{ id: 'one', filePath: 'one.png', variableName: '--one', enabled: true, useForBackgroundImage: true },
			{ id: 'two', filePath: 'two.png', variableName: '--two', enabled: true, useForBackgroundImage: true },
			{ id: 'disabled', filePath: 'off.png', variableName: '--off', enabled: false, useForBackgroundImage: true },
			{ id: 'excluded', filePath: 'excluded.png', variableName: '--excluded', enabled: true, randomScope: 'none' },
			{ id: 'invalid', filePath: 'bad.png', variableName: 'bad', enabled: true, useForBackgroundImage: true },
	];

	it('chooses from enabled valid variables and avoids the current value', () => {
		expect(pickRandomBackgroundImageValue(rules, 'var(--one)', () => 0)).toBe(
			'var(--two)',
		);
	});

	it('returns null when no usable image variables exist', () => {
		expect(
			pickRandomBackgroundImageValue([
					{ id: 'off', filePath: 'off.png', variableName: '--off', enabled: false, useForBackgroundImage: true },
			]),
		).toBeNull();
	});

	describe('random scope filtering', () => {
		const scoped: ResourceRule[] = [
				{ id: 'all', filePath: 'all.png', variableName: '--all', enabled: true, randomScope: 'all' },
				{ id: 'light', filePath: 'light.png', variableName: '--light-only', enabled: true, randomScope: 'light' },
				{ id: 'dark', filePath: 'dark.png', variableName: '--dark-only', enabled: true, randomScope: 'dark' },
				{ id: 'none', filePath: 'none.png', variableName: '--never', enabled: true, randomScope: 'none' },
		];

		it('mode any keeps mode-scoped images eligible but drops "none"', () => {
			// Pool (rules order): --all, --light-only, --dark-only.
			expect(pickRandomBackgroundImageValue(scoped, '', () => 0)).toBe('var(--all)');
			// Current value excluded, index 0 of remaining two.
			expect(pickRandomBackgroundImageValue(scoped, 'var(--all)', () => 0)).toBe('var(--light-only)');
			// Last slot of the full pool.
			expect(pickRandomBackgroundImageValue(scoped, '', () => 0.999)).toBe('var(--dark-only)');
		});

		it('light mode pools only "all" and "light" images', () => {
			expect(pickRandomBackgroundImageValue(scoped, '', () => 0, 'light')).toBe('var(--all)');
			expect(pickRandomBackgroundImageValue(scoped, 'var(--all)', () => 0, 'light')).toBe('var(--light-only)');
		});

		it('dark mode pools only "all" and "dark" images', () => {
			expect(pickRandomBackgroundImageValue(scoped, '', () => 0, 'dark')).toBe('var(--all)');
			expect(pickRandomBackgroundImageValue(scoped, 'var(--all)', () => 0, 'dark')).toBe('var(--dark-only)');
		});

		it('returns null when no candidate matches the mode', () => {
			expect(
				pickRandomBackgroundImageValue(
					[{ id: 'l', filePath: 'l.png', variableName: '--light-only', enabled: true, randomScope: 'light' }],
					'',
					() => 0,
					'dark',
				),
			).toBeNull();
		});

		it('defaults rules without randomScope to "all" (legacy flag is migrated in loadSettings)', () => {
			expect(
				pickRandomBackgroundImageValue(
					[{ id: 'old', filePath: 'old.png', variableName: '--old', enabled: true, useForBackgroundImage: false }],
					'',
					() => 0,
				),
			).toBe('var(--old)');
		});

		describe('recent-pick avoidance', () => {
			const pool: ResourceRule[] = [
				{ id: '1', filePath: '1.png', variableName: '--one', enabled: true },
				{ id: '2', filePath: '2.png', variableName: '--two', enabled: true },
				{ id: '3', filePath: '3.png', variableName: '--three', enabled: true },
				{ id: '4', filePath: '4.png', variableName: '--four', enabled: true },
			];

			it('skips everything in the recent history when the pool allows', () => {
				const recent = ['var(--one)', 'var(--two)', 'var(--three)'];
				expect(pickRandomBackgroundImageValue(pool, '', () => 0, 'any', recent)).toBe('var(--four)');
			});

			it('relaxes the history exclusion when it would empty the pool', () => {
				const recent = ['var(--one)', 'var(--two)', 'var(--three)'];
				// Tier 1 (recent + current) leaves nothing; tier 2 (current only,
				// and current is empty) falls back to the full pool.
				expect(pickRandomBackgroundImageValue(pool, '', () => 0, 'any', [...recent, 'var(--four)'])).toBe('var(--one)');
			});

			it('still avoids the current value like before', () => {
				expect(pickRandomBackgroundImageValue(pool, 'var(--one)', () => 0, 'any', ['var(--one)'])).toBe('var(--two)');
			});

			it('returns the current value when it is the only candidate', () => {
				expect(
					pickRandomBackgroundImageValue(
						[{ id: '1', filePath: '1.png', variableName: '--one', enabled: true }],
						'var(--one)',
						() => 0,
						'any',
						['var(--one)'],
					),
				).toBe('var(--one)');
			});

			it('alternates with a two-image pool (never repeats consecutively)', () => {
				const two: ResourceRule[] = [pool[0], pool[1]];
				// History covers the whole pool, tier 2 kicks in and only
				// excludes the current value — leaving exactly one pick.
				expect(pickRandomBackgroundImageValue(two, 'var(--one)', () => 0, 'any', ['var(--one)', 'var(--two)'])).toBe('var(--two)');
				expect(pickRandomBackgroundImageValue(two, 'var(--two)', () => 0, 'any', ['var(--two)', 'var(--one)'])).toBe('var(--one)');
			});

			it('never repeats the current value with a three-image pool', () => {
				const three: ResourceRule[] = [pool[0], pool[1], pool[2]];
				// History covers all three, so tier 2 excludes only the current
				// value and the pick is random among the other two.
				expect(pickRandomBackgroundImageValue(three, 'var(--two)', () => 0, 'any', ['var(--one)', 'var(--two)', 'var(--three)'])).toBe('var(--one)');
				expect(pickRandomBackgroundImageValue(three, 'var(--two)', () => 0.999, 'any', ['var(--one)', 'var(--two)', 'var(--three)'])).toBe('var(--three)');
			});

			it('randomizeBackgroundImageValue forwards the recent history', () => {
				const settings: StyleContextSettings = {
					...DEFAULT_SETTINGS,
					resourceRules: pool,
					backgroundImage: {
						...DEFAULT_SETTINGS.backgroundImage,
						enabled: true,
						imageValue: 'var(--one)',
					},
				};
				const recent = ['var(--two)', 'var(--three)'];
				expect(randomizeBackgroundImageValue(settings, document, () => 0, recent)).toBe('var(--four)');
			});
		});

		it('randomizeBackgroundImageValue applies the document mode to the pool', () => {
			const settings: StyleContextSettings = {
				...DEFAULT_SETTINGS,
				resourceRules: [
					{ id: 'l', filePath: 'l.png', variableName: '--light-only', enabled: true, randomScope: 'light' },
					{ id: 'd', filePath: 'd.png', variableName: '--dark-only', enabled: true, randomScope: 'dark' },
				],
			};
			document.body.classList.add('theme-dark');
			expect(randomizeBackgroundImageValue(settings, document, () => 0)).toBe('var(--dark-only)');

			document.body.classList.remove('theme-dark');
			document.body.classList.add('theme-light');
			expect(randomizeBackgroundImageValue(settings, document, () => 0)).toBe('var(--light-only)');

			// Unknown mode: both scoped images stay eligible. The previous pick
			// is stored as the current value, so each call flips to the other.
			document.body.classList.remove('theme-light');
			expect(randomizeBackgroundImageValue(settings, document, () => 0)).toBe('var(--dark-only)');
			expect(randomizeBackgroundImageValue(settings, document, () => 0)).toBe('var(--light-only)');
		});
	});
});

describe('background image values', () => {
	it('trims complete expressions without changing their meaning', () => {
		expect(normalizeBackgroundImageValue(' var(--hero-image) ')).toBe(
			'var(--hero-image)',
		);
		expect(
			normalizeBackgroundImageValue('url("https://example.com/hero.jpg")'),
		).toBe('url("https://example.com/hero.jpg")');
	});

	it('wraps a bare custom property name into var()', () => {
		expect(normalizeBackgroundImageValue('--hero-image')).toBe(
			'var(--hero-image)',
		);
		expect(normalizeBackgroundImageValue(' --hero-image ')).toBe(
			'var(--hero-image)',
		);
		// Already-wrapped values pass through untouched.
		expect(normalizeBackgroundImageValue('var(--hero-image)')).toBe(
			'var(--hero-image)',
		);
		// Non-variable tokens are left alone.
		expect(normalizeBackgroundImageValue('hero-image')).toBe('hero-image');
	});

	it('accepts image expressions, bare variables, and rejects plain tokens', () => {
		expect(isValidBackgroundImageValue('var(--hero-image)')).toBe(true);
		expect(
			isValidBackgroundImageValue('url("https://example.com/hero.jpg")'),
		).toBe(true);
		expect(isValidBackgroundImageValue('--hero-image')).toBe(true);
		expect(isValidBackgroundImageValue('hero-image')).toBe(false);
	});
});

describe('randomizeBackgroundImageValue', () => {
	function perModeSettings(): StyleContextSettings {
		return {
			...DEFAULT_SETTINGS,
			resourceRules: [
				{ id: 'one', filePath: 'one.png', variableName: '--one', enabled: true, useForBackgroundImage: true },
				{ id: 'two', filePath: 'two.png', variableName: '--two', enabled: true, useForBackgroundImage: true },
			],
			backgroundImage: {
				...DEFAULT_SETTINGS.backgroundImage,
				enabled: true,
				imageValue: 'var(--global)',
				perModeEnabled: true,
				light: {
					...DEFAULT_SETTINGS.backgroundImage.light,
					imageValue: 'var(--one)',
				},
				dark: {
					...DEFAULT_SETTINGS.backgroundImage.dark,
					imageValue: 'var(--one)',
				},
			},
		};
	}

	beforeEach(() => {
		document.body.classList.remove('theme-light', 'theme-dark');
	});

	it('updates only the light config for a theme-light document', () => {
		const current = perModeSettings();
		document.body.classList.add('theme-light');

		// The light config's current value is excluded, leaving one candidate.
		const value = randomizeBackgroundImageValue(current, document, () => 0);

		expect(value).toBe('var(--two)');
		expect(current.backgroundImage.light.imageValue).toBe('var(--two)');
		expect(current.backgroundImage.dark.imageValue).toBe('var(--one)');
		expect(current.backgroundImage.imageValue).toBe('var(--global)');
	});

	it('updates only the dark config for a theme-dark document', () => {
		const current = perModeSettings();
		document.body.classList.add('theme-dark');

		const value = randomizeBackgroundImageValue(current, document, () => 0);

		expect(value).toBe('var(--two)');
		expect(current.backgroundImage.dark.imageValue).toBe('var(--two)');
		expect(current.backgroundImage.light.imageValue).toBe('var(--one)');
		expect(current.backgroundImage.imageValue).toBe('var(--global)');
	});

	it('falls back to the global config for a document with neither theme class', () => {
		const current = perModeSettings();

		const value = randomizeBackgroundImageValue(current, document, () => 0.999);

		expect(value).toBe('var(--two)');
		expect(current.backgroundImage.imageValue).toBe('var(--two)');
		expect(current.backgroundImage.light.imageValue).toBe('var(--one)');
		expect(current.backgroundImage.dark.imageValue).toBe('var(--one)');
	});

	it('targets the global config while per-mode is disabled, even with a theme class', () => {
		const current = perModeSettings();
		current.backgroundImage.perModeEnabled = false;
		document.body.classList.add('theme-light');

		const value = randomizeBackgroundImageValue(current, document, () => 0.999);

		expect(value).toBe('var(--two)');
		expect(current.backgroundImage.imageValue).toBe('var(--two)');
		expect(current.backgroundImage.light.imageValue).toBe('var(--one)');
		expect(current.backgroundImage.dark.imageValue).toBe('var(--one)');
	});

	it('returns null and mutates nothing when no image variable is eligible', () => {
		const current = perModeSettings();
		current.resourceRules = [];
		document.body.classList.add('theme-dark');

		expect(randomizeBackgroundImageValue(current, document, () => 0)).toBeNull();
		expect(current.backgroundImage.imageValue).toBe('var(--global)');
		expect(current.backgroundImage.light.imageValue).toBe('var(--one)');
		expect(current.backgroundImage.dark.imageValue).toBe('var(--one)');
	});

	it('detects matching var() values, including bare custom property names', () => {
		const variables = ['--hero-image', '--cover-image'];

		expect(referencesImageVariable(' var( --hero-image ) ', variables)).toBe(true);
		expect(referencesImageVariable('var(--cover-image)', variables)).toBe(true);
		expect(referencesImageVariable('url(var(--hero-image))', variables)).toBe(false);
		expect(referencesImageVariable('var(--hero-image), var(--cover-image)', variables)).toBe(false);
		expect(referencesImageVariable('linear-gradient(red, blue)', variables)).toBe(false);
		expect(referencesImageVariable('none', variables)).toBe(false);
		expect(referencesImageVariable('var(--other-image)', variables)).toBe(false);
		// Bare custom property names normalize to var(--name) (0.4.0), so a
		// bare matching name references the variable just like var(--name).
		expect(referencesImageVariable('--hero-image', variables)).toBe(true);
		expect(referencesImageVariable(null, variables)).toBe(false);
	});
});

describe('image variable setup', () => {
	const fresh = (): ResourceRule => ({
		id: 'new', enabled: false, filePath: '', variableName: '--image-3', autoNamePending: true,
	});

	it.each([
		['bg-dust', '--bg-dust'],
		['壁纸 bg-云dust 2', '--bg-dust-2'],
		['中文', '--image-3'],
		['123', '--image-3'],
	])('uses the first basename %s only once', (basename, expected) => {
		const rule = fresh();
		nameNewImageVariable(DEFAULT_SETTINGS, rule, basename);
		nameNewImageVariable(DEFAULT_SETTINGS, rule, 'later');
		expect(rule.variableName).toBe(expected);
	});

	it('protects manual names, legacy defaults and nested references', () => {
		const settings = structuredClone(DEFAULT_SETTINGS);
		const manual = { ...fresh(), variableName: '--mine' };
		const legacy = fresh();
		delete legacy.autoNamePending;
		nameNewImageVariable(settings, manual, 'dust');
		nameNewImageVariable(settings, legacy, 'dust');
		expect(manual.variableName).toBe('--mine');
		expect(legacy.variableName).toBe('--image-3');
		settings.backgroundImage.dark.imageValue = 'var(--other, var(--image-3))';
		const referenced = fresh();
		nameNewImageVariable(settings, referenced, 'dust');
		expect(referenced.variableName).toBe('--image-3');
	});

	it('avoids collisions with rules and stored backgrounds', () => {
		const settings = structuredClone(DEFAULT_SETTINGS);
		settings.resourceRules = [{ ...fresh(), variableName: '--dust' }];
		settings.backgroundImage.light.imageValue = 'var(--dust-2)';
		const rule = fresh();
		nameNewImageVariable(settings, rule, 'dust');
		expect(rule.variableName).toBe('--dust-3');
	});

	it.each(['light', 'dark', 'global'] as const)('selects only the %s background', mode => {
		const settings = structuredClone(DEFAULT_SETTINGS);
		settings.resourceVariablesEnabled = false;
		const bg = settings.backgroundImage;
		bg.imageValue = 'var(--global)';
		bg.light.imageValue = 'var(--light)';
		bg.dark.imageValue = 'var(--dark)';
		bg.perModeEnabled = mode !== 'global';
		document.body.className = mode === 'light' ? 'theme-light' : 'theme-dark';
		const rule = { ...fresh(), randomScope: 'none' as const };
		setImageVariableBackground(settings, rule, document);
		expect(rule.enabled && settings.resourceVariablesEnabled && bg.enabled).toBe(true);
		expect(rule.randomScope).toBe('none');
		expect([bg.imageValue, bg.light.imageValue, bg.dark.imageValue]).toEqual(
			['global', 'light', 'dark'].map(key => key === mode ? 'var(--image-3)' : `var(--${key})`),
		);
	});

	it('filters and deduplicates registered bare names without wrapping CSS twice', () => {
		const rules = ['--dust', '--dust', '--matte', 'invalid'].map(variableName => ({ ...fresh(), variableName }));
		expect(suggestImageVariables(rules, '')).toEqual(['--dust', '--matte']);
		expect(suggestImageVariables(rules, 'var(--DU')).toEqual(['--dust']);
		expect(suggestImageVariables(rules, 'var(--matte)')).toEqual(['--matte']);
		expect(suggestImageVariables(rules, 'url(dust.png)')).toEqual([]);
		expect(normalizeBackgroundImageValue('var(--dust)')).toBe('var(--dust)');
	});
});
