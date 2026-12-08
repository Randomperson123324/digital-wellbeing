import type { Interest } from './theme';

export type Quest = {
  id: string;
  title: string;
  interest: Interest;
  duration: number;
  xp: number;
  description: string;
  action: string;
};

export const quests: Quest[] = [
  { id: 'sketch', title: 'วาดของใกล้ตัว', interest: 'Art', duration: 15, xp: 20, description: 'วางมือถือ แล้ววาดของรอบตัวมาหนึ่งอย่าง', action: 'หยิบกระดาษกับดินสอมา' },
  { id: 'walk', title: 'ออกไปเดินเล่น', interest: 'Walking', duration: 15, xp: 20, description: 'เดินแถวบ้าน แล้วหาของน่าสนใจสามอย่าง', action: 'เก็บมือถือใส่กระเป๋า' },
  { id: 'read', title: 'อ่านหนังสือ', interest: 'Reading', duration: 15, xp: 20, description: 'หาที่นั่งสบาย ๆ แล้วอ่านหนังสือที่ชอบ', action: 'หยิบหนังสือมาหนึ่งเล่ม' },
  { id: 'music', title: 'ฟังหรือเล่นเพลง', interest: 'Music', duration: 15, xp: 20, description: 'ฟัง ร้อง หรือเล่นเพลง โดยไม่เปิดแอปอื่น', action: 'เลือกเพลงหรือหยิบเครื่องดนตรี' },
  { id: 'cook', title: 'ทำของกินง่าย ๆ', interest: 'Cooking', duration: 15, xp: 20, description: 'ลองทำของกินจากของที่มีในครัว', action: 'ดูว่าในครัวมีอะไรบ้าง' },
  { id: 'move', title: 'ยืดเส้นยืดสาย', interest: 'Sport', duration: 10, xp: 15, description: 'ยืดตัวและขยับตัวเบา ๆ ตามสบาย', action: 'หาที่ว่างเล็ก ๆ' },
];

export function recommendQuest(selected: Interest[], availableMinutes: number): Quest {
  return quests.find((quest) => selected.includes(quest.interest) && quest.duration <= availableMinutes)
    ?? quests.find((quest) => quest.duration <= availableMinutes)
    ?? quests[5];
}
