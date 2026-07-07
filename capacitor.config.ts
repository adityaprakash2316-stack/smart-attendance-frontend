import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.smart.attendance',
  appName: 'Smart Attendance',
  webDir: 'dist',

  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },

  plugins: {
    Geolocation: {
      requestPermissions: true,
    },
    Camera: {
      requestPermissions: true,
    },
  },
};

export default config;