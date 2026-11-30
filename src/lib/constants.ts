/** İstemci ve sunucunun paylaştığı sabitler (sunucuya özel bir şey içermez). */

/** Yatırımcının cihaz anahtarının localStorage'daki adı. */
export const DEVICE_TOKEN_STORAGE_KEY = "ic_investor_token";

/** "Etkinlik verilerini sıfırla" için kullanıcının yazması gereken onay metni. */
export const RESET_CONFIRMATION = "SIFIRLA";

/** Mobil istemcideki hızlı yatırım tutarları. */
export const QUICK_AMOUNTS = [50_000, 100_000, 250_000] as const;

/** Aynı butona art arda basmayı yutmak için istemci tarafı kısma süresi. */
export const INVEST_THROTTLE_MS = 300;
