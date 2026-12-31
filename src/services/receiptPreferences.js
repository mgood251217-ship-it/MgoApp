export const DEFAULT_RECEIPT_PREFERENCES = Object.freeze({
    receipt_width_mm: 78,
    receipt_margin_mm: 7.72,
    receipt_margin_top_bottom_mm: 7.72,
    receipt_margin_left_mm: 7.72,
    receipt_margin_right_mm: 7.72,
    receipt_font_family: "Calibri",
    receipt_font_size: 12,
    receipt_line_height: 1.3,
    receipt_logo_height_px: 30,
    receipt_store_name_font: "Brush Script MT",
    receipt_store_name_font_size: 16,
    receipt_store_info_font_size: 10,
    receipt_store_phone_font_size: 12,
    receipt_details_font_size: 13,
    receipt_status_font_size: 15,
    receipt_item_font_size: 11,
    receipt_payment_font_size: 12,
    receipt_footer_font_size: 9,
    receipt_signature_font_size: 11
});

export const RECEIPT_FONT_OPTIONS = [
    { value: "Calibri", label: "Calibri (fallback: Carlito)" },
    { value: "Arial", label: "Arial" },
    { value: "POS Monospace", label: "POS Monospace" },
    { value: "Courier New", label: "Courier New" },
    { value: "Times New Roman", label: "Times New Roman" },
    { value: "Verdana", label: "Verdana (fallback: DejaVu Sans)" }
];

export const RECEIPT_STORE_FONT_OPTIONS = [
    { value: "Brush Script MT", label: "Brush Script MT (fallback: Pacifico)" },
    { value: "Calibri", label: "Calibri (fallback: Carlito)" },
    { value: "Arial", label: "Arial" },
    { value: "POS Monospace", label: "POS Monospace" },
    { value: "Courier New", label: "Courier New" },
    { value: "Times New Roman", label: "Times New Roman" },
    { value: "Verdana", label: "Verdana (fallback: DejaVu Sans)" }
];

export function getReceiptFontStack(fontName) {
    const fonts = {
        "Calibri": "'Calibri', 'Carlito', 'Times New Roman', serif",
        "Arial": "'Arial', 'Times New Roman', serif",
        "POS Monospace": "'Courier New', 'Times New Roman', serif",
        "Courier New": "'Courier New', 'Times New Roman', serif",
        "Times New Roman": "'Times New Roman', serif",
        "Verdana": "'Verdana', 'DejaVu Sans', 'Times New Roman', serif",
        "Pacifico": "'Pacifico', 'Brush Script MT', 'Times New Roman', serif",
        "Brush Script MT": "'Brush Script MT', 'Pacifico', 'Times New Roman', serif"
    };
    return fonts[fontName] || "'Times New Roman', serif";
}

export function getReceiptPreferences(settings = {}) {
    const preferences = Object.entries(DEFAULT_RECEIPT_PREFERENCES).reduce((preferences, [key, defaultValue]) => {
        const value = settings[key];
        preferences[key] = value === "" || value == null ? defaultValue : value;
        return preferences;
    }, {});
    const legacyMargin = settings.receipt_margin_mm === "" || settings.receipt_margin_mm == null
        ? DEFAULT_RECEIPT_PREFERENCES.receipt_margin_mm
        : settings.receipt_margin_mm;
    preferences.receipt_margin_top_bottom_mm = settings.receipt_margin_top_bottom_mm === "" || settings.receipt_margin_top_bottom_mm == null
        ? legacyMargin
        : settings.receipt_margin_top_bottom_mm;
    preferences.receipt_margin_left_mm = settings.receipt_margin_left_mm === "" || settings.receipt_margin_left_mm == null
        ? legacyMargin
        : settings.receipt_margin_left_mm;
    preferences.receipt_margin_right_mm = settings.receipt_margin_right_mm === "" || settings.receipt_margin_right_mm == null
        ? legacyMargin
        : settings.receipt_margin_right_mm;
    return preferences;
}
