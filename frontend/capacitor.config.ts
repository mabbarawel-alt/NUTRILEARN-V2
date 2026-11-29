import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.nutrilearn.app',
  appName: 'NutriLearn',
  webDir: 'out',
  server: {
    androidScheme: 'https',
  },
};

export default config;
