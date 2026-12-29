# Changelog

All notable changes to Style Context will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.7.1] - 2026-12-29
### 🐛 Fixed

- **Markdown editor background** — Themes such as Frontlight E Ink Reader could hide the background image behind an opaque scrolling area. The main Markdown editor now lets the image show through while backgrounds are enabled. Embedded editors, sidebars and Canvas keep their own backgrounds.

<details>
<summary>中文说明（点击展开）</summary>

### 🐛 修复

- **Markdown 编辑区背景**：修复 Frontlight E Ink Reader 等主题的滚动区域遮住背景图片的问题。启用背景图片时，Markdown 主编辑区的滚动层会变为透明。嵌入编辑器、侧栏和 Canvas 保留原有背景。

</details>

---

## [0.7.0] - 2026-12-29
### 🚀 Added

- **First background** — When the image list is empty, Settings shows how to add your first variable and use it as the background.
- **One-click backgrounds** — Click the image icon beside the dice to apply a variable and see which one is active. With separate light and dark backgrounds enabled, only the current mode changes.
- **Filename suggestions** — Selecting `bg-dust.png` for a new variable suggests `--bg-dust`. Name collisions get a numeric suffix. Custom names, existing references and defaults without a usable filename stay intact.
- **Image value autocomplete** — Choose a registered variable by name with the mouse or keyboard. The field inserts `var(--image)` automatically and still accepts CSS image values and URLs.

### 🐛 Fixed

- **Focus and scrolling** — Applying a background keeps the button focused and the list in place. Deleting a focused rule no longer opens path suggestions.
- **Image paths** — Moving or renaming an image or its parent folder now updates the variable path and refreshes backgrounds that use it.

### ⚡ Changed

- **Image manager** — The add button now sits in the title bar, leaving a full row for filtering on narrow screens. The global, light and dark image fields share shorter instructions.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **首次设置背景**：还没有图片变量时，设置页会引导你添加第一个变量并设为背景。
- **一键设置背景**：点击骰子旁的图片图标即可应用背景，当前使用的变量会显示勾选标记。开启亮暗模式独立设置后，只更改当前模式的背景。
- **按文件名自动命名**：新建变量后选择 `bg-dust.png`，默认名称会变成 `--bg-dust`。重名时自动添加数字后缀，手动命名和已有引用会保留，文件名没有可用字符时沿用默认名。
- **图片值自动补全**：可用鼠标或键盘选择已注册的变量名，选中后自动填入 `var(--image)`。仍可直接输入 CSS 图片值和 URL。

### 🐛 修复

- **焦点和滚动位置**：设置背景后，焦点留在按钮上，列表位置保持不变。删除已聚焦的规则时也不会再弹出路径建议。
- **图片变量路径跟踪**：移动或重命名库内图片及其上层文件夹时，自动更新变量路径并刷新引用该变量的背景。

### ⚡ 变更

- **图片变量管理**：添加按钮移到标题栏，过滤框独占一行，窄屏下也有足够的输入空间。全局、亮色和暗色图片值的说明同步精简。

</details>

## [0.6.3] - 2026-10-14
### 🚀 Added

- **Modal background (opt-in)**: A new `Modal background` toggle in Interface blending paints modal dialogs and the command palette with the same canvas background as the note panes — image, blend, sizing, opacity, and filters all follow the background image settings. Default off; the card keeps its own size and opening animation.

### 🐛 Fixed

- **Detached Settings window missed published variables**: On its first open, the detached Settings window could be missed by the document scan, leaving the image-variable chain (and therefore the background layer, and any modal background) unresolved there. The settings tab now publishes its own document directly before rendering.

### ⚡ Changed

- The **Interface transparency** sub-page is renamed to **Interface blending**: its scope now covers surfaces that receive the canvas background (such as the new modal background), not only transparency. Display name only — setting keys and behavior are unchanged.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **弹窗背景（默认关闭）**：界面融合中新增「弹窗背景」开关，为弹窗与命令面板应用与笔记窗体一致的画布背景——图片、混合、尺寸、不透明度、滤镜全部跟随背景图设置。默认关闭；弹窗保持自身尺寸与打开动画。

