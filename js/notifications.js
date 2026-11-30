// Browser notifications: a pop-up from your operating system when a
// session ends, so you notice even when the tab is hidden.

const supported = 'Notification' in window;

/** 'granted' | 'denied' | 'default' (not asked yet) | 'unsupported' */
export function notificationPermission() {
  return supported ? Notification.permission : 'unsupported';
}

/** Ask for permission, but only if the user hasn't decided yet. */
export async function requestNotificationPermission() {
  if (!supported || Notification.permission !== 'default') return;
  try {
    await Notification.requestPermission();
  } catch {
    // Some older browsers use a callback API instead; not worth supporting.
  }
}

export async function showNotification(title, body) {
  if (!supported || Notification.permission !== 'granted') return;
  // Same tag = replace the previous pop-up instead of stacking them up.
  const options = { body, tag: 'focus-timer', icon: 'icons/icon-192.png' };
  try {
    // On Android, pop-ups must come from the service worker (added in the PWA phase).
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(title, options);
      return;
    }
  } catch {
    // Fall through to the simple version below.
  }
  try {
    const popup = new Notification(title, options);
    popup.onclick = () => {
      window.focus();
      popup.close();
    };
  } catch {
    // A missed pop-up is not worth crashing the timer for.
  }
}
