export function SiteFooter() {
  return (
    <footer className="mx-auto grid max-w-[1440px] gap-8 px-4 py-12 text-sm md:grid-cols-[1fr_auto] md:items-end md:px-8">
      <div>
        <p className="font-display text-2xl tracking-tight">百年变迁</p>
        <p className="mt-2 max-w-[52ch] leading-relaxed text-muted-foreground">
          一项大学数据可视化研究，考察 1900—2004 年间的人口、经济发展与 CO₂ 排放变化。
        </p>
      </div>
      <p className="text-muted-foreground">数据来源与局限已在上文说明。</p>
    </footer>
  );
}
