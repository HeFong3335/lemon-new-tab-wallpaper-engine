[![Lemon New Tab Wallpaper Engine Edition](https://socialify.git.ci/HeFong3335/lemon-new-tab-wallpaper-engine/image?custom_description=%E5%9F%BA%E4%BA%8E%E6%9F%A0%E6%AA%AC%E8%B5%B7%E5%A7%8B%E9%A1%B5%E7%9A%84%E5%A2%9E%E5%BC%BA%E7%89%88%E6%96%B0%E6%A0%87%E7%AD%BE%E9%A1%B5%EF%BC%8C%E6%94%AF%E6%8C%81+Wallpaper+Engine+%E5%A3%81%E7%BA%B8%E4%B8%8E+Steam+%E5%88%9B%E6%84%8F%E5%B7%A5%E5%9D%8A&description=1&font=Jost&language=1&logo=https%3A%2F%2Fraw.githubusercontent.com%2FHeFong3335%2Flemon-new-tab-wallpaper-engine%2Fmain%2Fassets%2Ficon.svg&owner=1&pattern=Circuit+Board&stargazers=1&theme=Auto)](https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine)

<div align="center">

[English](README_en.md) | 简体中文\
[服务条款](docs/TERMS_OF_SERVICE.md) | [隐私政策](docs/PRIVACY_POLICY.md)

</div>

# 柠檬起始页 · Wallpaper Engine 增强版

> [!NOTE]
> 本项目是我（[HeFong3335](https://github.com/HeFong3335)）基于 [Redlnn/lemon-new-tab](https://github.com/Redlnn/lemon-new-tab)（柠檬起始页）开发的增强版新标签页扩展。它保留了原项目简洁、本地优先的体验，并新增 Wallpaper Engine 场景/视频壁纸、自动轮换和 Steam 创意工坊功能。
>
> 本项目不是柠檬起始页官方版本，遵循 AGPL-3.0 许可证；原项目的版权与贡献归原作者所有。本项目与 Wallpaper Engine、Steam 官方无关。

## 安装

本项目目前通过源码构建后加载本地扩展使用，不通过浏览器扩展商店分发：

1. 按下方[构建](#从源码构建)说明生成扩展产物：
   - Chrome：`pnpm build` 或 `pnpm zip`，产物位于 `.output/chrome-mv3`；
   - Edge：`pnpm build:edge` 或 `pnpm zip:edge`，产物位于 `.output/edge-mv3`。
2. 打开 `edge://extensions` 或 `chrome://extensions`，开启「开发人员模式」。
3. 点击「加载解压缩的扩展」，选择对应产物目录。
4. 打开新标签页，在右下角设置中进入「背景偏好设置 → WE 壁纸」，点击「添加文件夹」导入 Wallpaper Engine 的 `projects` 文件夹或创意工坊物品文件夹。

## 功能概览

让每次打开新标签页，都成为一次轻快、顺手又赏心悦目的开始。

本项目在柠檬起始页原有功能的基础上新增：

- **Wallpaper Engine 本地壁纸**：在 Edge / Chrome 中直接运行本地 Wallpaper Engine 场景与视频壁纸；扩展只读取你通过文件选择器授权的文件夹，不会上传壁纸内容；
- **自动轮换**：可按自定义的秒数或分钟数在本地 WE 壁纸间切换，支持按标签筛选（任一或全部匹配），场景与视频壁纸都支持；
- **Steam 创意工坊**：可使用自己的 Steam Web API 密钥在扩展内搜索工坊物品，支持官方标签筛选并始终排除成人内容；没有 API 密钥时也可以直接在 Steam 客户端中浏览、订阅并下载，再把对应文件夹添加到本地库；
- **重启后的权限恢复提示**：浏览器重启后若收回本地文件夹读取权限，新标签页顶部会显示重新授权提示，授权完成后自动恢复壁纸；选择「每次访问都允许」后，后续重启无需再次授权。

同时保留柠檬起始页的核心功能：

- **🔍 灵活搜索**：支持 Bing、Google、百度、DuckDuckGo、Yandex 等搜索引擎，提供搜索联想、搜索历史和自定义搜索引擎；
- **🧭 快速导航**：自动展示最常访问的网站，也可以添加、置顶和拖动整理自己的链接，支持分组、分页、滚动、Dock 和 Launchpad 布局；
- **🔖 浏览器书签**：直接搜索、打开、编辑、删除和拖动整理浏览器书签；
- **🖼️ 丰富壁纸**：支持 Bing 每日一图、在线图片 API、本地图片和视频壁纸，以及 Wallpaper Engine 场景与视频壁纸；
- **🎨 高度个性化**：自定义布局、主题色、组件样式，以及从壁纸提取的动态主题色；
- **🕒 实用但不打扰**：时钟、日期、秒数、农历、古诗词、励志语录或自定义文字；
- **⚡ 快速且易用**：针对加载和占用持续优化，支持响应式布局和各项性能开关；
- **🔄 方便备份**：导入、导出扩展设置，方便备份和迁移；
- **⚛️ 使用更放心**：AGPL-3.0 开源，不主动收集或发送隐私数据。

## Wallpaper Engine 与 Steam 创意工坊

### 本地壁纸

在「壁纸偏好 → WE 壁纸」中点击「添加文件夹」，选择 Wallpaper Engine 的 `projects` 文件夹或已下载的创意工坊物品文件夹，扩展会列出其中的场景与视频壁纸：

- 场景壁纸通过打包在扩展内的 WebWallGL 在沙箱 iframe 中渲染，脚本（SceneScript）处于禁用状态并静音；扩展只读取你通过文件选择器授权的目录中的文件，不会上传壁纸内容；
- 只支持场景（scene）与视频（video）类型；网页、GIF、图片和应用程序类壁纸不在此功能中；
- 目前只提供手动添加文件夹和手动切换壁纸，不包含自动下载或导入整个 Steam 库的功能；
- Wallpaper Engine 入口依赖 Chromium 的 sandbox 页面与 File System Access API，仅在 Edge / Chrome 中显示，Firefox 不提供此入口。

### 自动轮换

- 在 WE 壁纸页开启「自动轮换」后，可按自定义的秒数或分钟数在本地壁纸间切换；
- 可按本地壁纸标签筛选参与轮换的壁纸，多个标签支持任一或全部匹配；
- 场景与视频壁纸都支持轮换。

### Steam 创意工坊

- 「Steam」页会打开 Steam 官方登录页完成登录，并可用你自己的 Steam Web API 密钥搜索创意工坊；
- 没有 API 密钥时，也可以直接从扩展打开 Steam 创意工坊页面，在 Steam 中浏览、订阅并下载物品后，把对应文件夹加入本地库；
- 扩展内搜索支持按官方标签筛选（多个标签可选任一或全部匹配），成人分级内容始终被排除、不显示且无法搜索；
- 对于尚未安装的物品，详情页会通过 Steam 客户端协议链接 `steam://url/CommunityFilePage/<id>` 直接打开其创意工坊页面。由于 Steam 没有向普通用户开放订阅接口，扩展无法代你订阅；请在 Steam 客户端中订阅并下载后，把对应的 `steamapps/workshop/content/431960/<id>` 文件夹添加到本地库；
- API 密钥只保存在当前浏览器的本地扩展存储中，并且只会发送给 Steam Web API。

### 浏览器重启后的重新授权

浏览器重启后可能会收回本地文件夹的读取权限。此时新标签页顶部会显示重新授权提示：

1. 点击「重新授权」；
2. 在浏览器弹出的文件访问权限提示中选择「每次访问都允许」；
3. 授权完成后壁纸会自动恢复，之后重启浏览器无需再次授权。

如果选择「本次允许」，下次重启后仍会再次询问。

## 更新记录

- 2026-12-17：基于柠檬起始页完成这个增强版，新增 Wallpaper Engine 场景/视频壁纸、自动轮换、标签筛选与 Steam 创意工坊支持；
- 2026-12-17：增加重启后的文件夹重新授权提示与「每次访问都允许」权限持久化引导。

更多提交记录见 [GitHub Commits](https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine/commits/main)。

## 浏览器兼容性

|                浏览器                | 支持 |          说明          |
| :----------------------------------: | :--: | :--------------------: |
|                Chrome                |  ✅  | Chrome 125 及更高版本  |
|                 Edge                 |  ✅  |  Edge 125 及更高版本   |
|               Firefox                |  ✅  | Firefox 147 及更高版本 |
|            Firefox Mobile            |  ❌  |  无法取代原生新标签页  |
|             Edge Mobile              |  ❌  |  无法取代原生新标签页  |
| 其他基于 Chromium<br/>的移动端浏览器 |  ❓  |        未经测试        |

> 本项目沿用柠檬起始页的响应式布局，但未在移动端浏览器上测试或上架，故不保证兼容性。
>
> Wallpaper Engine 与 Steam 创意工坊功能仅支持 Edge / Chrome 等 Chromium 浏览器，Firefox 不显示 WE 入口。

## 界面预览

<details>
<summary>点击展开图片（来自原项目界面）</summary>

![普通主页](./preview/1.webp)\
![纯色背景主页](./preview/2.webp)\
![带Dock和大时钟的主页](./preview/3.webp)\
![Launchpad](./preview/4.webp)\
![搜索页面](./preview/5.webp)\
![设置页面](./preview/6.webp)

</details>

### 与青柠起始页对比

> [!NOTE]
> 本项目基于柠檬起始页开发，保留了它模仿青柠起始页的布局与动画，并补充了 Wallpaper Engine 与 Steam 创意工坊等功能。

|           主要功能           |  本项目  |    青柠起始页    |
| :--------------------------: | :------: | :--------------: |
|         最常访问网站         |    ✅    |        ❌        |
|        查找浏览器书签        |    ✅    |        ❌        |
|          自定义壁纸          |    ✅    |        ✅        |
| 动态主题色<br />（莫奈取色） |    ✅    |        ❌        |
|           深色模式           |    ✅    |        ✅        |
|           视频壁纸           |    ✅    |        ✅        |
| Wallpaper Engine 壁纸        |    ✅    |        ❌        |
| 自动轮换与标签筛选           |    ✅    |        ❌        |
| Steam 创意工坊               |    ✅    |        ❌        |
|             一言             |    ✅    |        ✅        |
|        自定义快速导航        |    ✅    | ✅（需注册账号） |
|        自定义搜索引擎        |    ✅    | ✅（需注册账号） |
|             便签             |    ✅    |        ✅        |
|             天气             |    ❌    |        ✅        |
|         个人项目推广         |    ❌    |        ✅        |

## 项目缘起

柠檬起始页本身是一个简洁、本地优先的开源新标签页扩展。我在日常使用中希望在此基础上增加一些更符合自己需求的能力，因此基于 [Redlnn/lemon-new-tab](https://github.com/Redlnn/lemon-new-tab) 制作了这个项目：

1. 在新标签页中直接运行本地 Wallpaper Engine 场景与视频壁纸；
2. 支持本地 WE 壁纸的自动轮换和标签筛选；
3. 在扩展内安全地浏览 Steam 创意工坊，并把已下载的物品加入本地库；
4. 保留原项目的本地优先、简洁、可定制和开源特性。

## 开发

本项目使用 Vue 3（TypeScript）+ Element Plus + WXT，沿用柠檬起始页的源码结构。

### 常用命令

```sh
pnpm install
pnpm dev            # Chrome 开发模式
pnpm dev:edge       # Edge 开发模式
pnpm dev:firefox    # Firefox 开发模式
pnpm type-check     # 类型检查
pnpm lint:check     # 代码与样式检查
pnpm build          # 构建 Chrome 扩展
pnpm build:edge     # 构建 Edge 扩展
pnpm build:firefox  # 构建 Firefox 扩展
pnpm zip            # 打包 Chrome 扩展
pnpm zip:edge       # 打包 Edge 扩展
pnpm zip:firefox    # 打包 Firefox 扩展
```

### 从源码构建

#### Chrome

```sh
git clone https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine.git
cd lemon-new-tab-wallpaper-engine
pnpm install
# pnpm dev  # 运行开发环境
pnpm build  # 构建为（未压缩的）Chrome 扩展
pnpm zip    # 打包 Chrome 扩展
```

#### Edge

```sh
git clone https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine.git
cd lemon-new-tab-wallpaper-engine
pnpm install
# pnpm dev:edge  # 运行开发环境
pnpm build:edge  # 构建为 Edge 扩展
pnpm zip:edge    # 打包 Edge 扩展
```

#### Firefox

```sh
git clone https://github.com/HeFong3335/lemon-new-tab-wallpaper-engine.git
cd lemon-new-tab-wallpaper-engine
pnpm install
# pnpm dev:firefox  # 运行开发环境
pnpm build:firefox  # 构建为（未打包和签名的）Firefox 扩展
pnpm zip:firefox    # 打包 Firefox 扩展
```

## 已知问题

1. 继承自上游：部分 Windows 设备上的 Chromium 内核浏览器在启动时可能卡死，**禁用 GPU 硬件加速**或在 [Experiments](chrome://flags/#use-angle) 页面将 **Choose ANGLE graphics backend** 更改为 `OpenGL` 后可缓解。可能是显卡驱动或系统问题导致；改用其他后端也可能有效，但可能掉帧。
2. 继承自上游：部分 Windows 设备上的 Edge 在使用视频壁纸时可能黑屏，禁用硬件加速无解，将壁纸容器的 `filter` 设为 `none` 后恢复；排查确认为浏览器安装文件损坏，重装浏览器后可缓解。
3. Wallpaper Engine 只支持 scene 与 video；SceneScript 已禁用、音频静音，因此依赖 SceneScript 的场景可能无法完整显示。
4. 浏览器重启后可能需要重新授权本地文件夹；请按页面提示选择「每次访问都允许」，否则下次重启仍会再次询问。
5. Steam Web API 密钥的申请可能要求账号启用 Steam 手机令牌；扩展无法在扩展内代为订阅工坊物品，请在 Steam 客户端完成订阅并下载。

## 鸣谢

- [Redlnn/lemon-new-tab](https://github.com/Redlnn/lemon-new-tab)：本项目的基础项目，原功能、设计与实现来源；
- [青柠起始页](https://limestart.cn/)：柠檬起始页的模仿对象，提供了布局、动画和部分 CSS 参考；
- [Light Tab Page 轻标签页](https://github.com/Devifish/light-tab-page)：自定义壁纸储存的实现来源；
- [今日诗词](https://www.jinrishici.com/) 和 [一言](https://hitokoto.cn/)：提供一言内容；
- [Deskland](https://github.com/BLEZZ0102/Deskland)：动态壁纸的来源与灵感；
- WebWallGL（MIT，见 [LICENSE-WEBWALLGL](public/LICENSE-WEBWALLGL.txt)）：Wallpaper Engine 场景壁纸的渲染支持；
- 感谢柠檬起始页原作者和所有贡献者。

## License

本项目遵循 AGPL-3.0 许可证开源。由于本项目基于 [Redlnn/lemon-new-tab](https://github.com/Redlnn/lemon-new-tab) 开发，原项目的许可证与版权声明同样适用。第三方代码、素材及品牌标识可能适用各自的许可或权利声明，具体事项见 [第三方声明](THIRD_PARTY_NOTICES.md) 及 [WebWallGL 许可](public/LICENSE-WEBWALLGL.txt)。
