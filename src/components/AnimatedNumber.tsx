"use client";

import { useEffect } from "react";
import { motion, useSpring, useTransform } from "framer-motion";
import { formatIC, formatShort } from "@/lib/format";

/** Değer değiştikçe yaylı (spring) animasyonla sayan sayı. */
export function AnimatedNumber({
  value,
  short = false,
  className,
  stiffness = 90,
}: {
  value: number;
  short?: boolean;
  className?: string;
  stiffness?: number;
}) {
  const spring = useSpring(value, { stiffness, damping: 20, mass: 0.8 });
  const text = useTransform(spring, (v) => (short ? formatShort(v) : formatIC(v)));

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  return <motion.span className={className}>{text}</motion.span>;
}
