import React from 'react';
import {
  Award,
  Baby,
  Banknote,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Coffee,
  Coins,
  Dumbbell,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  MoreHorizontal,
  Music,
  PawPrint,
  PiggyBank,
  Pill,
  Plane,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Ticket,
  TrendingUp,
  Users,
  Utensils,
  Wallet,
  Wrench,
  Zap,
  type LucideProps,
} from 'lucide-react';
import type { CategoryIconKey } from '../../types/models';

const ICON_MAP: Record<CategoryIconKey, React.FC<LucideProps>> = {
  utensils: Utensils,
  coffee: Coffee,
  'shopping-bag': ShoppingBag,
  car: Car,
  home: Home,
  zap: Zap,
  smartphone: Smartphone,
  'heart-pulse': HeartPulse,
  film: Film,
  'book-open': BookOpen,
  shirt: Shirt,
  sparkles: Sparkles,
  gift: Gift,
  plane: Plane,
  'paw-print': PawPrint,
  dumbbell: Dumbbell,
  baby: Baby,
  users: Users,
  wrench: Wrench,
  'more-horizontal': MoreHorizontal,
  briefcase: Briefcase,
  award: Award,
  'trending-up': TrendingUp,
  coins: Coins,
  wallet: Wallet,
  banknote: Banknote,
  'piggy-bank': PiggyBank,
  landmark: Landmark,
  laptop: Laptop,
  ticket: Ticket,
  bus: Bus,
  fuel: Fuel,
  'shopping-cart': ShoppingCart,
  pill: Pill,
  music: Music,
  'gamepad-2': Gamepad2,
};

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(0, 122, 255, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface CategoryIconProps {
  icon: CategoryIconKey;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  xs: { box: 'w-7 h-7', icon: 14 },
  sm: { box: 'w-9 h-9', icon: 17 },
  md: { box: 'w-10 h-10', icon: 19 },
  lg: { box: 'w-11 h-11', icon: 21 },
};

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  icon,
  color,
  size = 'md',
  active = false,
  className = '',
}) => {
  const IconComp = ICON_MAP[icon] || MoreHorizontal;
  const dims = SIZE_STYLES[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full transition-transform duration-150 ${dims.box} ${className}`}
      style={{
        backgroundColor: active ? color : hexToRgba(color, 0.13),
        color: active ? '#FFFFFF' : color,
      }}
    >
      <IconComp size={dims.icon} strokeWidth={1.85} />
    </span>
  );
};
