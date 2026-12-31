import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.arthovate.study',
  appName: 'ARTHOVATE Study',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#11121B',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
