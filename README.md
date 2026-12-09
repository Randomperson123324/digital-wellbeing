# AETHER LINK

Expo + React Native MVP for making screen breaks feel like a chance to do something you enjoy.

The first screen offers two modes:

- **เริ่มเลย (online):** the phone signs in to Supabase anonymously, with no email or password. Interests, daily screen time, finished quests and XP are saved online, and teams work across phones: create a team, share its `AETHER-XXXXXX` code, and friends join with it. The server decides XP (quest reward, plus 10 when in a team).
- **ลองโหมดตัวอย่าง (demo):** no network at all. Sample 90/60-minute usage, a sample team and everything kept on the device.

The mode can be switched later from the progress tab.

Onboarding also asks when the player usually scrolls and offers a ready-made if-then plan; Today shows that plan with one button. In a team, players see teammates doing a quest right now and can join in one tap (refreshed while Today is open; no push notifications). Quests with a place can open a Google Maps search near the player. The database part of this is [`supabase/plan-and-friends.sql`](supabase/plan-and-friends.sql): run it once in the SQL editor.

A quest is timed for real: **ทำเสร็จแล้ว** unlocks only when its minutes have passed, and the timer keeps counting after a lock, a reload or leaving the page (it cannot tell whether the phone was put down, and there is no time's-up notification). **สุ่มภารกิจ** opens a random quest. Total XP sets a level (it is never spent); levels unlock profile icons, frames and card colours, quests earn badges, and teammates see each other's cards.

Online, the server checks the timer and the unlocks. The database part is [`supabase/rewards-and-timer.sql`](supabase/rewards-and-timer.sql): run it once, after `plan-and-friends.sql`. Deploy this version of the app first: it also works with the old database, while older builds cannot record a finished quest once the SQL has run.

## Android screen time

On Android 7 and newer, the built APK can read today's phone use by itself. On the usage page, tap **เปิดหน้าตั้งค่า** and turn on AETHER LINK under Settings > Usage access (สิทธิ์การเข้าถึงการใช้งาน). The app then shows today's total and the top apps, fills in the form, and in online mode keeps today's minutes up to date (uploaded at most once every 5 minutes; demo mode never changes or uploads anything). Typing the number yourself still works. Android 10 and newer is more accurate, because it counts the time an app is on screen from its open and close events. This is the local Expo module in [`modules/screen-time`](modules/screen-time); it needs the built APK. iOS, web and Expo Go have no such module, so they keep typing the minutes by hand.

## Run on Windows

1. Install Node.js LTS and Git, then install dependencies from this folder:

   ```powershell
   npm install
   ```

2. Start Expo and scan its QR code with Expo Go:

   ```powershell
   npx expo start
   ```

   Press `w` for a web preview or `a` for an Android emulator.

For a preview that a cloud browser or a device on another network can open, start a temporary public tunnel:

```powershell
npx expo start --web --tunnel ngrok
```

The tunnel URL works only while Expo is running and is public to anyone with the link. This prototype uses sample or on-device data and is not connected to real accounts yet.

## Supabase setup

1. Create a Supabase project, copy `.env.example` to `.env`, and fill in the project URL and **publishable** key. Never put a service-role or secret key in the app.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the project’s SQL editor. It creates the tables, row level security, the sign-up trigger and the functions the app calls (`create_squad`, `join_squad_by_code`, `leave_squad`, `complete_quest`, `get_my_squad`). [`supabase/finish-setup.sql`](supabase/finish-setup.sql) re-creates the last three functions and is safe to run again.
3. In Authentication → Sign In / Providers, turn on **Allow anonymous sign-ins**. Turn on CAPTCHA before a public launch.
4. Restart Expo after changing `.env`: `EXPO_PUBLIC_*` values are read at start.

Without `.env` the app still runs, in demo mode only.

## Preview and Android builds

`vercel.json` is configured for `npx expo export -p web`. Connect this repository in Vercel when a GitHub repository exists. `eas.json` includes an internal Android APK profile:

```powershell
npx eas-cli login
npx eas-cli init
npx eas-cli build -p android --profile preview
```

The `.env` file is ignored by Git. Add Supabase values through the hosting/build service’s environment settings when connecting those services.
