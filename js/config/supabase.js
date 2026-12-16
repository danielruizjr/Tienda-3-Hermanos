// Configura aquí tu URL y Anon Key de Supabase cuando quieras persistencia en la nube.
// Mientras permanezcan con los valores por defecto, el sistema corre en modo simulación local.
const SUPABASE_URL = "https://wcbnzzcwoxdzaxjtogkg.supabase.co/rest/v1/";
const SUPABASE_ANON_KEY = "sb_publishable_FFyppIqHj6Vf-vew6RRzaQ_4sFq-TiU";

const isConfigured =
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes("https://wcbnzzcwoxdzaxjtogkg.supabase.co/rest/v1/") &&
  !SUPABASE_ANON_KEY.includes("sb_publishable_FFyppIqHj6Vf-vew6RRzaQ_4sFq-TiU") &&
  typeof window !== "undefined" &&
  window.supabase &&
  typeof window.supabase.createClient === "function";

export const supabaseClient = isConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

export function isSupabaseConnected() {
  return Boolean(supabaseClient);
}