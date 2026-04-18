import fs from "fs/promises";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { MealEntry } from "@/lib/types";
import { normalizePhoneE164 } from "@/lib/phone";

const FILE_PATH = path.join(process.cwd(), "data", "meals.json");

type FileStore = Record<string, MealEntry[]>;

function isSupabaseConfigured(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function getSupabase(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase not configured");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(path.dirname(FILE_PATH), { recursive: true });
}

async function readFileStore(): Promise<FileStore> {
  try {
    const raw = await fs.readFile(FILE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as FileStore;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeFileStore(store: FileStore): Promise<void> {
  await ensureDataDir();
  await fs.writeFile(FILE_PATH, JSON.stringify(store, null, 2), "utf-8");
}

type MealRow = {
  id: string;
  user_phone: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  logged_at: string;
  source: string;
};

function rowToMeal(row: MealRow): MealEntry {
  const src =
    row.source === "imessage" || row.source === "image" || row.source === "text"
      ? row.source
      : "text";
  return {
    id: row.id,
    name: row.name,
    calories: row.calories,
    protein: row.protein,
    carbs: row.carbs,
    fat: row.fat,
    timestamp: row.logged_at,
    source: src,
  };
}

export async function appendMeal(
  phoneRaw: string,
  meal: MealEntry,
): Promise<void> {
  const phone = normalizePhoneE164(phoneRaw);

  if (isSupabaseConfigured()) {
    const supabase = getSupabase();
    const { error } = await supabase.from("meal_entries").upsert(
      {
        id: meal.id,
        user_phone: phone,
        name: meal.name,
        calories: meal.calories,
        protein: meal.protein,
        carbs: meal.carbs,
        fat: meal.fat,
        logged_at: meal.timestamp,
        source: meal.source,
      },
      { onConflict: "id" },
    );
    if (error) throw new Error(error.message);
    return;
  }

  const store = await readFileStore();
  const list = store[phone] ?? [];
  const idx = list.findIndex((m) => m.id === meal.id);
  if (idx >= 0) list[idx] = meal;
  else list.push(meal);
  list.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  store[phone] = list;
  await writeFileStore(store);
}

export async function listMealsInRange(
  phoneRaw: string,
  fromIso: string,
  toIso: string,
): Promise<MealEntry[]> {
  const phone = normalizePhoneE164(phoneRaw);
  const from = new Date(fromIso).getTime();
  const to = new Date(toIso).getTime();

  if (isSupabaseConfigured()) {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from("meal_entries")
      .select("*")
      .eq("user_phone", phone)
      .gte("logged_at", fromIso)
      .lte("logged_at", toIso)
      .order("logged_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => rowToMeal(row as MealRow));
  }

  const store = await readFileStore();
  const list = store[phone] ?? [];
  return list.filter((m) => {
    const t = new Date(m.timestamp).getTime();
    return t >= from && t <= to;
  });
}

export async function deleteMeal(phoneRaw: string, mealId: string): Promise<void> {
  const phone = normalizePhoneE164(phoneRaw);

  if (isSupabaseConfigured()) {
    const supabase = getSupabase();
    const { error } = await supabase
      .from("meal_entries")
      .delete()
      .eq("user_phone", phone)
      .eq("id", mealId);
    if (error) throw new Error(error.message);
    return;
  }

  const store = await readFileStore();
  const list = store[phone] ?? [];
  store[phone] = list.filter((m) => m.id !== mealId);
  await writeFileStore(store);
}

export async function clearMealsInRange(
  phoneRaw: string,
  fromIso: string,
  toIso: string,
): Promise<void> {
  const phone = normalizePhoneE164(phoneRaw);
  const from = new Date(fromIso).getTime();
  const to = new Date(toIso).getTime();

  if (isSupabaseConfigured()) {
    const supabase = getSupabase();
    const { error } = await supabase
      .from("meal_entries")
      .delete()
      .eq("user_phone", phone)
      .gte("logged_at", fromIso)
      .lte("logged_at", toIso);
    if (error) throw new Error(error.message);
    return;
  }

  const store = await readFileStore();
  const list = store[phone] ?? [];
  store[phone] = list.filter((m) => {
    const t = new Date(m.timestamp).getTime();
    return t < from || t > to;
  });
  await writeFileStore(store);
}
