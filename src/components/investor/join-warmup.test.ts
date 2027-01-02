// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { AVATARS } from "@/lib/avatar";
import { JoinWarmup } from "./join-warmup";

afterEach(cleanup);

it("tüm rozet emojilerini parça parça, erişilebilirlik ağacının dışında hazırlar", async () => {
  const { container } = render(createElement(JoinWarmup));
  const root = container.firstElementChild!;
  expect(root.getAttribute("aria-hidden")).toBe("true");
  expect(root.childElementCount).toBe(0); // ilk boyamayı geciktirmez
  await waitFor(() => expect(root.textContent).toContain("Kayıt veya şifre gerekmez"));
  for (const a of AVATARS) expect(root.textContent).toContain(a.emoji);
});
