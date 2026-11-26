import {
  BadgePercent, Banknote, BookOpen, BriefcaseBusiness, Bus, Car, Coffee, Coins, CreditCard, Gamepad2, Gift,
  HandCoins, HeartPulse, House, Landmark, PiggyBank, Plane, ReceiptText, ShoppingBag, Smartphone, Utensils, Wallet, Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AccountType, EntryAccount, PresetAccountKey } from "@/domain/account";
import type { useIntl } from "@/app/locale";
import { isPresetAccount } from "./account-labels";

type Message = Parameters<ReturnType<typeof useIntl>["t"]>[0];

export const accountIcons = {
  wallet: { Icon: Wallet, label: "iconWallet" },
  landmark: { Icon: Landmark, label: "bankAccount" },
  banknote: { Icon: Banknote, label: "cashAccount" },
  "credit-card": { Icon: CreditCard, label: "creditCardAccount" },
  "piggy-bank": { Icon: PiggyBank, label: "iconSavings" },
  "hand-coins": { Icon: HandCoins, label: "loanAccount" },
  coins: { Icon: Coins, label: "iconCoins" },
  "briefcase-business": { Icon: BriefcaseBusiness, label: "salaryAccount" },
  "badge-percent": { Icon: BadgePercent, label: "interestAccount" },
  "receipt-text": { Icon: ReceiptText, label: "iconReceipt" },
  utensils: { Icon: Utensils, label: "foodAccount" },
  coffee: { Icon: Coffee, label: "iconCoffee" },
  "shopping-bag": { Icon: ShoppingBag, label: "shoppingAccount" },
  bus: { Icon: Bus, label: "transportAccount" },
  car: { Icon: Car, label: "iconCar" },
  house: { Icon: House, label: "iconHome" },
  "heart-pulse": { Icon: HeartPulse, label: "iconHealth" },
  "book-open": { Icon: BookOpen, label: "iconEducation" },
  gift: { Icon: Gift, label: "iconGift" },
  plane: { Icon: Plane, label: "iconTravel" },
  smartphone: { Icon: Smartphone, label: "iconPhone" },
  "gamepad-2": { Icon: Gamepad2, label: "iconGames" },
  wrench: { Icon: Wrench, label: "iconTools" },
} as const satisfies Record<string, { Icon: LucideIcon; label: Message }>;

type IconKey = keyof typeof accountIcons;

const categoryIcons = {
  asset: "wallet", liability: "credit-card", equity: "coins", income: "banknote", expense: "receipt-text",
} satisfies Record<AccountType, IconKey>;

const presetIcons = {
  bank: "landmark", cash: "banknote", "credit-card": "credit-card", loan: "hand-coins", "opening-equity": "coins",
  salary: "briefcase-business", interest: "badge-percent", food: "utensils", transport: "bus", shopping: "shopping-bag",
} satisfies Record<PresetAccountKey, IconKey>;

export function findAccountIcon(key: string | undefined) {
  return key && Object.hasOwn(accountIcons, key) ? accountIcons[key as IconKey] : undefined;
}

export function accountIcon({ key, type, icon }: Pick<EntryAccount, "key" | "type" | "icon">) {
  return findAccountIcon(icon)?.Icon ?? accountIcons[isPresetAccount(key) ? presetIcons[key] : categoryIcons[type]].Icon;
}
