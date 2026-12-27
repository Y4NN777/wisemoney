import type { MasterKey } from "@/crypto/envelope.ts";
import { DEFAULT_INCOME_CATEGORY_NAMES } from "@/domain/categoryHints.ts";
import { getSnapshot } from "@/domain/financialState.ts";
import { createCategory } from "./categories.ts";

const DEFAULT_EXPENSE_CATEGORIES = [
  "Food & Dining",
  "Transport",
  "Housing",
  "Utilities",
  "Entertainment",
  "Healthcare",
  "Education",
  "Shopping",
  "Personal Care",
  "Insurance",
  "Subscriptions",
  "Gifts & Donations",
  "Travel",
];

const DEFAULT_INCOME_CATEGORIES = DEFAULT_INCOME_CATEGORY_NAMES;

const DEFAULT_CATEGORIES = [
  ...DEFAULT_INCOME_CATEGORIES.map((name) => ({ name, parentId: undefined })),
  ...DEFAULT_EXPENSE_CATEGORIES.map((name) => ({ name, parentId: undefined })),
];

const categorySeedByKey = new WeakMap<MasterKey, Promise<void>>();

/**
 * Seed the default category set on first run.
 * Checks if any `isSystemDefault` categories already exist; if not, creates
 * the full set of income and expense defaults.
 *
 * Idempotent — safe to call on every app mount.
 */
export async function seedDefaultCategories(
  masterKey: MasterKey,
): Promise<void> {
  const inFlight = categorySeedByKey.get(masterKey);
  if (inFlight != null) return inFlight;

  const seed = seedMissingDefaultCategories(masterKey);
  categorySeedByKey.set(masterKey, seed);
  try {
    await seed;
  } finally {
    categorySeedByKey.delete(masterKey);
  }
}

async function seedMissingDefaultCategories(masterKey: MasterKey): Promise<void> {
  const snapshot = await getSnapshot(masterKey);
  const existingDefaults = new Set(
    snapshot.categories
      .filter((category) => category.isSystemDefault && !category.isArchived)
      .map((category) => category.name)
  );

  for (const cat of DEFAULT_CATEGORIES) {
    if (existingDefaults.has(cat.name)) continue;

    const args: { name: string; parentId?: string; isSystemDefault: true; masterKey: MasterKey } = {
      name: cat.name,
      isSystemDefault: true,
      masterKey,
    };
    if (cat.parentId != null) {
      args.parentId = cat.parentId;
    }
    await createCategory(args);
    existingDefaults.add(cat.name);
  }
}
