"use client";

import { formatIC, formatShort } from "@/lib/format";
import { SITE_URL } from "@/lib/site-url";

/**
 * "Indie Core Melek Yatırımcı Kartı" — paylaşılabilir dikey görsel (1080×1920, Instagram/
 * WhatsApp hikâye formatı). Dış kütüphane yok: doğrudan Canvas 2D ile çizilir; sayfadaki
 * web fontları (Plus Jakarta Sans / Space Grotesk) kullanılır.
 */

export interface InvestorCardData {
  avatar: string;
  avatarTitle: string | null;
  name: string;
  totalInvested: number;
  investmentCount: number;
  startupCount: number;
  favorite: { name: string; amount: number } | null;
  champion: { name: string; backed: boolean } | null;
}

const W = 1080;
const H = 1920;

/** Sayfadaki next/font aile adlarını çözer (canvas CSS değişkeni okuyamaz). */
function resolveFonts(): { body: string; display: string } {
  const probe = document.createElement("span");
  probe.className = "font-display";
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  document.body.appendChild(probe);
  const display = getComputedStyle(probe).fontFamily;
  probe.remove();
  return { body: getComputedStyle(document.body).fontFamily, display };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Metni verilen genişliğe sığana kadar küçültür; gerekirse "…" ile kırpar. */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, min: number, font: (s: number) => string) {
  let s = size;
  ctx.font = font(s);
  while (ctx.measureText(text).width > maxW && s > min) {
    s -= 2;
    ctx.font = font(s);
  }
  let t = text;
  while (ctx.measureText(t).width > maxW && t.length > 1) t = t.slice(0, -2) + "…";
  return t;
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: "left" | "center") {
  // letterSpacing desteklenmiyorsa (eski Safari) karakter karakter çiz
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ("letterSpacing" in c) {
    c.letterSpacing = `${spacing}px`;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    c.letterSpacing = "0px";
    return;
  }
  const total = [...text].reduce((w, ch) => w + ctx.measureText(ch).width + spacing, -spacing);
  let cx = align === "center" ? x - total / 2 : x;
  ctx.textAlign = "left";
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

export async function drawInvestorCard(data: InvestorCardData): Promise<HTMLCanvasElement> {
  await document.fonts?.ready;
  const { body, display } = resolveFonts();
  const F = (weight: number, size: number, fam = display) => `${weight} ${size}px ${fam}`;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textBaseline = "alphabetic";

  // ── Zemin: obsidyen + mor/turuncu/zümrüt aura ──
  ctx.fillStyle = "#060609";
  ctx.fillRect(0, 0, W, H);
  const aura = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(6,6,9,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  aura(120, 80, 900, "rgba(124,58,237,0.45)");
  aura(1020, 1880, 900, "rgba(249,115,22,0.30)");
  aura(980, 520, 520, "rgba(16,185,129,0.14)");
  // ince ızgara
  ctx.strokeStyle = "rgba(255,255,255,0.035)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += 72) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 72) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // ── Başlık ──
  ctx.fillStyle = "#c4b5fd";
  ctx.font = F(700, 30);
  spaced(ctx, "INDIE CORE · DEMO DAY", W / 2, 150, 10, "center");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = F(700, 76);
  ctx.fillText("Melek Yatırımcı", W / 2, 250);
  const tg = ctx.createLinearGradient(W / 2 - 200, 0, W / 2 + 200, 0);
  tg.addColorStop(0, "#a78bfa");
  tg.addColorStop(0.55, "#f59e0b");
  tg.addColorStop(1, "#34d399");
  ctx.fillStyle = tg;
  ctx.fillText("Kartı", W / 2, 336);

  // ── Kimlik kartı ──
  const cardX = 90;
  const cardY = 420;
  const cardW = W - 180;
  const cardH = 1160;
  const cg = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cg.addColorStop(0, "rgba(124,58,237,0.42)");
  cg.addColorStop(0.5, "rgba(17,17,24,0.94)");
  cg.addColorStop(1, "rgba(16,185,129,0.18)");
  roundRect(ctx, cardX, cardY, cardW, cardH, 56);
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = "rgba(167,139,250,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // avatar
  const ax = W / 2;
  const ay = cardY + 170;
  ctx.beginPath();
  ctx.arc(ax, ay, 110, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  ctx.fill();
  ctx.strokeStyle = "rgba(245,158,11,0.75)";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.font = `120px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.fillText(data.avatar, ax, ay + 6);
  ctx.textBaseline = "alphabetic";

  // ad + rozet
  ctx.fillStyle = "#ffffff";
  const nameText = fitText(ctx, data.name, cardW - 120, 78, 44, (s) => F(700, s));
  ctx.fillText(nameText, W / 2, cardY + 370);
  if (data.avatarTitle) {
    ctx.fillStyle = "#fcd34d";
    ctx.font = F(600, 34, body);
    ctx.fillText(data.avatarTitle, W / 2, cardY + 425);
  }

  // istatistikler (3 sütun)
  const statsY = cardY + 500;
  const colW = (cardW - 80) / 3;
  const stats: [string, string][] = [
    [formatShort(data.totalInvested), "Toplam $IC"],
    [String(data.investmentCount), "Yatırım işlemi"],
    [String(data.startupCount), "Girişim"],
  ];
  stats.forEach(([value, label], i) => {
    const x = cardX + 40 + i * colW;
    roundRect(ctx, x + 10, statsY, colW - 20, 190, 32);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = i === 0 ? "#6ee7b7" : "#ffffff";
    ctx.font = F(700, 64);
    ctx.fillText(value, x + colW / 2, statsY + 100);
    ctx.fillStyle = "#a1a1aa";
    ctx.font = F(600, 28, body);
    ctx.fillText(label, x + colW / 2, statsY + 150);
  });

  // favori girişim
  const favY = statsY + 250;
  ctx.textAlign = "left";
  ctx.fillStyle = "#a1a1aa";
  ctx.font = F(700, 26);
  spaced(ctx, "FAVORİ GİRİŞİM", cardX + 70, favY, 5, "left");
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  if (data.favorite) {
    ctx.fillText(fitText(ctx, data.favorite.name, cardW - 140, 60, 36, (s) => F(700, s)), cardX + 70, favY + 72);
    ctx.fillStyle = "#6ee7b7";
    ctx.font = F(600, 36);
    ctx.fillText(`${formatIC(data.favorite.amount)} $IC yatırım`, cardX + 70, favY + 124);
  } else {
    ctx.font = F(600, 44, body);
    ctx.fillStyle = "#d4d4d8";
    ctx.fillText("Henüz yatırım yapılmadı", cardX + 70, favY + 70);
  }

  // şampiyon rozeti
  const badgeY = favY + 190;
  if (data.champion?.backed) {
    roundRect(ctx, cardX + 50, badgeY, cardW - 100, 170, 40);
    const bg = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
    bg.addColorStop(0, "#f59e0b");
    bg.addColorStop(1, "#f97316");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = "#1a1205";
    ctx.font = F(700, 44);
    ctx.fillText("🏆 Şampiyonu Keşfeden Yatırımcı", W / 2, badgeY + 78);
    ctx.font = F(600, 32, body);
    ctx.fillText(fitText(ctx, `Community Choice Şampiyonu: ${data.champion.name}`, cardW - 160, 32, 24, (s) => F(600, s, body)), W / 2, badgeY + 130);
  } else if (data.champion) {
    roundRect(ctx, cardX + 50, badgeY, cardW - 100, 130, 40);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = "#e4e4e7";
    ctx.font = F(600, 32, body);
    ctx.fillText(fitText(ctx, `Community Choice Şampiyonu: ${data.champion.name}`, cardW - 160, 32, 24, (s) => F(600, s, body)), W / 2, badgeY + 76);
  }

  // ── Alt bilgi ──
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = F(700, 40);
  ctx.fillText("Community Choice", W / 2, 1700);
  ctx.fillStyle = "#a1a1aa";
  ctx.font = F(600, 32, body);
  ctx.fillText(SITE_URL.replace(/^https?:\/\//, ""), W / 2, 1756);
  ctx.fillStyle = "#71717a";
  ctx.font = F(500, 24, body);
  ctx.fillText("Sanal $IC ile yapılan yatırımlardır; gerçek para içermez.", W / 2, 1820);

  return canvas;
}

export function canvasToFile(canvas: HTMLCanvasElement, filename: string): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(new File([b], filename, { type: "image/png" })) : reject(new Error("toBlob"))), "image/png"),
  );
}
