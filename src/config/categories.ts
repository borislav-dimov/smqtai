import {
  Apple, Baby, Beer, Bus, Car, Croissant, CupSoda, Drumstick, Egg, HeartPulse, House, Package, PawPrint, Snowflake, Sparkles, SprayCan, UtensilsCrossed, Wheat, Candy,
  type LucideIcon,
} from 'lucide-react-native';

// Item categories the scanner assigns. Keep in sync with supabase/functions/_shared/common.ts.
export const CATEGORIES = {
  produce: { icon: Apple, color: '#30B158' },
  meat_fish: { icon: Drumstick, color: '#E5484D' },
  dairy_eggs: { icon: Egg, color: '#F5A524' },
  bakery: { icon: Croissant, color: '#C2853D' },
  pantry: { icon: Wheat, color: '#A1824A' },
  frozen: { icon: Snowflake, color: '#4FB7E8' },
  snacks_sweets: { icon: Candy, color: '#E35DB5' },
  drinks: { icon: CupSoda, color: '#0A84FF' },
  alcohol: { icon: Beer, color: '#B6762C' },
  household: { icon: SprayCan, color: '#5E5CE6' },
  personal_care: { icon: Sparkles, color: '#BF5AF2' },
  baby: { icon: Baby, color: '#FF8AAE' },
  pets: { icon: PawPrint, color: '#8E6E53' },
  health: { icon: HeartPulse, color: '#FF453A' },
  eating_out: { icon: UtensilsCrossed, color: '#FF9500' },
  fuel: { icon: Car, color: '#64748B' },
  transport: { icon: Bus, color: '#0FA3B1' },
  bills: { icon: House, color: '#3E63DD' },
  other: { icon: Package, color: '#8E8E93' },
} satisfies Record<string, { icon: LucideIcon; color: string }>;

export type CategoryKey = keyof typeof CATEGORIES;
export const isCategory = (k: string | null | undefined): k is CategoryKey => !!k && k in CATEGORIES;
