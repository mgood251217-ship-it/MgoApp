export const DEFAULT_RECEIPT_PREFERENCES = Object.freeze({
    receipt_width_mm: 78,
    receipt_margin_mm: 5,
    receipt_font_family: "Calibri",
    receipt_font_size: 12,
    receipt_line_height: 1.3,
    receipt_logo_height_px: 30,
    receipt_item_font_size: 11,
    receipt_payment_font_size: 12,
    receipt_footer_font_size: 9
});

export function getReceiptPreferences(settings = {}) {
    return Object.entries(DEFAULT_RECEIPT_PREFERENCES).reduce((preferences, [key, defaultValue]) => {
        const value = settings[key];
        preferences[key] = value === "" || value == null ? defaultValue : value;
        return preferences;
    }, {});
}
