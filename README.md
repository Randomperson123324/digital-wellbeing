# AETHER LINK

Expo + React Native MVP for making screen breaks feel like a chance to do something you enjoy.

The first run asks about interests. Today’s screen uses a clearly marked 90/60-minute sample, offers a rule-based quest, and lets you edit screen time and your daily goal manually. Completing a quest adds XP and updates the local progress view. Squad creation and invite codes are local previews; accounts, friend invites, and cross-device progress need a configured Supabase project.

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

Create a Supabase project, copy `.env.example` to `.env`, and fill in the project URL and publishable key. Run [`supabase/schema.sql`](supabase/schema.sql) in the project’s SQL editor. The client helper is ready, but this prototype keeps profile, usage, quest, and squad state in AsyncStorage until authentication and data sync are wired into the screens. Never put a service-role key in the app.

## Preview and Android builds

`vercel.json` is configured for `npx expo export -p web`. Connect this repository in Vercel when a GitHub repository exists. `eas.json` includes an internal Android APK profile:

```powershell
npx eas-cli login
npx eas-cli init
npx eas-cli build -p android --profile preview
```

The `.env` file is ignored by Git. Add Supabase values through the hosting/build service’s environment settings when connecting those services.
