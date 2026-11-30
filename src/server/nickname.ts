import "server-only";

/**
 * Takma ad temizleme ve denetimi — isimler dev LED ekranda herkese gösterilir.
 *
 * XSS açısından React metni zaten kaçışlar (dangerouslySetInnerHTML kullanılmıyor);
 * buradaki amaç YERLEŞİMİ ve İÇERİĞİ korumak:
 *   - Unicode normalizasyonu (NFKC): tam genişlik / süslü harfler sadeleşir
 *   - Kontrol ve biçim karakterleri silinir: yön çeviren (RTL override U+202E),
 *     sıfır genişlikli boşluklar, satır sonları… (emoji birleştiricileri ZWJ/VS16 korunur)
 *   - "Zalgo" metni: harf başına en fazla 2 birleşik işaret
 *   - Emoji seli: en fazla 4 emoji
 *   - En az bir harf veya rakam şartı
 *   - Temel küfür/hakaret filtresi (TR/EN) — kelime başı eşleşmesi, yanlış pozitifleri
 *     azaltmak için kısa kökler yalnızca tam kelime olarak engellenir
 */

const MAX_EMOJI = 4;

// Tam kelime olarak engellenecek kısa kökler (sadeleştirilmiş hal; ör. "sik" → "Sıkı" engellenmez).
// Baş harf olabilecek çok kısa kökler ("mk", "sg") bilerek yok.
const BLOCK_EXACT = ["amk", "aq", "amq", "sik", "ibne", "dick"];
// Türkçe harfiyle tam kelime: sadeleştirilirse İngilizce "got" / "pic" ile karışır
const BLOCK_EXACT_RAW = ["göt", "piç", "oç"];
// Kelime başında geçerse engellenecek kökler
const BLOCK_PREFIX = [
  "orospu", "siktir", "sikis", "sikik", "yarrak", "yarak", "amcik", "amina", "amına", "pezeven", "kahpe",
  "gavat", "serefsiz", "puşt", "pust", "kaltak", "fuck", "shit", "bitch", "cunt", "nigg", "fagg", "whore",
  "slut", "penis", "vajina", "porno",
];

/** Türkçe harfleri ve leet yazımını sadeleştirir (yalnızca denetim için; gösterilen ad değişmez). */
function fold(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .replace(/[ıi̇]/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[0@]/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/\$|5/g, "s")
    .replace(/7/g, "t");
}

const splitWords = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function isOffensive(nickname: string): boolean {
  if (splitWords(nickname.toLocaleLowerCase("tr")).some((w) => BLOCK_EXACT_RAW.includes(w))) return true;

  const words = splitWords(fold(nickname));
  if (words.some((w) => BLOCK_EXACT.includes(w) || BLOCK_PREFIX.some((p) => w.startsWith(fold(p))))) return true;

  // "o r o s p u", "f.u.c.k" gibi harf aralıklı yazımlar: yalnızca tek harfli parçalar
  // varsa birleşik metne bakılır (normal isimlerde yanlış pozitif olmasın, ör. "Ashita")
  if (words.filter((w) => w.length === 1).length >= 3) {
    const joined = words.join("");
    return [...BLOCK_PREFIX, ...BLOCK_EXACT].some((p) => joined.includes(fold(p)));
  }
  return false;
}

export function sanitizeNickname(raw: string): string {
  return (
    raw
      // Önce ayrıştır (NFKD): birleşik harflerin (Ź) işaretleri de sayılsın; NFKD ayrıca
      // tam genişlik/süslü harfleri sadeleştirir. Sonra NFC ile yeniden birleştir.
      .normalize("NFKD")
      // Biçim (Cf) ve kontrol (Cc) karakterleri: ZWJ (U+200D) ve VS16 (U+FE0F) hariç
      .replace(/(?![‍️])[\p{Cc}\p{Cf}]/gu, "")
      // Zalgo: art arda 3+ birleşik işaret → ilk 2'si
      .replace(/(\p{M}{2})\p{M}+/gu, "$1")
      .normalize("NFC")
      .replace(/\s+/g, " ")
      .trim()
  );
}

export function emojiCount(s: string): number {
  return (s.match(/\p{Extended_Pictographic}/gu) ?? []).length;
}

export const NICKNAME_RULES = { MAX_EMOJI };
