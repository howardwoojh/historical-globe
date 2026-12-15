import { Play, Pause } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

interface TimelineProps {
  year: number;
  minYear: number;
  maxYear: number;
  isPlaying: boolean;
  onYearChange: (y: number) => void;
  onTogglePlay: () => void;
}

export function Timeline({
  year,
  minYear,
  maxYear,
  isPlaying,
  onYearChange,
  onTogglePlay,
}: TimelineProps) {
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      onYearChange(year >= maxYear ? minYear : year + 1);
    }, 300);
    return () => clearInterval(interval);
  }, [isPlaying, year, maxYear, minYear, onYearChange]);

  return (
    <div className="flex items-center gap-2 rounded-2xl border border-primary/20 bg-card/90 p-2.5 shadow-[0_14px_42px_rgb(0_0_0_/_0.38)] backdrop-blur-md sm:gap-4 sm:p-3">
      <Button
        variant="ghost"
        size="icon"
        aria-label={isPlaying ? "暂停时间轴" : "播放时间轴"}
        onClick={onTogglePlay}
        className="shrink-0"
      >
        {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
      </Button>
      <div className="flex flex-1 items-center gap-3">
        <span className="hidden text-sm font-medium tabular-nums sm:inline">{minYear}</span>
        <input
          type="range"
          aria-label="选择年份"
          aria-valuetext={String(year)}
          min={minYear}
          max={maxYear}
          value={year}
          onChange={(e) => onYearChange(parseInt(e.target.value, 10))}
          className="min-w-0 flex-1 accent-primary"
        />
        <span className="hidden text-sm font-medium tabular-nums sm:inline">{maxYear}</span>
      </div>
      <div
        aria-live="polite"
        className="w-12 text-center font-mono text-base tabular-nums text-primary sm:text-lg"
      >
        {year}
      </div>
    </div>
  );
}
