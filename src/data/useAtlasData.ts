import { useEffect, useState } from "react";
import { withBasePath } from "@/lib/basePath";
import type { HistoricalDataset } from "./historical";

export type CountryInfo = Record<string, { flag: string; currency: string }>;

export function useAtlasData() {
  const [historicalData, setHistoricalData] = useState<HistoricalDataset | null>(null);
  const [countryInfo, setCountryInfo] = useState<CountryInfo | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    fetch(withBasePath("data/historical.json"))
      .then((response) => {
        if (!response.ok) throw new Error("历史数据加载失败");
        return response.json() as Promise<HistoricalDataset>;
      })
      .then((data) => setHistoricalData(data))
      .catch((error: unknown) => {
        console.error(error);
        setDataError("历史数据加载失败。请刷新页面后重试。");
      });

    fetch(withBasePath("data/country-info.json"))
      .then((response) => response.json() as Promise<CountryInfo>)
      .then((data) => setCountryInfo(data))
      .catch(console.error);
  }, []);

  return { historicalData, countryInfo, dataError };
}
