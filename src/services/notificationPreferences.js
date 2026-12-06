export const NOTIFICATION_SETTINGS_EVENT = 'mgo-notification-settings';
export const notificationPreferences = (settings = {}) => ({
    notifications_enabled: settings?.notifications_enabled !== false,
    notifications_persistent: settings?.notifications_persistent !== false
});
