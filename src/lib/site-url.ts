/**
 * Uygulamanın kanonik (herkese açık) adresi — QR kodlar, OpenGraph ve metadataBase bunu kullanır.
 * NEXT_PUBLIC_SITE_URL build anında gömülür; tanımlı değilse production alan adına düşer.
 * Yerelde telefondan test için .env.local'e kendi adresinizi (ör. http://192.168.1.20:3100) yazın.
 */
export const DEFAULT_SITE_URL = "https://invest.gamedev.ist";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || DEFAULT_SITE_URL).replace(/\/+$/, "");

export const SITE_NAME = "Indie Core Live Invest";
export const SITE_TITLE = "Indie Core Live Invest | Community Choice";
export const SITE_DESCRIPTION = "Indie Core Demo Day girişimlerine $IC sanal yatırım bütçesiyle canlı yatırım yapın, Community Choice şampiyonunu birlikte belirleyelim.";
export const THEME_COLOR = "#060609";
