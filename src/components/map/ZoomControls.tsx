import { Minus, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ZoomControls({
  onZoomIn,
  onZoomOut,
  onReset,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
}) {
  return (
    <div className="pointer-events-auto flex flex-col overflow-hidden rounded-xl border border-border bg-card/92 shadow-[0_8px_32px_rgb(0_0_0_/_.35)] backdrop-blur-sm">
      <Button variant="ghost" size="icon-sm" aria-label="放大" onClick={onZoomIn}>
        <Plus />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="缩小" onClick={onZoomOut}>
        <Minus />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="重置视图" onClick={onReset}>
        <RotateCcw />
      </Button>
    </div>
  );
}
