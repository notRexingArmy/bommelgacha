export function getMintBadgeClass(mintNumber: number): string {
  if (mintNumber === 1) {
    return "border-amber-300/70 bg-gradient-to-b from-amber-300/30 to-amber-500/20 text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.4)]";
  }
  if (mintNumber === 2) {
    return "border-slate-300/65 bg-gradient-to-b from-slate-200/25 to-slate-400/20 text-slate-100 shadow-[0_0_6px_rgba(203,213,225,0.28)]";
  }
  if (mintNumber === 3) {
    return "border-orange-400/65 bg-gradient-to-b from-orange-400/25 to-amber-700/25 text-orange-200 shadow-[0_0_6px_rgba(251,146,60,0.28)]";
  }
  return "border-white/10 bg-surface-950/75 text-slate-300";
}
