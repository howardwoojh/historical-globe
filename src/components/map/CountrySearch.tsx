import { Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { COUNTRIES, type CountryRecord } from "@/data/countries";
import { countryNameZh } from "@/data/localization";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function CountrySearch({ onPick }: { onPick: (country: CountryRecord) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        countryNameZh(c).toLowerCase().includes(q) ||
        c.iso3.toLowerCase().includes(q) ||
        c.capital.toLowerCase().includes(q),
    ).slice(0, 8);
  }, [query]);

  return (
    <div ref={wrapRef} className="relative w-full lg:max-w-64">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={query}
        placeholder="搜索国家或地区"
        aria-label="搜索国家或地区"
        className="h-11 bg-secondary/80 pr-10 pl-9"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 120);
        }}
      />
      {query ? (
        <button
          type="button"
          className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
          aria-label="清除搜索"
          onClick={() => setQuery("")}
        >
          <X className="size-3.5" />
        </button>
      ) : null}
      {open && matches.length > 0 ? (
        <ul
          className="absolute top-[calc(100%+6px)] z-30 w-full overflow-hidden rounded-xl border border-border bg-popover py-1 shadow-[0_12px_40px_rgb(0_0_0_/_.45)]"
          role="listbox"
        >
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={cn(
                  "flex h-10 w-full items-center justify-between px-3 text-left text-sm hover:bg-accent",
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(c);
                  setQuery("");
                  setOpen(false);
                }}
              >
                <span>{countryNameZh(c)}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{c.iso3}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
