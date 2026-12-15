import type { MetricId } from "./metrics";

export type DataStatus = "observed" | "estimated" | "missing" | "unspecified";

export type HistoricalDataset = {
  schemaVersion: string;
  yearRange: { start: number; end: number };
  missingValuePolicy: string;
  indicators: Record<MetricId, {
    unit: string;
    source?: string;
    sourcesByPeriod?: Array<{ start: number; end: number; source: string }>;
    status: "estimated";
  }>;
  values: Record<string, Record<string, Partial<Record<MetricId, number>>>>;
};

export type ImportedPoint = {
  value: number | null;
  unit: string;
  source: string;
  status: DataStatus;
};

export type ImportedHistoricalData = Record<
  string,
  Record<string, Partial<Record<MetricId, ImportedPoint>>>
>;

export type MetricPoint = {
  value: number | null;
  unit: string;
  source: string;
  status: DataStatus;
  imported: boolean;
};
