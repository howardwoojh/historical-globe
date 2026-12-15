const NAV_ITEMS = [
  { href: "#explore", label: "探索百年" },
  { href: "#population", label: "人口" },
  { href: "#economy", label: "经济" },
  { href: "#environment", label: "环境" },
  { href: "#methodology", label: "方法与来源" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/88 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-5 px-4 md:px-8">
        <a
          href="#top"
          className="shrink-0 text-sm font-semibold leading-none tracking-[-0.02em] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          百年变迁
        </a>
        <nav
          aria-label="主导航"
          className="hidden min-w-0 items-center gap-1 rounded-full border border-border bg-secondary/55 p-1 lg:flex"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={`rounded-full px-3 py-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                item.href === "#explore"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <p className="shrink-0 rounded-full border border-border px-3 py-1.5 font-mono text-[10px] text-primary">
          1900-2004
        </p>
      </div>
      <nav
        aria-label="章节导航"
        className="flex gap-2 overflow-x-auto border-t border-border px-4 py-2 lg:hidden"
      >
        {NAV_ITEMS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
