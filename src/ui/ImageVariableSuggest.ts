import { AbstractInputSuggest, type App } from 'obsidian';
import type { ResourceRule } from '../types';
import { normalizeBackgroundImageValue, suggestImageVariables } from '../utils/background';

export class ImageVariableSuggest extends AbstractInputSuggest<string> {
	constructor(
		app: App,
		private readonly input: HTMLInputElement,
		private readonly rules: () => ResourceRule[],
	) {
		super(app, input);
		input.addEventListener('focus', () => {
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
	}

	protected getSuggestions(query: string): string[] {
		return suggestImageVariables(this.rules(), query);
	}

	renderSuggestion(name: string, el: HTMLElement): void {
		el.setText(name);
	}

	selectSuggestion(name: string): void {
		this.setValue(normalizeBackgroundImageValue(name));
		this.input.dispatchEvent(new Event('input', { bubbles: true }));
		this.close();
	}
}
