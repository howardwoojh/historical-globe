import type { HistoricalDataset } from "./historical";
import type { MetricId } from "./metrics";

export type StoryChapterConfig = {
  id: "population" | "economy" | "environment";
  metric: MetricId;
  title: string;
  question: string;
  introduction: string;
  definition: string;
  source: string;
  unit: string;
  coverage: string;
  limitation: string;
  countries: Array<{ iso3: string; name: string }>;
  layout: "wide" | "split" | "offset";
};

export const STORY_CHAPTERS: StoryChapterConfig[] = [
  {
    id: "population",
    metric: "population",
    title: "人口",
    question: "人口更多，分布却并不均衡。",
    introduction: "比较各国年度人口估算，并通过地图观察一个世纪中人口地理分布如何改变。",
    definition: "以人数表示的绝对人口总量。",
    source: "1949 年及以前采用 Gapminder Population v7；1950 年起采用《联合国世界人口展望 2024》。",
    unit: "人",
    coverage: "25,095 条国家—年份记录中有 22,974 条有效记录（91.55%）。",
    limitation:
      "1950 年的数据源转换可能带来方法上的断点。这些数值是估算结果，并非连续的人口普查序列。",
    countries: [
      { iso3: "CHN", name: "中国" },
      { iso3: "IND", name: "印度" },
      { iso3: "USA", name: "美国" },
    ],
    layout: "wide",
  },
  {
    id: "economy",
    metric: "gdp_per_capita",
    title: "经济发展",
    question: "繁荣并非以同一种速度到来。",
    introduction: "比较长期人均 GDP 重建序列，同时如实呈现早期历史数据覆盖不足的限制。",
    definition: "经通货膨胀及国家间价格差异调整后的人均 GDP。",
    source: "Maddison Project Database 2023，经 Our World in Data 提供。",
    unit: "2011 年不变价国际元",
    coverage: "25,095 条国家—年份记录中有 11,359 条有效记录（45.26%）。",
    limitation:
      "1900 年只有 47 个样本国家有数据。本地图不会对缺失年份进行插值，也不会用世界银行数据替代。",
    countries: [
      { iso3: "USA", name: "美国" },
      { iso3: "GBR", name: "英国" },
      { iso3: "JPN", name: "日本" },
    ],
    layout: "split",
  },
  {
    id: "environment",
    metric: "co2_emissions",
    title: "环境",
    question: "工业增长留下了碳排放记录。",
    introduction: "沿着各国不同的发展路径，观察工业生产和化石燃料使用扩张时的属地排放总量。",
    definition: "年度属地化石燃料及工业过程 CO₂ 排放量。",
    source: "Global Carbon Budget 2026v11，经 Our World in Data 提供。",
    unit: "百万吨 CO₂",
    coverage: "25,095 条国家—年份记录中有 15,749 条有效记录（62.76%）。",
    limitation:
      "这里展示的是排放总量，而非人均排放。各国总量不含土地利用变化、国际航空和国际航运。",
    countries: [
      { iso3: "USA", name: "美国" },
      { iso3: "CHN", name: "中国" },
      { iso3: "GBR", name: "英国" },
    ],
    layout: "offset",
  },
];

export type StorySeriesRow = {
  year: number;
} & Record<string, number | null>;

export function buildStorySeries(
  historicalData: HistoricalDataset | null,
  metric: MetricId,
  countryCodes: string[],
): StorySeriesRow[] {
  const start = historicalData?.yearRange.start ?? 1900;
  const end = historicalData?.yearRange.end ?? 2004;
  return Array.from({ length: end - start + 1 }, (_, index) => {
    const year = start + index;
    const row: StorySeriesRow = { year };
    for (const iso3 of countryCodes) {
      row[iso3] = historicalData?.values[iso3]?.[String(year)]?.[metric] ?? null;
    }
    return row;
  });
}
