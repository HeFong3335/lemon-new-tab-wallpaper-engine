[![Lemon New Tab Wallpaper Engine Edition](https://socialify.git.ci/HeFong3335/lemon-new-tab-wallpaper-engine/image?custom_description=A+local-first+new+tab+enhanced+with+Wallpaper+Engine+wallpapers+and+Steam+Workshop&description=1&font=Jost&language=1&logo=https%3A%2F%2Fraw.githubusercontent.com%2FHeFong3335%2Flemon-new-tab-wallpaper-engine%2Fmain%2Fassets%2Ficon.svg&owner=1&pattern=Circuit+Board&stargazers=1&theme=Auto)](https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine)

<div align="center">

[简体中文](README.md) | English\
[Terms of Service](docs/TERMS_OF_SERVICE_en.md) | [Privacy Policy](docs/PRIVACY_POLICY_en.md)

</div>

# Lemon New Tab · Wallpaper Engine Edition

> [!NOTE]
> This is a personal enhanced edition of [Redlnn/lemon-new-tab](https://github.com/Redlnn/lemon-new-tab) developed by [HeFong3335](https://github.com/HeFong3335). It keeps the original project's clean, local-first new tab experience and adds Wallpaper Engine scene/video wallpapers, auto rotation, and Steam Workshop support.
>
> This project is not an official release of Lemon New Tab and is licensed under AGPL-3.0. The original project's copyright and contributions remain with its author. This project is not affiliated with Wallpaper Engine or Steam.

## Installation

This project is currently installed by building it from source and loading it as a local extension; it is not distributed through browser extension stores:

1. Build the extension as described in [Build from source](#build-from-source):
   - Chrome: run `pnpm build` or `pnpm zip`; output is in `.output/chrome-mv3`;
   - Edge: run `pnpm build:edge` or `pnpm zip:edge`; output is in `.output/edge-mv3`.
2. Open `edge://extensions` or `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the build directory.
4. Open a new tab, open the settings menu at the bottom-right, go to **Wallpaper preferences → WE Wallpaper**, and click **Add folder** to import your Wallpaper Engine `projects` folder or a downloaded Workshop item folder.

## Features

Make every new tab feel fast, effortless, and enjoyable.

In addition to the features inherited from Lemon New Tab, this edition adds:

- **Local Wallpaper Engine wallpapers**: run local Wallpaper Engine scene and video wallpapers in Edge / Chrome. The extension only reads files from folders you authorize through the file picker and never uploads wallpaper content;
- **Auto rotation**: switch between local WE wallpapers at a custom interval in seconds or minutes, with tag filtering (any or all matching) for both scene and video wallpapers;
- **Steam Workshop**: search the Workshop from the extension with your own Steam Web API key, filter by official tags, and always exclude adult content. Without an API key you can still browse, subscribe, and download items in the Steam client and then add the corresponding folder to your local library;
- **Permission recovery notice**: if the browser revokes local folder read access after a restart, the new tab shows a re-authorization notice and restores the wallpaper automatically once access is granted. Choosing **Allow on every visit** prevents the prompt from returning after future restarts.

It also retains the core features of Lemon New Tab:

- **🔍 Flexible Search**: Bing, Google, Baidu, DuckDuckGo, Yandex, and other search engines, with search suggestions, history, and custom engines;
- **🧭 Quick Links**: automatically display most-visited sites, or add, pin, and rearrange your own links with groups, pages, scrolling, Dock, and Launchpad layouts;
- **🔖 Browser Bookmarks**: search, open, edit, delete, and rearrange browser bookmarks without leaving the new tab;
- **🖼️ Rich Wallpapers**: Bing's daily image, online image APIs, local images and videos, plus Wallpaper Engine scene and video wallpapers;
- **🎨 Highly Customizable**: layouts, theme colors, component styles, and dynamic theme colors extracted from the wallpaper;
- **🕒 Useful Without Distractions**: clock, date, seconds, lunar calendar, poems, quotes, or custom text;
- **⚡ Fast and Easy to Use**: optimized loading and resource usage, responsive layouts, and performance switches;
- **🔄 Easy Backup**: import and export extension settings for backup or migration;
- **⚛️ Built for Trust**: open-sourced under AGPL-3.0 and does not actively collect or send private data.

## Wallpaper Engine and Steam Workshop

### Local Wallpapers

In **Wallpaper preferences → WE Wallpaper**, click **Add folder** and choose your Wallpaper Engine `projects` folder or a downloaded Workshop item folder. The extension lists the scene and video wallpapers inside:

- Scene wallpapers are rendered by the bundled WebWallGL inside a sandboxed iframe with SceneScript disabled and audio muted. The extension only reads files from folders you grant through the file picker and never uploads wallpaper content;
- Only scene and video wallpapers are supported; web, GIF, image, and application wallpapers are not available in this feature;
- Folders are added manually and wallpapers are switched manually; there is no automatic downloader or whole Steam library import;
- The Wallpaper Engine entry relies on Chromium sandbox pages and the File System Access API, so it appears only in Edge / Chrome and is not offered in Firefox.

### Auto Rotation

- Enable **Auto rotation** on the WE Wallpaper page to switch between local wallpapers at a custom interval in seconds or minutes;
- Filter the rotation pool by local wallpaper tags; with multiple tags, support matching any or all tags;
- Both scene and video wallpapers are supported.

### Steam Workshop

- The **Steam** tab opens Steam's official login page and lets you search the Workshop with your own Steam Web API key;
- Without an API key you can still open the Steam Workshop directly from the extension, browse, subscribe, and download items in Steam, then add the matching folder to your local library;
- In-extension search supports filtering by official tags (any or all matching for multiple tags); adult-rated content is always excluded, never shown, and cannot be searched;
- For items that are not installed, the details page opens their Workshop page directly in the Steam client through `steam://url/CommunityFilePage/<id>`. Because Steam does not expose a subscription API to regular users, the extension cannot subscribe for you; subscribe and download in the Steam client, then add the matching `steamapps/workshop/content/431960/<id>` folder to your local library;
- API keys are stored only in this browser's local extension storage and are sent only to the Steam Web API.

### Re-authorization After a Browser Restart

The browser may revoke local folder read access after a restart. The new tab then shows a re-authorization notice:

1. Click **Allow access**;
2. Choose **Allow on every visit** in the browser's file access prompt;
3. The wallpaper restores automatically after access is granted, and future restarts won't ask again.

If you choose **Allow this time**, the browser will ask again after the next restart.

## Changelog

- 2026-12-17: Initial enhanced edition based on Lemon New Tab, adding Wallpaper Engine scene/video wallpapers, auto rotation, tag filtering, and Steam Workshop support;
- 2026-12-17: Added a folder re-authorization notice after restarts and guidance for the **Allow on every visit** persistent permission.

See [GitHub Commits](https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine/commits/main) for more history.

## Browser Compatibility

|                 Browser                  | Supported |              Notes               |
| :--------------------------------------: | :-------: | :------------------------------: |
|                  Chrome                  |    ✅     |       Chrome 125 and above       |
|                   Edge                   |    ✅     |        Edge 125 and above        |
|                 Firefox                  |    ✅     |      Firefox 147 and above       |
|              Firefox Mobile              |    ❌     | Unable to replace native new tab |
|               Edge Mobile                |    ❌     | Unable to replace native new tab |
| Other Chromium-based<br/>Mobile Browsers |    ❓     |             untested             |

> This project keeps the responsive layout from Lemon New Tab, but has not been tested or published for mobile browsers, so compatibility is not guaranteed.
>
> Wallpaper Engine and Steam Workshop features are available only in Chromium-based browsers such as Edge and Chrome; the WE entry is not shown in Firefox.

## Preview

<details>
<summary>Click to expand screenshots (from the original project)</summary>

![Standard homepage](./preview/1.webp)\
![Solid-color background homepage](./preview/2.webp)\
![Homepage with Dock and large clock](./preview/3.webp)\
![Launchpad](./preview/4.webp)\
![Search page](./preview/5.webp)\
![Settings page](./preview/6.webp)

</details>

### Comparison with Lime Start Page

> [!NOTE]
> This project is based on Lemon New Tab, which imitates parts of Lime Start Page's appearance, and adds Wallpaper Engine and Steam Workshop features.

| Feature                      | This Project |    Lime Start Page    |
| :--------------------------- | :----------: | :-------------------: |
| Most-visited sites           |      ✅      |          ❌           |
| Search browser bookmarks     |      ✅      |          ❌           |
| Custom wallpaper             |      ✅      |          ✅           |
| Dynamic theme colors (Monet) |      ✅      |          ❌           |
| Dark mode                    |      ✅      |          ✅           |
| Video wallpaper              |      ✅      |          ✅           |
| Wallpaper Engine wallpapers  |      ✅      |          ❌           |
| Auto rotation and tag filter |      ✅      |          ❌           |
| Steam Workshop               |      ✅      |          ❌           |
| Quotes                       |      ✅      |          ✅           |
| Custom quick links           |      ✅      | ✅ (account required) |
| Custom search engines        |      ✅      | ✅ (account required) |
| Notes                        |      ✅      |          ✅           |
| Weather                      |      ❌      |          ✅           |
| Personal project promotion   |      ❌      |          ✅           |

## Project Background

Lemon New Tab is a clean, local-first, open-source new tab extension. I wanted to add some capabilities that fit my own daily use on top of it, so I built this project based on [Redlnn/lemon-new-tab](https://github.com/Redlnn/lemon-new-tab):

1. Run local Wallpaper Engine scene and video wallpapers directly in the new tab;
2. Support auto rotation and tag filtering for local WE wallpapers;
3. Browse the Steam Workshop safely inside the extension and add downloaded items to the local library;
4. Keep the original project's local-first, clean, customizable, and open-source experience.

## Development

This project is built with Vue 3 (TypeScript) + Element Plus + WXT and follows the source structure of Lemon New Tab.

### Common Commands

```sh
pnpm install
pnpm dev            # Chrome development mode
pnpm dev:edge       # Edge development mode
pnpm dev:firefox    # Firefox development mode
pnpm type-check     # Type checking
pnpm lint:check     # Code and style checks
pnpm build          # Build the Chrome extension
pnpm build:edge     # Build the Edge extension
pnpm build:firefox  # Build the Firefox extension
pnpm zip            # Package the Chrome extension
pnpm zip:edge       # Package the Edge extension
pnpm zip:firefox    # Package the Firefox extension
```

### Build from Source

#### Chrome

```sh
git clone https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine.git
cd lemon-new-tab-wallpaper-engine
pnpm install
# pnpm dev  # Run development mode
pnpm build  # Build as an (unminified) Chrome extension
pnpm zip    # Package the Chrome extension
```

#### Edge

```sh
git clone https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine.git
cd lemon-new-tab-wallpaper-engine
pnpm install
# pnpm dev:edge  # Run development mode
pnpm build:edge  # Build the Edge extension
pnpm zip:edge    # Package the Edge extension
```

#### Firefox

```sh
git clone https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine.git
cd lemon-new-tab-wallpaper-engine
pnpm install
# pnpm dev:firefox  # Run development mode
pnpm build:firefox  # Build as an (unpacked and unsigned) Firefox extension
pnpm zip:firefox    # Package the Firefox extension
```

## Known Issues

1. Inherited from upstream: some Chromium-based browsers on Windows may freeze at startup. Disabling **GPU hardware acceleration** or switching **Choose ANGLE graphics backend** to `OpenGL` in [Experiments](chrome://flags/#use-angle) can help. This is likely caused by GPU driver or system issues; other backends may also work but could reduce frame rates.
2. Inherited from upstream: Edge on some Windows devices may show a black screen when using a video wallpaper. Disabling hardware acceleration does not resolve it, but setting the wallpaper container's `filter` to `none` restores the video. In the investigated case, reinstalling the browser helped.
3. Wallpaper Engine supports only scene and video wallpapers. SceneScript is disabled and audio is muted, so scenes that depend on SceneScript may not display fully.
4. The browser may require local folder re-authorization after a restart; choose **Allow on every visit** as prompted, or the browser will ask again after the next restart.
5. Requesting a Steam Web API key may require Steam Mobile Authenticator. The extension cannot subscribe to Workshop items for you; subscribe and download in the Steam client.

## Credits

- [Redlnn/lemon-new-tab](https://github.com/Redlnn/lemon-new-tab): the original project and source of the inherited features, design, and implementation;
- [Lime Start Page](https://limestart.cn/): inspiration for Lemon New Tab's layout, animations, and some CSS;
- [Light Tab Page](https://github.com/Devifish/light-tab-page): source of the custom wallpaper storage implementation;
- [Jinrishici](https://www.jinrishici.com/) and [Hitokoto](https://hitokoto.cn/): quote providers;
- [Deskland](https://github.com/BLEZZ0102/Deskland): source and inspiration for dynamic wallpapers;
- WebWallGL (MIT, see [LICENSE-WEBWALLGL](public/LICENSE-WEBWALLGL.txt)): rendering support for Wallpaper Engine scene wallpapers;
- Thanks to the original author and all contributors of Lemon New Tab.

## License

This project is open-sourced under the AGPL-3.0 License. Because it is based on [Redlnn/lemon-new-tab](https://github.com/Redlnn/lemon-new-tab), the original project's license and copyright notices also apply. Third-party code, assets, and brand identifiers may be subject to their own licenses or rights; see [Third-party notices](THIRD_PARTY_NOTICES.md) and the [WebWallGL license](public/LICENSE-WEBWALLGL.txt) for details.
