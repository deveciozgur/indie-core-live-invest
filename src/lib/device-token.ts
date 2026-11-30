"use client";

import { DEVICE_TOKEN_STORAGE_KEY } from "@/lib/constants";

/**
 * Cihaz anahtarı — yatırımcının "parolası". crypto.randomUUID() ile üretilir,
 * localStorage'da saklanır; sunucuda yalnızca SHA-256 özeti tutulur.
 *
 * localStorage kullanılamıyorsa (bazı gizli sekmeler) bellekte tutulur: sayfa
 * yenilenince yeni bir kimlik oluşur. Bu durumda `persistent` false döner.
 */

let memoryToken: string | null = null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getDeviceToken(): { token: string; persistent: boolean } {
  try {
    const stored = window.localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);
    if (stored && UUID_RE.test(stored)) return { token: stored, persistent: true };
    const token = crypto.randomUUID();
    window.localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, token);
    return { token, persistent: true };
  } catch {
    memoryToken ??= crypto.randomUUID();
    return { token: memoryToken, persistent: false };
  }
}
