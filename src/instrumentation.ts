import type { Instrumentation } from "next";

/**
 * Sunucuda yakalanan istek hataları (sayfa oluşturma, route handler) hata kaydına yazılır
 * (migration 010). Server Action hataları `run()` içinde yakalandığı için buraya düşmez;
 * onları src/server/actions/_runner.ts kaydeder.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { describeError, logError } = await import("@/server/error-log");
  const described = describeError(error);
  await logError("server", {
    message: `[${context.routeType}] ${described.message}`,
    stack: described.stack,
    route: context.routePath,
  });
};
