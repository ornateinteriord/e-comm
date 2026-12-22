import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'biz.eshopy.delivery',
  appName: 'E-Shopy Rider',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 400,
      backgroundColor: '#FFFFFF',
      showSpinner: false,
    },
    SystemBars: {
      style: 'LIGHT',
      insetsHandling: 'native',
    },
    Geolocation: {
      permissions: ['location', 'coarseLocation'],
    },
  },
};

export default config;
