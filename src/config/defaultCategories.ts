import type { Category, CategoryIconKey } from '../types/models';

export const CATEGORY_COLOR_PALETTE = [
  '#FF6B4A', // 暖珊瑚橙 (餐饮)
  '#007AFF', // iOS 系统蓝 (交通)
  '#AF52DE', // 优雅紫 (购物)
  '#FF9500', // 暖琥珀 (零食/饮品)
  '#34C759', // 翡翠绿 (收入/生鲜)
  '#5856D6', // 靛青蓝 (居家/房租)
  '#FF2D55', // 玫瑰红 (服饰/美容)
  '#32ADE6', // 天空青 (通讯/数码)
  '#FF3B30', // 柔和警示红 (医疗)
  '#00C7BE', // 薄荷青 (运动/健康)
  '#A2845E', // 暖棕褐 (咖啡/生活)
  '#636366', // 雅致深灰 (其他)
] as const;

export const CURATED_ICON_KEYS: { key: CategoryIconKey; label: string }[] = [
  { key: 'utensils', label: '餐饮' },
  { key: 'coffee', label: '饮品' },
  { key: 'shopping-bag', label: '购物' },
  { key: 'shopping-cart', label: '日用' },
  { key: 'car', label: '出行' },
  { key: 'bus', label: '公交' },
  { key: 'fuel', label: '加油' },
  { key: 'home', label: '居家' },
  { key: 'zap', label: '水电' },
  { key: 'smartphone', label: '通讯' },
  { key: 'shirt', label: '服饰' },
  { key: 'sparkles', label: '美护' },
  { key: 'heart-pulse', label: '医疗' },
  { key: 'pill', label: '药品' },
  { key: 'film', label: '影音' },
  { key: 'gamepad-2', label: '娱乐' },
  { key: 'music', label: '音乐' },
  { key: 'book-open', label: '学习' },
  { key: 'dumbbell', label: '运动' },
  { key: 'plane', label: '旅行' },
  { key: 'gift', label: '礼金' },
  { key: 'users', label: '社交' },
  { key: 'paw-print', label: '宠物' },
  { key: 'baby', label: '母婴' },
  { key: 'wrench', label: '维修' },
  { key: 'laptop', label: '数码' },
  { key: 'ticket', label: '票务' },
  { key: 'briefcase', label: '工资' },
  { key: 'award', label: '奖金' },
  { key: 'trending-up', label: '理财' },
  { key: 'coins', label: '兼职' },
  { key: 'banknote', label: '报销' },
  { key: 'wallet', label: '红包' },
  { key: 'piggy-bank', label: '储蓄' },
  { key: 'landmark', label: '转账' },
  { key: 'more-horizontal', label: '其他' },
];

const SEED_TIME = 1700000000000;

export function createDefaultCategories(): Category[] {
  const expenseDefaults: Array<{
    id: string;
    name: string;
    icon: CategoryIconKey;
    color: string;
  }> = [
    { id: 'cat_exp_food', name: '餐饮', icon: 'utensils', color: '#FF6B4A' },
    { id: 'cat_exp_drink', name: '饮品', icon: 'coffee', color: '#A2845E' },
    { id: 'cat_exp_transport', name: '交通', icon: 'car', color: '#007AFF' },
    { id: 'cat_exp_shopping', name: '购物', icon: 'shopping-bag', color: '#AF52DE' },
    { id: 'cat_exp_daily', name: '日用', icon: 'shopping-cart', color: '#FF9500' },
    { id: 'cat_exp_housing', name: '居家', icon: 'home', color: '#5856D6' },
    { id: 'cat_exp_utilities', name: '水电', icon: 'zap', color: '#32ADE6' },
    { id: 'cat_exp_telecom', name: '通讯', icon: 'smartphone', color: '#00C7BE' },
    { id: 'cat_exp_clothing', name: '服饰', icon: 'shirt', color: '#FF2D55' },
    { id: 'cat_exp_entertainment', name: '娱乐', icon: 'film', color: '#AF52DE' },
    { id: 'cat_exp_medical', name: '医疗', icon: 'heart-pulse', color: '#FF3B30' },
    { id: 'cat_exp_study', name: '学习', icon: 'book-open', color: '#007AFF' },
    { id: 'cat_exp_social', name: '社交', icon: 'users', color: '#FF9500' },
    { id: 'cat_exp_travel', name: '旅行', icon: 'plane', color: '#32ADE6' },
    { id: 'cat_exp_fitness', name: '运动', icon: 'dumbbell', color: '#34C759' },
    { id: 'cat_exp_pet', name: '宠物', icon: 'paw-print', color: '#A2845E' },
    { id: 'cat_exp_gift', name: '人情', icon: 'gift', color: '#FF2D55' },
    { id: 'cat_exp_other', name: '其他', icon: 'more-horizontal', color: '#636366' },
  ];

  const incomeDefaults: Array<{
    id: string;
    name: string;
    icon: CategoryIconKey;
    color: string;
  }> = [
    { id: 'cat_inc_salary', name: '工资', icon: 'briefcase', color: '#34C759' },
    { id: 'cat_inc_bonus', name: '奖金', icon: 'award', color: '#FF9500' },
    { id: 'cat_inc_invest', name: '理财', icon: 'trending-up', color: '#007AFF' },
    { id: 'cat_inc_parttime', name: '兼职', icon: 'coins', color: '#AF52DE' },
    { id: 'cat_inc_reimburse', name: '报销', icon: 'banknote', color: '#32ADE6' },
    { id: 'cat_inc_redpacket', name: '红包', icon: 'wallet', color: '#FF3B30' },
    { id: 'cat_inc_refund', name: '退款', icon: 'piggy-bank', color: '#00C7BE' },
    { id: 'cat_inc_other', name: '其他', icon: 'more-horizontal', color: '#636366' },
  ];

  return [
    ...expenseDefaults.map((item, idx) => ({
      ...item,
      type: 'expense' as const,
      sortOrder: idx,
      isDefault: true,
      archived: false,
      createdAt: SEED_TIME,
      updatedAt: SEED_TIME,
      deletedAt: null,
    })),
    ...incomeDefaults.map((item, idx) => ({
      ...item,
      type: 'income' as const,
      sortOrder: idx,
      isDefault: true,
      archived: false,
      createdAt: SEED_TIME,
      updatedAt: SEED_TIME,
      deletedAt: null,
    })),
  ];
}
