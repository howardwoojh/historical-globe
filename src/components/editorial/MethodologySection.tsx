import { ExternalLink } from "lucide-react";

const SOURCES = [
  {
    indicator: "人口",
    definition: "按现今地理边界整理的年度人口估算。",
    unit: "人",
    coverage: "91.55%",
    period: "1900—1949：Gapminder v7；1950—2004：UN WPP 2024。",
    version: "OWID Population 2024-07-15",
    license: "Gapminder CC BY 4.0; UN WPP CC BY 3.0 IGO",
    href: "https://ourworldindata.org/grapher/population",
  },
  {
    indicator: "人均 GDP",
    definition: "经通货膨胀及国家间价格差异调整后的历史人均 GDP。",
    unit: "2011 年不变价国际元",
    coverage: "45.26%",
    period: "Maddison Project Database 2023；本项目采用 1900—2004 年时段。",
    version: "MPD 2023; OWID dataset 2024-04-26",
    license: "CC BY 4.0",
    href: "https://ourworldindata.org/grapher/gdp-per-capita-maddison-project-database",
  },
  {
    indicator: "CO₂ 排放量",
    definition: "属地化石燃料及工业过程 CO₂ 排放量，不含土地利用变化。",
    unit: "百万吨 CO₂",
    coverage: "62.76%",
    period: "Global Carbon Budget 2026v11；本项目采用 1900—2004 年时段。",
    version: "GCB 2026v11",
    license: "CC BY 4.0",
    href: "https://catalog.ourworldindata.org/emissions/owid_co2/owid_co2.csv",
  },
] as const;

export function MethodologySection() {
  return (
    <section
      id="methodology"
      aria-labelledby="methodology-title"
      className="scroll-mt-24 border-b border-border"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-24 md:px-8 md:py-32">
        <div className="max-w-4xl">
          <h2
            id="methodology-title"
            className="font-display text-4xl leading-tight tracking-tight md:text-6xl"
          >
            如何阅读这些数据。
          </h2>
          <p className="mt-5 max-w-[64ch] text-base leading-relaxed text-muted-foreground">
            本地图集采用可追溯的历史估算与重建序列。数据覆盖会随国家、年份和指标而变化。
          </p>
        </div>

        <div className="mt-16 grid gap-14 lg:grid-cols-[0.58fr_1.42fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="font-display text-3xl leading-snug tracking-tight">
              数据缺失，本身也是历史记录的一部分。
            </p>
            <p className="mt-5 max-w-[40ch] text-sm leading-relaxed text-muted-foreground">
              原始数据中的空值会继续保持缺失。本项目不以 0
              填补，不做插值，也不会向前、向后沿用或改用其他年份的数据。
            </p>
            <dl className="mt-10 space-y-6 border-l border-border pl-5 text-sm">
              <div>
                <dt className="text-muted-foreground">数据状态</dt>
                <dd className="mt-1 leading-relaxed">
                  现有数值统一标记为估算值。所选数据集均未提供足以在逐条记录层面可靠区分观测值的分类。
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">国家代码</dt>
                <dd className="mt-1">ISO 3166-1 alpha-3</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">项目样本</dt>
                <dd className="mt-1 font-mono text-xs">239 个国家和地区 / 1900—2004</dd>
              </div>
            </dl>
          </div>

          <div className="border-t border-border">
            {SOURCES.map((source) => (
              <article
                key={source.indicator}
                className="grid gap-5 border-b border-border py-7 md:grid-cols-[0.72fr_1.28fr]"
              >
                <div>
                  <h3 className="font-display text-2xl tracking-tight">{source.indicator}</h3>
                  <p className="mt-2 font-mono text-xs text-primary">覆盖率 {source.coverage}</p>
                </div>
                <div>
                  <p className="text-sm leading-relaxed">{source.definition}</p>
                  <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">单位</dt>
                      <dd className="mt-1">{source.unit}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">数据集版本</dt>
                      <dd className="mt-1">{source.version}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">历史数据方法</dt>
                      <dd className="mt-1 leading-relaxed">{source.period}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">许可证</dt>
                      <dd className="mt-1">{source.license}</dd>
                    </div>
                  </dl>
                  <a
                    href={source.href}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-6 inline-flex items-center gap-2 text-sm text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    打开原始数据集
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-16 grid gap-8 border-t border-border pt-8 md:grid-cols-3">
          <div>
            <p className="text-sm text-muted-foreground">GDP 覆盖率</p>
            <p className="mt-2 font-display text-3xl tracking-tight">
              覆盖稀疏源于原始数据，而非处理丢失。
            </p>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Maddison 在本项目时段内提供了 11,359 条有效数值；这些记录全部保留，数据处理丢失为零。
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            没有任何指标在任一年份覆盖全部国家。阅读地图颜色时，必须同时留意“无数据”类别。
          </p>
        </div>
      </div>
    </section>
  );
}
