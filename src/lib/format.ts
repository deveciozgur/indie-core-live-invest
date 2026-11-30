const full = new Intl.NumberFormat("tr-TR");

/** 1250000 -> "1.250.000" */
export function formatIC(n: number): string {
  return full.format(Math.round(n));
}

/** 1250000 -> "1,25M" , 250000 -> "250K" */
export function formatShort(n: number): string {
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return `${v.toLocaleString("tr-TR", { maximumFractionDigits: v >= 100 ? 0 : 2 })}M`;
  }
  if (n >= 1_000) {
    const v = n / 1_000;
    return `${v.toLocaleString("tr-TR", { maximumFractionDigits: v >= 100 ? 0 : 1 })}K`;
  }
  return full.format(n);
}
