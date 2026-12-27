import { Briefcase, Bike, Bus, Coins, Gift, GraduationCap, HeartPulse, House, Popcorn, Receipt, RefreshCw, ShieldCheck, ShoppingBag, Sparkles, Tag, Undo2, Utensils, type LucideIcon } from "lucide-react";
import { systemCategoryKey, type CategoryLike } from "./categoryName.ts";

const ICONS: Record<string, LucideIcon> = {
  foodDining: Utensils,
  transport: Bike,
  housing: House,
  utilities: Receipt,
  entertainment: Popcorn,
  healthcare: HeartPulse,
  education: GraduationCap,
  shopping: ShoppingBag,
  personalCare: Sparkles,
  insurance: ShieldCheck,
  subscriptions: RefreshCw,
  giftsDonations: Gift,
  travel: Bus,
  salary: Briefcase,
  freelance: Briefcase,
  investments: Coins,
  refunds: Undo2,
  otherIncome: Coins,
};

/** The drawing of a built-in category; a category of one's own gets a plain tag. */
export function categoryIcon(category: CategoryLike | undefined): LucideIcon {
  return (category == null ? undefined : ICONS[systemCategoryKey(category) ?? ""]) ?? Tag;
}
