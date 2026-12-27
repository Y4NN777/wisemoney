import { Banknote, CreditCard, Landmark, PiggyBank, Smartphone, TrendingUp, Wallet, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  cash: Banknote,
  mobile_money: Smartphone,
  checking: Landmark,
  savings: PiggyBank,
  credit: CreditCard,
  investment: TrendingUp,
};

export function accountIcon(type: string): LucideIcon {
  return ICONS[type] ?? Wallet;
}
