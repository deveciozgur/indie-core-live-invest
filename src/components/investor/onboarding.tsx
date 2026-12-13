"use client";

import { useEffect, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Dices, DoorClosed, Loader2, Rocket, VenetianMask } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestEventRefresh } from "@/hooks/use-event-sync";
import { errorMessage, type ActionResult } from "@/lib/action-result";
import { AVATAR_PREFIX_LEN, AVATARS, randomAvatar, withAvatar, type Avatar } from "@/lib/avatar";
import { formatIC } from "@/lib/format";
import { cn } from "@/lib/utils";

const ANON_NAMES = ["Anonim Yatırımcı", "Anonim Melek", "Gizli Yatırımcı", "Sessiz Yatırımcı", "Bağımsız Yatırımcı"];

/**
 * Sıfır sürtünmeli katılım, oyun karakter kartı estetiğinde:
 * avatar seç (veya zar at) + takma ad → "Salona gir". Tek dokunuşla anonim giriş de var.
 * Telefonda alttan açılan panel (başparmak bölgesi); masaüstünde sağda kart.
 */
export function Onboarding({
  budget,
  registrationOpen,
  onJoin,
  persistent,
}: {
  budget: number | null;
  /** event_config.registration_open — kapalıysa form yerine bilgi ekranı (telefon ~2,5 sn'de bir yoklar) */
  registrationOpen: boolean;
  onJoin: (nickname: string) => Promise<ActionResult<unknown>>;
  /** false → gizli sekme vb.; sayfa yenilenince kimlik kaybolabilir */
  persistent: boolean;
}) {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<Avatar>(AVATARS[0]!);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Sunucu katılımı reddettiyse (yoklama henüz yetişmediyse) ekranı hemen kapalıya çevir;
  // birkaç saniye sonra yeniden yoklanan event_config'e bırakılır.
  const [serverClosed, setServerClosed] = useState(false);
  useEffect(() => {
    if (!serverClosed) return;
    const t = setTimeout(() => setServerClosed(false), 5000);
    return () => clearTimeout(t);
  }, [serverClosed]);
  const closed = !registrationOpen || serverClosed;
  const coins = formatIC(budget ?? 1_000_000);

  const submit = (nickname: string) => {
    if (!nickname.trim() || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await onJoin(withAvatar(avatar, nickname));
      if (res.ok) return;
      if (res.error === "REGISTRATION_CLOSED") {
        toast.error(errorMessage(res.error));
        setServerClosed(true);
        requestEventRefresh();
        return;
      }
      // Sunucu doğrulama mesajı (ör. "Bu takma ad dev ekranda gösterilemez") varsa onu göster
      setError(Object.values(res.fieldErrors ?? {})[0] ?? errorMessage(res.error));
    });
  };

  return (
    <main className="mesh-bg relative flex min-h-dvh flex-col overflow-hidden lg:flex-row lg:items-center lg:justify-center lg:gap-12 lg:px-10 xl:gap-20">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden />

      {/* Üst (masaüstünde sol): marka ve vaat */}
      <section className="relative flex flex-1 flex-col items-center justify-center px-6 pt-[max(env(safe-area-inset-top),1.5rem)] pb-4 text-center lg:min-w-0 lg:max-w-xl lg:flex-initial lg:items-start lg:px-0 lg:pt-0 lg:text-left">
        <p lang="en" className="font-display text-xs font-bold uppercase tracking-[0.35em] text-violet-300">
          Indie Core · Demo Day
        </p>
        <h1 className="mt-3 font-display text-[2.1rem] leading-[1.05] font-bold tracking-tight text-balance lg:text-6xl">
          Community Choice&apos;a <span className="text-gradient">yatırımcı olarak katılın</span>
        </h1>
        <p className="mt-3 max-w-xs text-zinc-300 text-pretty lg:mt-5 lg:max-w-md lg:text-lg">
          Size <b className="font-display text-emerald-300 tabular">{coins} $IC</b> sanal yatırım bütçesi tanımlandı. Sahnedeki
          girişimlere yatırım yaparak Community Choice şampiyonunu birlikte belirleyelim.
        </p>
      </section>

      {closed ? (
        <RegistrationClosed />
      ) : (
        <>
          {/* Karakter kartı + katılım (telefonda bottom sheet) */}
          <motion.section
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 140, damping: 20, delay: 0.1 }}
            className="relative rounded-t-[2rem] border-t border-white/12 bg-[#101017]/95 px-5 pt-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl lg:w-[440px] lg:shrink-0 lg:rounded-[2rem] lg:border lg:p-8 lg:shadow-2xl"
            aria-labelledby="join-title"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 lg:hidden" aria-hidden />
            <h2 id="join-title" className="sr-only">
              Etkinliğe katıl
            </h2>

            {/* Önizleme: oyun karakter kartı */}
            <div className="neon-brand relative mb-4 flex items-center gap-4 overflow-hidden rounded-2xl bg-[linear-gradient(135deg,rgba(124,58,237,0.35),rgba(17,17,24,0.9)_60%,rgba(245,158,11,0.14))] p-4">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={avatar.emoji}
                  initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 16 }}
                  className="grid size-16 shrink-0 place-items-center rounded-2xl bg-black/35 text-4xl"
                  aria-hidden
                >
                  {avatar.emoji}
                </motion.span>
              </AnimatePresence>
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-wide text-amber-300">{avatar.title}</p>
                <p className="truncate font-display text-xl font-bold">{name.trim() || "Adınız"}</p>
                <p className="text-xs text-emerald-300 tabular">{coins} $IC · Melek Yatırımcı</p>
              </div>
            </div>

            {/* Avatar seçici */}
            <div className="mb-4">
              <div className="mb-2 flex items-center justify-between">
                <p id="avatar-label" className="text-sm font-medium text-zinc-300">
                  Yatırımcı rozetinizi seçin
                </p>
                <button
                  type="button"
                  onClick={() => setAvatar(randomAvatar())}
                  className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-violet-300 hover:bg-white/5"
                >
                  <Dices className="size-4" /> Rastgele
                </button>
              </div>
              <div role="radiogroup" aria-labelledby="avatar-label" className="grid grid-cols-8 gap-1.5">
                {AVATARS.map((a) => (
                  <button
                    key={a.emoji}
                    type="button"
                    role="radio"
                    aria-checked={avatar.emoji === a.emoji}
                    aria-label={a.title}
                    title={a.title}
                    onClick={() => setAvatar(a)}
                    className={cn(
                      "grid aspect-square place-items-center rounded-xl text-xl transition active:scale-90",
                      avatar.emoji === a.emoji ? "bg-violet-500/30 ring-2 ring-violet-400" : "bg-white/5 hover:bg-white/10",
                    )}
                  >
                    {a.emoji}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit(name);
              }}
              className="space-y-3"
            >
              <label htmlFor="nickname" className="text-sm font-medium text-zinc-300">
                Adınızı veya takma adınızı girin
              </label>
              <Input
                id="nickname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={32 - AVATAR_PREFIX_LEN}
                autoComplete="nickname"
                enterKeyHint="go"
                placeholder="örn. Ahmet Y."
                aria-invalid={!!error}
                aria-describedby={error ? "join-error" : undefined}
                className="h-14 rounded-2xl px-5 text-lg"
              />
              <motion.div whileTap={{ scale: 0.97 }}>
                <Button
                  type="submit"
                  disabled={!name.trim() || pending}
                  className="h-14 w-full rounded-2xl bg-gradient-to-r from-violet-600 to-purple-600 font-display text-lg font-bold shadow-[0_8px_30px_-8px_rgba(124,58,237,0.8)]"
                >
                  {pending ? <Loader2 className="size-5 animate-spin" /> : <Rocket className="size-5" />} Etkinliğe Katıl
                </Button>
              </motion.div>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => submit(ANON_NAMES[Math.floor(Math.random() * ANON_NAMES.length)]!)}
                className="h-12 w-full rounded-2xl"
              >
                <VenetianMask className="size-5" /> Anonim Olarak Katıl
              </Button>
              {error && (
                <p id="join-error" role="alert" className="text-center text-sm text-destructive">
                  {error}
                </p>
              )}
              <p className="pt-1 text-center text-xs text-zinc-400">Kayıt veya şifre gerekmez. Bu ad sahnedeki ekranda görünür; yatırımlar gerçek para içermeyen sanal $IC ile yapılır.</p>
              {!persistent && (
                <p role="note" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-center text-xs text-amber-200">
                  Gizli sekmede olduğunuz görülüyor: sayfayı yenilediğinizde veya kapattığınızda bakiyeniz kaybolabilir.
                </p>
              )}
            </form>
          </motion.section>
        </>
      )}
    </main>
  );
}

/** Yeni katılım kapalıyken (oylama kilitlendi veya etkinlik ekibi kapattı) gösterilen bilgi kartı. */
function RegistrationClosed() {
  return (
    <motion.section
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 140, damping: 20 }}
      role="status"
      aria-live="polite"
      className="glass relative mx-4 mb-[max(env(safe-area-inset-bottom),1.25rem)] rounded-[2rem] p-6 text-center lg:mx-0 lg:mb-0 lg:w-[440px] lg:shrink-0 lg:p-8"
    >
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-amber-500/15 text-amber-300" aria-hidden>
        <DoorClosed className="size-7" />
      </span>
      <h2 className="font-display text-2xl font-bold">Yeni katılım kapandı</h2>
      <p className="mt-2 text-sm text-zinc-300 text-pretty">
        Community Choice oylaması için yeni katılım şu anda kapalıdır. Daha önce bu cihazdan katıldıysanız sayfayı
        yenileyerek devam edebilirsiniz.
      </p>
      <p className="mt-3 text-xs text-zinc-400">Yardım için etkinlik ekibiyle iletişime geçebilirsiniz.</p>
    </motion.section>
  );
}
