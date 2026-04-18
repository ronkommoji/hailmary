import fs from "fs/promises";
import path from "path";
import type { MealEntry } from "@/lib/types";
import { normalizePhoneE164 } from "@/lib/phone";

const FILE_PATH = path.join(process.cwd(), "data", "meals.json");

type FileStore = Record<string, MealEntry[]>;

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

export async function appendMeal(
  phoneRaw: string,
  meal: MealEntry,
): Promise<void> {
  const phone = normalizePhoneE164(phoneRaw);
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
  const store = await readFileStore();
  const list = store[phone] ?? [];
  return list.filter((m) => {
    const t = new Date(m.timestamp).getTime();
    return t >= from && t <= to;
  });
}

export async function deleteMeal(phoneRaw: string, mealId: string): Promise<void> {
  const phone = normalizePhoneE164(phoneRaw);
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
  const store = await readFileStore();
  const list = store[phone] ?? [];
  store[phone] = list.filter((m) => {
    const t = new Date(m.timestamp).getTime();
    return t < from || t > to;
  });
  await writeFileStore(store);
}
