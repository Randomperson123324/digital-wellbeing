import type { Interest } from './theme';

export type Quest = {
  id: string;
  title: string;
  interest: Interest;
  duration: number;
  xp: number;
  description: string;
  action: string;
  /** Set only for quests worth going somewhere for: searched on Google Maps around the player. */
  placeKeyword?: string;
};

export const quests: Quest[] = [
  { id: 'sketch', title: 'วาดของใกล้ตัว', interest: 'Art', duration: 15, xp: 20, description: 'วางมือถือ แล้ววาดของรอบตัวมาหนึ่งอย่าง', action: 'หยิบกระดาษกับดินสอมา', placeKeyword: 'ร้านกาแฟ' },
  { id: 'walk', title: 'ออกไปเดินเล่น', interest: 'Walking', duration: 15, xp: 20, description: 'เดินแถวบ้าน แล้วหาของน่าสนใจสามอย่าง', action: 'เก็บมือถือใส่กระเป๋า', placeKeyword: 'สวนสาธารณะ' },
  { id: 'read', title: 'อ่านหนังสือ', interest: 'Reading', duration: 15, xp: 20, description: 'หาที่นั่งสบาย ๆ แล้วอ่านหนังสือที่ชอบ', action: 'หยิบหนังสือมาหนึ่งเล่ม', placeKeyword: 'ห้องสมุด' },
  { id: 'music', title: 'ฟังหรือเล่นเพลง', interest: 'Music', duration: 15, xp: 20, description: 'ฟัง ร้อง หรือเล่นเพลง โดยไม่เปิดแอปอื่น', action: 'เลือกเพลงหรือหยิบเครื่องดนตรี' },
  { id: 'cook', title: 'ทำของกินง่าย ๆ', interest: 'Cooking', duration: 15, xp: 20, description: 'ลองทำของกินจากของที่มีในครัว', action: 'ดูว่าในครัวมีอะไรบ้าง' },
  { id: 'move', title: 'ยืดเส้นยืดสาย', interest: 'Sport', duration: 10, xp: 15, description: 'ยืดตัวและขยับตัวเบา ๆ ตามสบาย', action: 'หาที่ว่างเล็ก ๆ', placeKeyword: 'สวนสาธารณะ' },
];

export function recommendQuest(selected: Interest[], availableMinutes: number): Quest {
  return quests.find((quest) => selected.includes(quest.interest) && quest.duration <= availableMinutes)
    ?? quests.find((quest) => quest.duration <= availableMinutes)
    ?? quests[5];
}

/** What usually starts the scrolling. Keys match the check constraint on profiles.scroll_trigger. */
export type Trigger = 'bored' | 'bedtime' | 'waiting' | 'stressed' | 'nothing';
export const triggers: Trigger[] = ['bored', 'bedtime', 'waiting', 'stressed', 'nothing'];
export const triggerLabels: Record<Trigger, string> = {
  bored: 'เบื่อ',
  bedtime: 'ก่อนนอน',
  waiting: 'รอใคร',
  stressed: 'เครียด',
  nothing: 'ไม่มีอะไรทำ',
};
/** The "if" half of a plan, read as: ถ้า… ฉันจะ… */
export const triggerWhen: Record<Trigger, string> = {
  bored: 'ถ้าเบื่อ',
  bedtime: 'ถ้าจะนอนแล้วอยากไถ',
  waiting: 'ถ้าต้องรอใคร',
  stressed: 'ถ้าเครียด',
  nothing: 'ถ้าไม่มีอะไรทำ',
};

const fitsTrigger: Record<Trigger, string[]> = {
  bored: ['sketch', 'walk', 'music', 'cook', 'move', 'read'],
  bedtime: ['read', 'music', 'sketch'], // nothing outdoors, no cooking
  waiting: ['move', 'sketch', 'read', 'music'], // done where you are
  stressed: ['walk', 'move', 'music'],
  nothing: ['cook', 'walk', 'sketch', 'read', 'music', 'move'],
};

/** Two or three quests to choose a plan from: the ones the player likes come first. */
export function planOptions(trigger: Trigger, selected: Interest[]): Quest[] {
  const fitting = fitsTrigger[trigger].map((id) => quests.find((quest) => quest.id === id)!);
  const liked = fitting.filter((quest) => selected.includes(quest.interest));
  const others = fitting.filter((quest) => !selected.includes(quest.interest));
  return [...liked, ...others].slice(0, 3);
}