### 🐛 修复

- **分离设置窗漏收已发布变量**：分离设置窗首次打开时可能被文档扫描遗漏，导致图片变量链（进而背景图层与弹窗背景）在该窗口内无法解析。设置页现在会在渲染前向自己的文档直接发布。

### ⚡ 变更

- 「界面透明度」子页面更名为「界面融合」：它的范围现在也包含应用画布背景的表面（如新的弹窗背景），不再只是透明度。仅显示名称变化，设置键名与行为不变。

</details>

---

## [0.6.2] - 2026-10-14
### 🐛 Fixed

- **Theme canvas compatibility (AnuPpuccin, Underwater, Terminal Workbench)**: Solid-canvas themes no longer hide built-in background images. All three paint an opaque canvas on `.horizontal-main-container` — via `--tab-container-background`, `--uw-background`, or a body-level `--background-primary` — so that surface now joins the transparency reset list. AnuPpuccin's card layout re-paints the tab containers, side-split leaves and card surfaces, Terminal Workbench paints the note views (`.markdown-source-view` / `.markdown-reading-view` / `.markdown-preview-view`), and Maple's app-layout-card tints the splits; those surfaces join the reset list too, repeated with an html-prefixed, theme-class-qualified form that stays strictly above theme rules without `!important`. Themes painting with `!important` (Border's card-layout tab strips) cannot be overridden.

<details>
<summary>中文说明（点击展开）</summary>

### 🐛 修复

- **主题画布兼容（AnuPpuccin、Underwater、Terminal Workbench）**：纯色画布主题不再遮住内置背景图。三者都会在 `.horizontal-main-container` 上绘制不透明画布（分别为 `--tab-container-background`、`--uw-background` 和 body 级重定义的 `--background-primary`），该表面现已加入透明化重置列表。AnuPpuccin 的 card-layout 会重绘标签容器、侧栏 leaf 和卡片表面，Terminal Workbench 会绘制笔记视图（`.markdown-source-view` / `.markdown-reading-view` / `.markdown-preview-view`），Maple 的 app-layout-card 会给分栏加色调；这些表面同样加入重置列表，并以 `html` 前缀 + 主题类限定的形式二次声明，在不使用 `!important` 的前提下严格压过主题规则。使用 `!important` 绘制的主题（Border 的 card-layout 标签条）无法覆盖。

</details>

---

## [0.6.1] - 2026-10-05
### Fixed

- Rename the active tab transparency control to match the other transparent interface controls in all supported languages.

<details>
<summary>中文说明（点击展开）</summary>

### 修复

- 将活动标签透明开关的名称与其他透明度选项统一，同步所有支持的语言。

</details>

---

## [0.6.0] - 2026-10-05
### 🚀 Added

- Active tab transparency (enabled by default) with a 2px outline and no curved shadows; ribbon transparency now also clears the primary ribbon pseudo-element.
- Optional background color overlay with a color picker, blend modes, opacity slider, live preview, and separate light/dark settings.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **活动标签透明**：默认启用，移除两侧曲线阴影，使用 2px 边框；Ribbon 透明也会清除主侧边栏伪元素背景。
- **背景图叠加颜色层**：可开启独立颜色层，选择颜色、混合模式并调节不透明度；支持实时预览和亮色／暗色分别配置，默认关闭。

</details>

---

## [0.5.1] - 2026-09-23
### 🐛 Fixed

- **Gradient theme backgrounds**: Built-in background images now show through themes such as Composer that paint a gradient over the workspace. The gradient remains visible beneath the image and in its settings preview.

<details>
<summary>中文说明（点击展开）</summary>

### 🐛 修复

- **渐变主题背景**：修复 Composer 等主题在工作区绘制渐变时遮住内置背景图的问题；主题渐变会保留在图片下方，设置预览也与画布一致。

</details>

---

## [0.5.0] - 2026-09-18
### 🚀 Added

- **Background image first-show fade**: Background images now fade in smoothly when the plugin starts or is enabled, including after the workspace finishes loading. Later image changes and appearance adjustments remain immediate.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **背景图首次显示淡入**：插件启动或启用后，背景图会在工作区准备好时平滑淡入；之后更换图片或调整外观仍会立即生效。

</details>

---

## [0.4.1] - 2026-09-09
### 🚀 Added

- **Shuffle button hint**: The image value row now shows a visible hint under the input explaining that the shuffle button picks one of the local image variables — the explanation moved out of the crowded field description.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **随机按钮提示**：图片值输入框下方现在会显示一条可见提示，说明随机按钮会从本地图片变量中选择一个——说明文字从原本拥挤的字段描述中独立出来。

</details>

---

## [0.4.0] - 2026-09-09
### 🚀 Added

- **Per-image random scope**: Each registered image variable can now choose which random background pools include it — all (default), light only, dark only, or none. The choice lives on a compact icon button that opens the picker on click.
- **Settings page restructure**: The image variable list and the note path rules moved into their own subpages. The add button was repositioned and a filter box added for when the list grows long.
- **Appearance reset all**: Each Appearance page now ends with a "Reset all" button that restores every parameter on the page — display, filter, and layout — to that mode's defaults. The image value itself is not part of the page and stays untouched.

### ⚡ Changed

- **Filter slider ranges**: Brightness, contrast, and saturate cap at 150% (down from 200%) since values beyond that are rarely useful, and the blur slider now steps in whole pixels (1 px instead of 0.5 px). Saved values above the new caps are kept until the slider is moved.
- **Bare variable names in Image value**: The background image value now accepts a bare custom property name — typing `--image-1` is stored as `var(--image-1)` automatically, so both forms validate, preview, and resolve identically.
- **No-repeat randomness**: Randomizing the background image now keeps an in-memory cache of the last three picks and avoids them, so consecutive randoms no longer alternate between the same images.
- **Diagnostics panel polish**: The "Live status" panel is capped at 400 px and scrolls internally, so long rule lists no longer stretch the settings page.

### 🐛 Fixed

- **Preview tile on first open**: Image preview tiles now refresh immediately after typing a vault path, including the first settings open after a plugin reload — the variable is republished into the settings document directly instead of relying on `activeDocument`, which can lag on detached settings windows.
- **Add button overflow**: In narrow panels the button now shrinks and truncates its label with an ellipsis ("Add image...") instead of overflowing the frame.
- **Diagnostics panel visible again**: The "Live status" panel is now anchored inside its setting row. Obsidian 1.14's declarative settings re-render silently detaches extra siblings placed in the group list, which left the panel empty; wrapping the row keeps the panel on its own full-width line and preserves it across re-renders.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **图片随机范围**：每个注册的图片变量现在可以选择参与哪些随机背景池——全部（默认）、仅亮色、仅暗色，或不参与随机。选项收纳在一个紧凑的图标按钮上，点击弹出选择菜单。
- **设置页面重构**：图片变量列表和笔记路径规则移入独立的子页面。调整添加按钮的位置，并增加过滤框，用于列表项目较多的时候。
- **外观页全部重置**：每个外观页底部新增「全部重置」按钮，一键将该页显示、滤镜、布局参数恢复到对应模式的默认值。图片值本身不属于该页，不会被改动。

### ⚡ 变更

- **滤镜滑块范围**：亮度、对比度、饱和度上限从 200% 降为 150%（更高的值很少实用）；模糊滑块步长改为整像素（1 px，原为 0.5 px）。已保存的超上限数值会保留，直到再次拖动滑块。
- **图片值支持裸变量名**：背景图片值现在接受不带 var() 的变量名——输入 `--image-1` 会自动存为 `var(--image-1)`，两种写法的校验、预览和解析行为完全一致。
- **随机不重复**：随机背景图现在会在内存中缓存最近三次的选择并避开它们，连续随机不再出现来回切换的情况。
- **诊断面板优化**：「实时状态」面板高度上限 400 px，内部滚动，超长规则列表不再拉长设置页。

### 🐛 修复

- **首次打开时预览不刷新**：输入路径后图片预览立即刷新，包括插件重载后第一次打开设置页的情况——现在直接向设置页所在文档重新发布变量，不再依赖在独立设置窗口可能滞后更新的 `activeDocument`。
- **添加按钮溢出**：窄面板下按钮自动收缩并以省略号截断文字（"Add image..."），不再超出边框。
- **诊断面板重新可见**：「实时状态」面板现在固定在所属设置行内部。Obsidian 1.14 的声明式设置重渲染时会静默移除挂在分组列表里的额外兄弟节点，导致面板空白；让设置行换行后，面板独占一行并在重渲染后保持可见。

</details>

---

## [0.3.5] - 2026-08-07
### 🐛 Fixed

- **Appearance slider values**: Read the current setting value when rendering each slider so mobile Settings pages show the latest Dark appearance value after navigating away and back.
- **Frameless title bar background**: Make the top-right title bar button container transparent in non-fullscreen frameless windows.
- **Dynamic list button layout**: Clear stale rule-row classes from Add path rule and Add image variable rows after dynamic list updates.

<details>
<summary>中文说明（点击展开）</summary>

### 🐛 修复

- **外观滑块数值**：每次渲染滑块时读取当前设置值，修复移动端离开并重新进入 Dark 外观页面后仍显示旧值的问题。
- **无框窗口标题栏背景**：让非全屏无框窗口右上角的标题栏按钮容器保持透明。
- **动态列表按钮布局**：动态列表更新后清理「添加路径规则」和「添加图片变量」按钮行残留的规则行 class。

</details>

---

## [0.3.4] - 2026-08-07
### 🚀 Added

- **Light/dark background images**: Optionally configure separate image values and appearance settings for `theme-light` and `theme-dark` windows, while retaining the existing global configuration as the default.
- **Mode-aware random backgrounds**: Random background selection now updates the image value for the current light or dark mode when separate backgrounds are enabled.

### ⚡ Changed

- **Background settings layout**: Keep each image value directly paired with its corresponding Appearance page.
- **Startup randomization default**: Keep `Choose a random background image on startup` disabled by default.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **明暗模式背景图**：可分别为 `theme-light` 和 `theme-dark` 窗口设置图片值与外观，同时保留原有全局配置作为默认配置。
- **按模式随机背景**：启用明暗模式背景后，随机背景图片只更新当前明暗模式对应的图片值。

### ⚡ 变更

- **背景设置布局**：每个 Image value 都会紧跟对应的 Appearance 设置。
- **启动随机背景默认值**：默认关闭「Choose a random background image on startup」。

</details>

---

## [0.3.3] - 2026-08-07
### 🚀 Added

- **Slider reset controls**: Add localized reset buttons to image opacity and every background filter slider, restoring each control to its canonical default value.

### ⚡ Changed

- **Appearance organization**: Keep opacity and blend mode under Display, reorder filters for faster adjustment, and move size, position, and repeat into a final Layout group while hiding the unused Attachment control.
- **Status bar surface**: Preserve the theme's status bar background instead of forcing it transparent when the built-in canvas background is enabled.

### 🐛 Fixed

- **Detached Settings synchronization**: Publish theme classes, image variables, and background properties across the main window, independent Settings window, and workspace popouts so live changes affect every window.
- **First-open image previews**: Publish image variables directly to the detached Settings document during its first render, eliminating the focus timing race that left previews empty until an image was selected again.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **滑块重置控件**：为图片不透明度和所有背景滤镜滑块添加本地化重置按钮，可将各项恢复为统一定义的默认值。

### ⚡ 变更

- **外观设置整理**：在「显示」中仅保留不透明度与混合模式，重新排列滤镜顺序，并将尺寸、位置和重复方式移至末尾的「布局」组，同时隐藏未使用的「附着方式」控件。
- **状态栏表面**：启用内置画布背景时不再强制状态栏透明，保留当前主题定义的状态栏背景。

### 🐛 修复

- **独立设置窗口同步**：在主窗口、独立设置窗口和工作区弹出窗口之间同步发布主题类、图片变量与背景属性，确保实时调整作用于所有窗口。
- **首次打开图片预览**：独立设置窗口首次渲染时直接向其文档发布图片变量，消除因窗口焦点切换时序导致的空白预览，无需重新选择图片。

</details>

---

## [0.3.2] - 2026-08-07
### 🚀 Added

- **Background image previews**: Show a compact source preview beside the Image value controls and a full Appearance preview that reflects the configured opacity, blend mode, sizing, positioning, repeat, and filters.

### ⚡ Changed

- **Efficient live updates**: Apply Appearance changes only to the background service and update only CSS custom properties whose values changed, avoiding unrelated resource, theme, and note-path work while adjusting controls.

### 🐛 Fixed

- **Official review compliance**: Move background-layer rules into the static plugin stylesheet and publish runtime background and resource values through CSS custom properties, eliminating forbidden runtime `<style>` elements and lint suppressions.
- **Image value guidance**: Explain that bare custom properties such as `--image` must be wrapped as `var(--image)`, with localized guidance to copy a ready-to-use variable from its preview.
- **Responsive Image value layout**: Keep the input and shuffle button together, place the preview and validation feedback on separate rows, and wrap long CSS image examples within narrow settings panes.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **背景图片预览**：在「图片值」控件旁显示紧凑的源图片预览，并在「外观」页面显示完整预览，实时反映不透明度、混合模式、尺寸、位置、重复方式和滤镜设置。

### ⚡ 变更

- **高效实时更新**：调整外观控件时仅应用背景服务，并只更新值发生变化的 CSS 自定义属性，避免重复执行无关的资源变量、主题和笔记路径处理。

### 🐛 修复

- **官方审核合规性**：将背景图层规则迁移至插件静态样式表，并通过 CSS 自定义属性发布运行时背景与资源值，彻底移除审核禁止的运行时 `<style>` 元素和 lint 规则禁用指令。
- **图片值输入指引**：输入 `--image` 等裸 CSS 自定义属性时，明确提示使用 `var(--image)` 包裹，并引导用户点击预览复制可直接使用的变量值。
- **图片值响应式布局**：保持输入框与随机按钮位于同一行，将预览和校验提示分别放置在后续行，并确保窄设置面板中的长 CSS 图片示例能够正常换行。

</details>

---

## [0.3.1] - 2026-08-07
### 🚀 Added

- **Flexible background image values**: Accept complete CSS `background-image` expressions such as `var(--image)`, remote `url(...)` values, and gradients, with syntax validation and a privacy notice for remote image hosts.

### ⚡ Changed

- **Ready-to-use image references**: Store the built-in background as an `imageValue` and make random selection insert `var(--name)` so copied local image references can be pasted directly.
- **Obsidian DOM helpers**: Create dynamic style and diagnostics elements with Obsidian's `createEl` and `createDiv` helpers for API compliance.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **灵活的背景图片值**：支持填写完整的 CSS `background-image` 表达式，例如 `var(--image)`、远程 `url(...)` 和渐变，并提供语法校验与远程图片隐私提示。

### ⚡ 变更

- **可直接使用的图片引用**：内置背景改为保存 `imageValue`，随机选择会直接填入 `var(--name)`，复制的本地图片引用可以直接粘贴使用。
- **Obsidian DOM 辅助方法**：动态样式和诊断元素改用 Obsidian 的 `createEl` 与 `createDiv`，符合官方 API 规范。

</details>

---

## [0.3.0] - 2026-08-06
### 🚀 Added

- **Built-in background image**: Apply an enabled local image variable to the Obsidian canvas with random selection, opacity, blend mode, size, position, repeat, and attachment controls.
- **Background filters**: Adjust the background image layer with CSS filters — brightness, contrast, saturation, grayscale, sepia, invert, hue rotate, and blur — from the new Appearance sub-page.

### ⚡ Changed

- **Declarative settings on Obsidian 1.13**: The settings tab now uses the declarative settings API introduced in Obsidian 1.13.0, raising the minimum required Obsidian version to 1.13.0. Background display options (opacity, blend mode, size, position, repeat, attachment) and filters are grouped together in an Appearance sub-page under Background image.

### 🐛 Fixed

- **Resource variable publishing**: Publish vault resource variables in a dedicated stylesheet so they remain available to computed-style consumers without modifying the `html` element's inline style.
- **Resource variable preview**: Read computed styles when validating image variables, keeping the settings preview working with stylesheet-published variables.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **内置背景图片**：将已启用的本地图片变量直接应用到 Obsidian 画布，支持随机选择、不透明度、混合模式、尺寸、位置、重复方式和附着方式设置。
- **背景滤镜**：在新的「外观」子页面中使用 CSS 滤镜调整背景图片图层——亮度、对比度、饱和度、灰度、褐色、反色、色相旋转和模糊。

### ⚡ 变更

- **基于 Obsidian 1.13 的声明式设置**：设置页改用 Obsidian 1.13.0 引入的声明式设置 API，最低所需 Obsidian 版本提升至 1.13.0。背景显示选项（不透明度、混合模式、尺寸、位置、重复方式、附着方式）与滤镜一同归入「背景图片」下的「外观」子页面。

### 🐛 修复

- **资源变量发布**：将库内资源变量发布到专用样式表中，使其可被计算样式读取，同时避免修改 `html` 元素的内联样式。
- **资源变量预览**：校验图片变量时读取计算样式，确保变量改用样式表发布后设置页预览仍能正常工作。

</details>

## [0.2.1] - 2026-07-26

### 🐛 Fixed

- **Startup image variables**: Re-resolve vault image rules after the workspace layout is ready, so CSS variables remain available after restarting Obsidian.

<details>
<summary>中文说明（点击展开）</summary>

### 🐛 修复

- **启动时的图片变量**：在工作区布局就绪后重新解析库内图片规则，确保重启 Obsidian 后 CSS 变量仍会生效。

</details>

---

## [0.2.0] - 2026-07-26

### 🚀 Added

- **Localized interface**: Translate commands, notices, settings, validation, and diagnostics into English, Simplified Chinese, Traditional Chinese, and Japanese.

### ⚡ Changed

- **Minimum Obsidian version**: Require 1.8.7 to use Obsidian's supported language API.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **界面本地化**：为命令、通知、设置、校验提示和诊断提供英文、简体中文、繁体中文与日语翻译。

### ⚡ 变更

- **最低 Obsidian 版本**：升级至 1.8.7，以使用 Obsidian 支持的语言 API。

</details>

---

## [0.1.1] - 2026-07-25

### 🐛 Fixed

- **Release validation**: Check manifest metadata, package dependencies, and stylesheet declarations before a release.
- **Build dependencies**: Use Node's built-in module list instead of the redundant `builtin-modules` package.

<details>
<summary>中文说明（点击展开）</summary>

### 🐛 修复

- **发布校验**：在发布前检查 manifest 元数据、package 依赖和样式表声明。
- **构建依赖**：改用 Node 内置模块列表，移除冗余的 `builtin-modules` 包。

</details>

---

## [0.1.0] - 2026-07-25

### 🚀 Added

- **Local image variables**: Map selected vault images to stable CSS variables for `background-image` and other CSS properties.
- **Theme context**: Publish the active theme as a CSS class for theme-scoped snippet overrides.
- **Batch note CSS classes**: Apply configured classes to notes that match folder prefixes or keywords.

<details>
<summary>中文说明（点击展开）</summary>

### 🚀 新增

- **本地图片变量**：将库内选定图片映射为稳定的 CSS 变量，可用于 `background-image` 等 CSS 属性。
- **主题上下文**：将当前主题发布为 CSS 类，便于编写仅对该主题生效的 CSS 片段覆盖。
- **笔记批量 CSS 类名**：为路径前缀或关键词匹配的笔记自动应用配置好的 CSS 类名。

</details>
