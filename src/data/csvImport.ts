import type { ImportedHistoricalData, ImportedPoint } from "./historical";
import type { MetricId } from "./metrics";

export const IMPORT_UNITS: Record<MetricId, string> = {
  population: "people",
  gdp_per_capita: "international-$ in 2011 prices",
  co2_emissions: "million tonnes CO2",
};

const INDICATOR_ALIASES: Record<string, MetricId> = {
  population: "population",
  pop: "population",
  gdp_per_capita: "gdp_per_capita",
  gdp: "gdp_per_capita",
  co2_emissions: "co2_emissions",
  co2: "co2_emissions",
};

const VALID_STATUSES = new Set(["observed", "estimated", "missing", "unspecified"]);

export type CsvImportError = {
  row: number;
  field: string;
  message: string;
};

export type CsvImportResult = {
  data: ImportedHistoricalData | null;
  recordCount: number;
  indicators: MetricId[];
  years: number[];
  errors: CsvImportError[];
  warnings: string[];
};

type ParseOptions = {
  defaultIndicator: MetricId;
  validIso3: ReadonlySet<string>;
  fields?: string[];
};

function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.trim().toLowerCase(), value]),
  );
}

function asText(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

export function parseHistoricalRows(
  rows: Array<Record<string, unknown>>,
  options: ParseOptions,
): CsvImportResult {
  const errors: CsvImportError[] = [];
  const warnings: string[] = [];
  const data: ImportedHistoricalData = {};
  const indicators = new Set<MetricId>();
  const years = new Set<number>();
  const keys = new Set<string>();
  let recordCount = 0;

  const fields = (options.fields ?? Object.keys(rows[0] ?? {})).map((field) =>
    field.trim().toLowerCase(),
  );
  for (const required of ["iso3", "year", "value"]) {
    if (!fields.includes(required)) {
      errors.push({ row: 1, field: required, message: `缺少必需列：${required}。` });
    }
  }
  if (errors.length) {
    return { data: null, recordCount: 0, indicators: [], years: [], errors, warnings };
  }

  rows.forEach((sourceRow, index) => {
    const rowNumber = index + 2;
    const row = normalizeRow(sourceRow);
    const iso3 = asText(row.iso3).toUpperCase();
    const yearText = asText(row.year);
    const indicatorText = asText(row.indicator).toLowerCase();
    const indicator = indicatorText ? INDICATOR_ALIASES[indicatorText] : options.defaultIndicator;
    const valueText = asText(row.value);
    const unitText = asText(row.unit);
    const source = asText(row.source) || "用户 CSV";
    const statusText = asText(row.status).toLowerCase();

    let rowInvalid = false;
    if (!/^[A-Z]{3}$/.test(iso3)) {
      errors.push({ row: rowNumber, field: "iso3", message: "ISO3 必须由三个字母组成。" });
      rowInvalid = true;
    } else if (!options.validIso3.has(iso3)) {
      errors.push({ row: rowNumber, field: "iso3", message: `地图中不存在 ISO3 代码：${iso3}。` });
      rowInvalid = true;
    }

    if (!/^\d{4}$/.test(yearText)) {
      errors.push({ row: rowNumber, field: "year", message: "年份必须是四位整数。" });
      rowInvalid = true;
    }
    const year = Number(yearText);
    if (Number.isInteger(year) && (year < 1900 || year > 2004)) {
      errors.push({ row: rowNumber, field: "year", message: "年份必须介于 1900 与 2004 之间。" });
      rowInvalid = true;
    }

    if (!indicator) {
      errors.push({
        row: rowNumber,
        field: "indicator",
        message: `不支持的指标：${indicatorText || "空白"}。`,
      });
      rowInvalid = true;
    }

    let value: number | null = null;
    if (valueText !== "") {
      value = Number(valueText);
      if (!Number.isFinite(value)) {
        errors.push({ row: rowNumber, field: "value", message: "value 必须为数值或留空。" });
        rowInvalid = true;
      }
    }

    const inferredStatus = value == null ? "missing" : "unspecified";
    const status = statusText || inferredStatus;
    if (!VALID_STATUSES.has(status)) {
      errors.push({ row: rowNumber, field: "status", message: `不支持的状态：${status}。` });
      rowInvalid = true;
    } else if (value == null && status !== "missing") {
      errors.push({ row: rowNumber, field: "status", message: "空值的 status 必须为 missing。" });
      rowInvalid = true;
    } else if (value != null && status === "missing") {
      errors.push({
        row: rowNumber,
        field: "status",
        message: "status 为 missing 时，value 必须留空。",
      });
      rowInvalid = true;
    }

    if (indicator) {
      const expectedUnit = IMPORT_UNITS[indicator];
      if (unitText && unitText !== expectedUnit) {
        errors.push({
          row: rowNumber,
          field: "unit",
          message: `${indicator} 的单位必须为 ${expectedUnit}；系统不会自动换算单位。`,
        });
        rowInvalid = true;
      }
    }

    if (rowInvalid || !indicator || !Number.isInteger(year)) return;

    const key = `${iso3}|${year}|${indicator}`;
    if (keys.has(key)) {
      errors.push({ row: rowNumber, field: "record", message: `重复记录：${key}。` });
      return;
    }
    keys.add(key);

    const point: ImportedPoint = {
      value,
      unit: unitText || IMPORT_UNITS[indicator],
      source,
      status: status as ImportedPoint["status"],
    };
    data[iso3] ??= {};
    data[iso3][String(year)] ??= {};
    data[iso3][String(year)][indicator] = point;
    indicators.add(indicator);
    years.add(year);
    recordCount += 1;
  });

  if (errors.length) {
    return {
      data: null,
      recordCount: 0,
      indicators: [...indicators],
      years: [...years].sort((a, b) => a - b),
      errors,
      warnings,
    };
  }

  const unspecifiedCount = Object.values(data).reduce(
    (countryTotal, country) =>
      countryTotal +
      Object.values(country).reduce(
        (yearTotal, year) =>
          yearTotal + Object.values(year).filter((point) => point?.status === "unspecified").length,
        0,
      ),
    0,
  );
  if (unspecifiedCount > 0) {
    warnings.push(`${unspecifiedCount} 条数值记录未注明 status，已标记为 unspecified。`);
  }

  return {
    data,
    recordCount,
    indicators: [...indicators],
    years: [...years].sort((a, b) => a - b),
    errors,
    warnings,
  };
}
