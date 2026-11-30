/* eslint-disable @next/next/no-img-element */
import type { Startup } from "@/types/database";

const GRADIENTS = [
  "from-violet-500 to-fuchsia-500",
  "from-orange-500 to-amber-400",
  "from-emerald-500 to-lime-400",
  "from-sky-500 to-indigo-500",
  "from-pink-500 to-rose-400",
  "from-teal-400 to-cyan-500",
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function StartupLogo({
  startup,
  className = "size-12 text-lg",
  rounded = "rounded-2xl",
}: {
  startup: Pick<Startup, "name" | "logo_url">;
  className?: string;
  rounded?: string;
}) {
  if (startup.logo_url) {
    return (
      <img
        src={startup.logo_url}
        alt={startup.name}
        className={`${className} ${rounded} shrink-0 bg-white/5 object-cover ring-1 ring-white/10`}
      />
    );
  }
  const initials = startup.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      className={`${className} ${rounded} grid shrink-0 place-items-center bg-gradient-to-br font-black text-white ring-1 ring-white/10 ${
        GRADIENTS[hash(startup.name) % GRADIENTS.length]
      }`}
    >
      {initials}
    </div>
  );
}
