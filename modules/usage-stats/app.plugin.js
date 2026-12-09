// Adds what the usage-stats module needs to the generated Android manifest:
// - PACKAGE_USAGE_STATS, which the player still has to switch on in Settings (Usage access)
// - <queries> for launcher and home apps, so Android lets us read app names (Android 11+)
const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSION = 'android.permission.PACKAGE_USAGE_STATS';

const intentFor = (category) => ({
  action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
  category: [{ $: { 'android:name': category } }],
});

module.exports = function withUsageStats(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';

    const permissions = (manifest['uses-permission'] = manifest['uses-permission'] || []);
    if (!permissions.some((p) => p.$ && p.$['android:name'] === PERMISSION)) {
      permissions.push({ $: { 'android:name': PERMISSION, 'tools:ignore': 'ProtectedPermissions' } });
    }

    const queries = (manifest.queries = manifest.queries || []);
    if (queries.length === 0) queries.push({});
    const intents = (queries[0].intent = queries[0].intent || []);
    for (const category of ['android.intent.category.LAUNCHER', 'android.intent.category.HOME']) {
      const has = intents.some((i) => (i.category || []).some((c) => c.$ && c.$['android:name'] === category));
      if (!has) intents.push(intentFor(category));
    }
    return cfg;
  });
};
