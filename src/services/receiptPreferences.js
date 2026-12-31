export const DEFAULT_RECEIPT_PREFERENCES = Object.freeze({
    receipt_width_mm: 78,
    receipt_margin_mm: 5,
    receipt_font_family: "Calibri",
    receipt_font_size: 12,
    receipt_line_height: 1.3,
    receipt_logo_height_px: 30,
    receipt_store_name_font: "Pacifico",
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
    { value: "Calibri", label: "Calibri (bundle: Carlito)" },
    { value: "Arial", label: "Arial" },
    { value: "POS Monospace", label: "POS Monospace" },
    { value: "Courier New", label: "Courier New" },
    { value: "Times New Roman", label: "Times New Roman" },
    { value: "Verdana", label: "Verdana (bundle: DejaVu Sans)" }
];

export const RECEIPT_STORE_FONT_OPTIONS = [
    { value: "Pacifico", label: "Pacifico (gratis)" },
    { value: "Brush Script MT", label: "Brush Script MT" },
    { value: "Calibri", label: "Calibri (bundle: Carlito)" },
    { value: "Arial", label: "Arial" },
    { value: "POS Monospace", label: "POS Monospace" },
    { value: "Courier New", label: "Courier New" },
    { value: "Times New Roman", label: "Times New Roman" },
    { value: "Verdana", label: "Verdana (bundle: DejaVu Sans)" }
];

export function getReceiptFontStack(fontName) {
    const fonts = {
        "Calibri": "'Carlito', 'Calibri', 'Times New Roman', serif",
        "Arial": "'Arial', 'Times New Roman', serif",
        "POS Monospace": "'Courier New', 'Times New Roman', serif",
        "Courier New": "'Courier New', 'Times New Roman', serif",
        "Times New Roman": "'Times New Roman', serif",
        "Verdana": "'DejaVu Sans', 'Verdana', 'Times New Roman', serif",
        "Pacifico": "'Pacifico', 'Brush Script MT', 'Times New Roman', serif",
        "Brush Script MT": "'Brush Script MT', 'Pacifico', 'Times New Roman', serif"
    };
    return fonts[fontName] || "'Times New Roman', serif";
}

export function getReceiptPreferences(settings = {}) {
    return Object.entries(DEFAULT_RECEIPT_PREFERENCES).reduce((preferences, [key, defaultValue]) => {
        const value = settings[key];
        preferences[key] = value === "" || value == null ? defaultValue : value;
        return preferences;
    }, {});
}
