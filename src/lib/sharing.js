import { supabase } from "./supabase.js";

export async function getShare(chitId) {
  const { data, error } = await supabase
    .from("chit_shares")
    .select("*")
    .eq("chit_id", chitId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function enableShare(chitId) {
  const existing = await getShare(chitId);

  if (existing) {
    const { data, error } = await supabase
      .from("chit_shares")
      .update({ is_enabled: true })
      .eq("chit_id", chitId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  const { data, error } = await supabase
    .from("chit_shares")
    .insert({ chit_id: chitId, is_enabled: true })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function disableShare(chitId) {
  const { error } = await supabase
    .from("chit_shares")
    .update({ is_enabled: false })
    .eq("chit_id", chitId);

  if (error) throw error;
}

export async function regenerateShare(chitId) {
  const { data, error } = await supabase
    .from("chit_shares")
    .update({
      share_token: crypto.randomUUID(),
      is_enabled: true,
    })
    .eq("chit_id", chitId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export function createShareURL(token) {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.searchParams.set("share", token);
  return url.toString();
}

export async function getPublicHistory(token) {
  const { data, error } = await supabase.rpc("get_public_chit_history", {
    p_token: token,
  });

  if (error) throw error;
  if (!data) throw new Error("This history link is unavailable or has been disabled.");
  return data;
}
