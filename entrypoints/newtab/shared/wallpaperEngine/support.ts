/** WXT 的 sandbox 页面只对 Chromium 生成，Firefox 上不提供 Wallpaper Engine 壁纸入口。 */
export const WALLPAPER_ENGINE_SUPPORTED = !import.meta.env.FIREFOX
