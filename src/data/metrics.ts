export const METRIC_IDS = ["population", "gdp_per_capita", "co2_emissions"] as const;

export type MetricId = (typeof METRIC_IDS)[number];

export type MetricDef = {
  id: MetricId;
  label: string;
  short: string;
  unit: string;
  description: string;
  decimals: number;
  scale: "quantile" | "quantize";
};

export const METRICS: Record<MetricId, MetricDef> = {
  population: {
    id: "population",
    label: "人口",
    short: "人口",
    unit: "人",
    description:
      "年度人口估算。1900—1949 年采用 Gapminder v7，1950—2004 年采用《联合国世界人口展望 2024》。",
    decimals: 0,
    scale: "quantile",
  },
  gdp_per_capita: {
    id: "gdp_per_capita",
    label: "人均 GDP",
    short: "人均 GDP",
    unit: "2011 年不变价国际元",
    description:
      "来自 Maddison Project Database 2023 的历史人均 GDP 估算，已校正通货膨胀及国家间价格差异。",
    decimals: 0,
    scale: "quantile",
  },
  co2_emissions: {
    id: "co2_emissions",
    label: "CO₂ 排放量",
    short: "CO₂",
    unit: "百万吨 CO₂",
    description:
      "来自 Global Carbon Budget 2026 的年度属地化石燃料及工业 CO₂ 排放量，不含土地利用变化。",
    decimals: 2,
    scale: "quantile",
  },
};

export const METRIC_LIST = METRIC_IDS.map((id) => METRICS[id]);
