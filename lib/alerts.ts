import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// The time's-up alert on phones. The website uses alerts.web.ts instead.
const ALERT_ID = 'quest-time-up';
const BREAK_ALERT_ID = 'break-time-up';
const CHANNEL_ID = 'quest-timer';

// Show the alert even when the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function isAllowed(): Promise<boolean> {
  // Android 13+ only asks the player once a channel exists.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'เวลาภารกิจ',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !current.canAskAgain) return current.granted;
  return (await Notifications.requestPermissionsAsync()).granted;
}

// One at a time, so a quick cancel can never run before the schedule it should remove.
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}

function scheduleAlert(id: string, title: string, body: string, endsAt: number): Promise<boolean> {
  return inOrder(async () => {
    await Notifications.cancelScheduledNotificationAsync(id);
    if (!(await isAllowed())) return false;
    if (endsAt > Date.now()) {
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title, body, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: CHANNEL_ID },
      });
    }
    return true;
  });
}

function cancelAlert(id: string): Promise<void> {
  return inOrder(() => Notifications.cancelScheduledNotificationAsync(id));
}

/** Sets the one alert for the running quest, replacing any earlier one. False means the player has alerts off. */
export function scheduleTimeUpAlert(questTitle: string, endsAt: number): Promise<boolean> {
  return scheduleAlert(ALERT_ID, 'ครบเวลาแล้ว', `${questTitle}: กลับมากดทำเสร็จได้เลย`, endsAt);
}

export function cancelTimeUpAlert(): Promise<void> {
  return cancelAlert(ALERT_ID);
}

/** The screen break tells a phone left face down that the break is over. */
export function scheduleBreakAlert(endsAt: number): Promise<boolean> {
  return scheduleAlert(BREAK_ALERT_ID, 'พักจอครบแล้ว', 'เก่งมาก กลับมาเลือกว่าจะทำอะไรต่อได้เลย', endsAt);
}

export function cancelBreakAlert(): Promise<void> {
  return cancelAlert(BREAK_ALERT_ID);
}

/** Asks once for notification permission (Android 13+ and iPhone). True when notifications may show. */
export function askNotificationPermission(): Promise<boolean> {
  return isAllowed().catch(() => false);
}
