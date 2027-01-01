/**
 * Uçtan uca testlerin sabitleri. Buradaki anahtarlar gerçek DEĞİLDİR: yalnızca sahte Supabase
 * (test/e2e/fake-supabase.ts) ve testin başlattığı `next dev` arasında geçerlidir.
 */
export const FAKE_SUPABASE_PORT = 54329;
export const APP_PORT = 3210;

export const FAKE_SUPABASE_URL = `http://127.0.0.1:${FAKE_SUPABASE_PORT}`;
export const APP_URL = `http://localhost:${APP_PORT}`;

export const ANON_KEY = "e2e-anon-key";
export const SERVICE_KEY = "e2e-service-role-key";
export const ADMIN_KEY = "e2e-admin-key-not-a-real-secret";
