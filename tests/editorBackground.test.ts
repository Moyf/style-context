import { readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';

const css = readFileSync('styles.css', 'utf8');
const editor = (id: string, content = '') => `
	<div class="markdown-source-view mod-cm6">
		<div class="cm-editor"><div id="${id}" class="cm-scroller">${content}</div></div>
	</div>`;
const leaf = (type: string, content: string) => `
	<div class="workspace-tab-container"><div class="workspace-leaf">
		<div class="workspace-leaf-content" data-type="${type}"><div class="view-content">${content}</div></div>
	</div></div>`;

afterEach(() => {
	document.body.replaceChildren();
	document.body.className = '';
});

it.each(['theme-light', 'theme-dark'])('only clears the main Markdown scroller with a background in %s', mode => {
	document.body.className = mode;
	document.body.innerHTML = `
		<style>${css}</style>
		<style>
			/* Frontlight paints this layer even when its parent is transparent. */
			.markdown-source-view.mod-cm6 > .cm-editor > .cm-scroller {
				background-color: rgb(232, 231, 226);
			}
		</style>
		<div class="workspace-split mod-root">
			${leaf('markdown', editor('main', editor('embedded')))}
			${leaf('canvas', editor('canvas'))}
		</div>
		<div class="workspace-split mod-left-split">${leaf('markdown', editor('sidebar'))}</div>`;
	const color = (id: string) => getComputedStyle(document.getElementById(id)!).backgroundColor;
	const paper = 'rgb(232, 231, 226)';
	expect(color('main')).toBe(paper);
	document.body.classList.add('sc-style-context-background-image');
	expect(color('main')).toBe('rgba(0, 0, 0, 0)');
	for (const id of ['embedded', 'canvas', 'sidebar']) expect(color(id)).toBe(paper);
	document.body.classList.remove('sc-style-context-background-image');
	expect(color('main')).toBe(paper);
});
