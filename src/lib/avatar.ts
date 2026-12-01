/**
 * Yatırımcı avatarları (yalnızca görsel). Şemaya alan eklememek için seçilen emoji takma adın
 * başına yazılır ("🦄 Ahmet"); böylece sahne akışında, lobide ve ödüllerde de görünür.
 * Sunucudaki takma ad kuralları (en fazla 4 emoji, en az bir harf…) aynen geçerlidir.
 */
export interface Avatar {
  emoji: string;
  title: string;
}

export const AVATARS: readonly Avatar[] = [
  { emoji: "🦄", title: "Unicorn Avcısı" },
  { emoji: "🦈", title: "Stratejik Melek Yatırımcı" },
  { emoji: "🚀", title: "Erken Aşama Meleği" },
  { emoji: "💎", title: "Uzun Vadeli Yatırımcı" },
  { emoji: "🐋", title: "Lider Yatırımcı" },
  { emoji: "🦉", title: "Analitik Yatırımcı" },
  { emoji: "🔥", title: "Trend Avcısı" },
  { emoji: "🎮", title: "Oyun Sektörü Meleği" },
];

export const randomAvatar = (): Avatar => AVATARS[Math.floor(Math.random() * AVATARS.length)]!;

/** Avatar emojisi + boşluk payı: takma ad giriş alanı sunucu sınırının (32) altında kalsın. */
export const AVATAR_PREFIX_LEN = 3;

export function withAvatar(avatar: Avatar | null, name: string): string {
  const n = name.trim();
  return avatar ? `${avatar.emoji} ${n}` : n;
}

// Başta bir emoji (ZWJ/VS16 dizileri dahil) ve ardından boşluk
const LEADING_EMOJI = /^(\p{Extended_Pictographic}(?:‍\p{Extended_Pictographic}|️)*)\s*/u;

/** "🦄 Ahmet" → { avatar: "🦄", name: "Ahmet" }; avatarsız adlarda avatar null. */
export function splitAvatar(nickname: string): { avatar: string | null; name: string } {
  const m = LEADING_EMOJI.exec(nickname);
  if (!m || m[0].length >= nickname.length) return { avatar: null, name: nickname };
  return { avatar: m[1]!, name: nickname.slice(m[0].length) };
}
