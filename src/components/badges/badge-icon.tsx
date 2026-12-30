import {
  Award,
  Crown,
  Flame,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";

const BADGE_ICON_MAP = {
  streak_1w: Sparkles,
  streak_3w: Flame,
  streak_8w: ShieldCheck,
  streak_16w: Award,
  streak_26w: Trophy,
  streak_52w: Crown,
} as const;

export function BadgeIcon({
  code,
  className = "h-5 w-5",
}: {
  code: string;
  className?: string;
}) {
  const Icon =
    BADGE_ICON_MAP[code as keyof typeof BADGE_ICON_MAP] ?? Award;
  return <Icon className={className} />;
}

export function getBadgeAccentClass(code: string, earned: boolean): string {
  if (!earned) {
    return "bg-[var(--surface-muted)] text-[var(--fg-muted)]";
  }
  switch (code) {
    case "streak_52w":
      return "bg-amber-500/20 text-amber-700";
    case "streak_26w":
      return "bg-violet-500/20 text-violet-700";
    case "streak_16w":
      return "bg-sky-500/20 text-sky-700";
    case "streak_8w":
      return "bg-emerald-500/20 text-emerald-700";
    case "streak_3w":
      return "bg-orange-500/20 text-orange-700";
    default:
      return "bg-[var(--accent)]/20 text-[var(--accent)]";
  }
}
