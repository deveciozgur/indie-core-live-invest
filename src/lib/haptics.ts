"use client";

/** navigator.vibrate sarmalayıcısı — iOS Safari desteklemez, sessizce yok sayılır. */
export function vibrate(pattern: number | readonly number[]): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(typeof pattern === "number" ? pattern : [...pattern]);
  } catch {
    /* bazı tarayıcılar kullanıcı etkileşimi dışında hata fırlatır */
  }
}

export const HAPTIC = {
  tap: 50,
  success: [30, 40, 30],
  error: [120, 60, 120],
} as const;
