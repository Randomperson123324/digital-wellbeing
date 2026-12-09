import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// The time's-up alert on phones. The website uses alerts.web.ts instead.
const ALERT_ID = 'quest-time-up';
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

/** Sets the one alert for the running quest, replacing any earlier one. False means the player has alerts off. */
export function scheduleTimeUpAlert(questTitle: string, endsAt: number): Promise<boolean> {
  return inOrder(async () => {
    await Notifications.cancelScheduledNotificationAsync(ALERT_ID);
    if (!(await isAllowed())) return false;
    if (endsAt > Date.now()) {
      await Notifications.scheduleNotificationAsync({
        identifier: ALERT_ID,
        content: { title: 'ครบเวลาแล้ว', body: `${questTitle}: กลับมากดทำเสร็จได้เลย`, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: CHANNEL_ID },
      });
    }
    return true;
  });
}

export function cancelTimeUpAlert(): Promise<void> {
  return inOrder(() => Notifications.cancelScheduledNotificationAsync(ALERT_ID));
}
