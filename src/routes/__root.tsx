import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { withBasePath } from "@/lib/basePath";
import appCss from "../styles.css?url";

// The exhibition interface is presented in Simplified Chinese.
const APP_NAME = "百年变迁";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      {
        name: "description",
        content: "一部呈现 1900—2004 年人口、经济发展与 CO₂ 排放变化的交互式历史地图集。",
      },
      { name: "theme-color", content: "#071018" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: withBasePath("favicon.svg") },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap",
      },
    ],
  }),
  component: () => (
    <html lang="zh-CN" className="dark antialiased" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="bg-background text-foreground">
        <Outlet />
        <Scripts />
      </body>
    </html>
  ),
});
