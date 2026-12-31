/** What the Android app offers the page. Defined in android/app/src/main/java/.../MainActivity.java. */
interface AndroidBridge {
  saveBackup: (text: string, fileName: string) => void;
  copy: (text: string) => void;
  keepAwake: (on: boolean) => void;
}
declare global {
  interface Window {
    KinetixAndroid?: AndroidBridge;
    /** The app calls this when the back button is pressed. True means the page used it. */
    kinetixBack?: () => boolean;
  }
}

/** Set only inside the Android app. Every browser gets undefined. */
export const android = typeof window === 'undefined' ? undefined : window.KinetixAndroid;
