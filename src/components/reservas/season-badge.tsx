import { cn } from "@/lib/utils"
import { SEASON_LABELS, type Season } from "@/lib/reservas-inbox"

const TONE: Record<Season, string> = {
  alta: "bg-warning/30 text-foreground", media: "bg-accent text-accent-foreground",
  baja: "bg-muted text-muted-foreground", sin_zona: "border border-dashed text-muted-foreground",
}
export function SeasonBadge({ season, className }: { season: Season; className?: string }) {
  return <span className={cn("inline-flex h-5 shrink-0 items-center rounded-full px-2 text-xs font-medium whitespace-nowrap", TONE[season], className)}>{SEASON_LABELS[season]}</span>
}
