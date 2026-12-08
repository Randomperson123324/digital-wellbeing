/* Hallmark · app screen · playful · Sticker (deal 2/3) · shell: three-tab native bar · signature: personalized quest sheet · states: onboarding, today, quest, squad, progress · sticker: sheet · v2.0.0 */
/* Hallmark · pre-emit critique: P_ H_ E_ S_ R_ V_ · weakest: E, all metrics are labeled sample data */
export const theme = {
  color: {
    paper: '#F5EFE3',
    paperAlt: '#EDE5D7',
    paperLift: '#FFFCF5',
    ink: '#25221E',
    inkSoft: '#554F47',
    muted: '#6E665C',
    rule: '#D4C9B7',
    white: '#FFFCF6',
    accent: '#D92D71',
    accentDeep: '#9E164D',
    accentAlt: '#B9DB39',
    accentPale: '#FBE1EC',
    successPale: '#E5F0D0',
    success: '#3D6A45',
    warning: '#8B4A16',
    focus: '#9E164D',
    gold: '#F2C14E',
  },
  font: {
    body: 'Noto Sans Thai',
    medium: 'Noto Sans Thai SemiBold',
    strong: 'Noto Sans Thai Bold',
    display: 'Noto Sans Thai Bold',
  },
  radius: {
    card: 22,
    control: 999,
    field: 14,
  },
  space: {
    xs: 8,
    sm: 12,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },
  shadow: {
    offset: { width: 4, height: 5 },
    opacity: 0.13,
    radius: 0,
    elevation: 3,
  },
} as const;

export type Interest = 'Art' | 'Walking' | 'Reading' | 'Music' | 'Cooking' | 'Sport';

export const interests: Interest[] = ['Art', 'Walking', 'Reading', 'Music', 'Cooking', 'Sport'];

export const interestLabels: Record<Interest, string> = {
  Art: 'วาดรูป',
  Walking: 'เดินเล่น',
  Reading: 'อ่านหนังสือ',
  Music: 'เพลง',
  Cooking: 'ทำอาหาร',
  Sport: 'ออกกำลังกาย',
};
