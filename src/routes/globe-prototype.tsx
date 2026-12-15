import { createFileRoute } from "@tanstack/react-router";
import { HistoricalGlobePrototype } from "@/components/prototype/HistoricalGlobePrototype";

export const Route = createFileRoute("/globe-prototype")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "3D 历史地球 | 百年变迁" },
      {
        name: "description",
        content: "使用项目现有历史数据构建的 1900-2004 三维地球可视化原型。",
      },
    ],
  }),
  component: HistoricalGlobePrototype,
});
