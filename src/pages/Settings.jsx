import { useEffect, useState, useCallback, useRef } from "react";
import Header from "../components/Header/Header";
import Input from "../components/Input/Input";
import Select from "../components/Select/Select";
import { buildProductionPathPreview, getProductionFolderOptions } from "../services/folderHelper";
import Button from "../components/Button/Button";
import Form from "../components/Form/Form";
import Icon from "../components/Icon/Icon";
import Alert from "../components/Alert/Alert";
import useConfirmDialog from "../components/ConfirmDialog/ConfirmDialog";
import { applyTheme } from "../services/theme";
import { clearAllCache } from "../services/apiCache";
import { useSession } from "../services/session";
import { canBackupOrders, getOrderBackupState, getPaymentBackupState, subscribeOrderBackup } from "../services/orderBackup";
import { tauriApi } from "../lib/tauriApi";
import { isWindows } from "../services/platform";
import { notificationPreferences } from '../services/notificationPreferences';
import { DEFAULT_RECEIPT_PREFERENCES, RECEIPT_FONT_OPTIONS, RECEIPT_STORE_FONT_OPTIONS, getReceiptFontStack } from "../services/receiptPreferences";
import { formatTime, titleCase } from "../services/helpers";

const PATH_FIELDS = [
    { key: "path_indoor", label: "Path Indoor" },
    { key: "path_outdoor", label: "Path Outdoor" },
    { key: "path_sublim", label: "Path Sublim / Tekstil" },
    { key: "path_laser", label: "Path Laser" },
    { key: "path_akrilik", label: "Path Akrilik" },
    { key: "path_dtf", label: "Path DTF" },
    { key: "path_dtf_uv", label: "Path DTF UV" },
];

const LAYOUT_COLORS = [
    { key: "theme_sidebar", label: "Background Sidebar" },
    { key: "theme_navbar", label: "Background Navbar" },
    { key: "theme_background", label: "Background Utama" },
    { key: "theme_content", label: "Background Konten" },
    { key: "theme_footer", label: "Background Footer" },
];

const ACCENT_COLORS = [
    { key: "theme_primary", label: "Primary (Utama)" },
    { key: "theme_primary_hover", label: "Primary Hover" },
    { key: "theme_secondary", label: "Secondary (Sekunder)" },
    { key: "theme_secondary_hover", label: "Secondary Hover" },
    { key: "theme_success", label: "Success (Sukses)" },
    { key: "theme_success_hover", label: "Success Hover" },
    { key: "theme_info", label: "Info (Informasi)" },
    { key: "theme_info_hover", label: "Info Hover" },
    { key: "theme_warning", label: "Warning (Peringatan)" },
    { key: "theme_warning_hover", label: "Warning Hover" },
    { key: "theme_danger", label: "Danger (Bahaya)" },
    { key: "theme_danger_hover", label: "Danger Hover" },
];

const TEXT_COLORS = [
    { key: "theme_text", label: "Teks Utama" },
    { key: "theme_text_secondary", label: "Teks Sekunder" },
    { key: "theme_text_muted", label: "Teks Redup (Muted)" },
];

const OTHER_COLORS = [
    { key: "theme_border", label: "Warna Garis (Border)" },
    { key: "theme_active", label: "Warna Aktif (Active)" },
];

const getReceiptMarginValue = (settings, key) => {
    const value = settings[key];
    if (value !== "" && value != null) return value;
    const legacyValue = settings.receipt_margin_mm;
    if (legacyValue !== "" && legacyValue != null) return legacyValue;
    return DEFAULT_RECEIPT_PREFERENCES.receipt_margin_top_bottom_mm;
};

const ALL_COLOR_KEYS = [
    ...LAYOUT_COLORS,
    ...ACCENT_COLORS,
    ...TEXT_COLORS,
    ...OTHER_COLORS,
].map(({ key }) => key);

const COLOR_PRESETS = [
    {
        name: "Aurora Night",
        preview: "linear-gradient(to right top, #0f172a 0%, #1d4ed8 40%, #8b5cf6 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #0f172a 0%, #111827 100%)",
            theme_navbar: "linear-gradient(to right top, #1e293b 0%, #0f172a 100%)",
            theme_background: "linear-gradient(to right top, #020817 0%, #0f172a 45%, #111827 100%)",
            theme_content: "linear-gradient(to right top, #111827 0%, #1f2937 100%)",
            theme_footer: "linear-gradient(to right top, #111827 0%, #0f172a 100%)",
            theme_primary: "#60a5fa",
            theme_primary_hover: "#3b82f6",
            theme_secondary: "#a78bfa",
            theme_secondary_hover: "#8b5cf6",
            theme_success: "#34d399",
            theme_success_hover: "#10b981",
            theme_info: "#38bdf8",
            theme_info_hover: "#0ea5e9",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#e2e8f0",
            theme_text_secondary: "#cbd5e1",
            theme_text_muted: "#94a3b8",
            theme_border: "#334155",
            theme_active: "#60a5fa"
        }
    },
    {
        name: "Ocean Pulse",
        preview: "linear-gradient(to right top, #0ea5e9 0%, #14b8a6 50%, #22d3ee 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #082f49 0%, #0f172a 100%)",
            theme_navbar: "linear-gradient(to right top, #0f766e 0%, #0ea5e9 100%)",
            theme_background: "linear-gradient(to right top, #ecfeff 0%, #e0f2fe 55%, #cffafe 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #f0fdfa 100%)",
            theme_footer: "linear-gradient(to right top, #dbeafe 0%, #cffafe 100%)",
            theme_primary: "#0ea5e9",
            theme_primary_hover: "#0284c7",
            theme_secondary: "#22d3ee",
            theme_secondary_hover: "#06b6d4",
            theme_success: "#14b8a6",
            theme_success_hover: "#0f766e",
            theme_info: "#3b82f6",
            theme_info_hover: "#1d4ed8",
            theme_warning: "#f59e0b",
            theme_warning_hover: "#d97706",
            theme_danger: "#ef4444",
            theme_danger_hover: "#dc2626",
            theme_text: "#0f172a",
            theme_text_secondary: "#334155",
            theme_text_muted: "#64748b",
            theme_border: "#bae6fd",
            theme_active: "#0ea5e9"
        }
    },
    {
        name: "Sunset Glow",
        preview: "linear-gradient(to right top, #fb7185 0%, #f97316 45%, #fbbf24 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #431407 0%, #7c2d12 100%)",
            theme_navbar: "linear-gradient(to right top, #7c2d12 0%, #b45309 100%)",
            theme_background: "linear-gradient(to right top, #fff7ed 0%, #fff1f2 50%, #fde68a 100%)",
            theme_content: "linear-gradient(to right top, #fffaf7 0%, #fff1f2 100%)",
            theme_footer: "linear-gradient(to right top, #fed7aa 0%, #fbcfe8 100%)",
            theme_primary: "#f97316",
            theme_primary_hover: "#ea580c",
            theme_secondary: "#fb7185",
            theme_secondary_hover: "#f43f5e",
            theme_success: "#34d399",
            theme_success_hover: "#10b981",
            theme_info: "#f59e0b",
            theme_info_hover: "#d97706",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#ef4444",
            theme_danger_hover: "#dc2626",
            theme_text: "#1f2937",
            theme_text_secondary: "#4b5563",
            theme_text_muted: "#6b7280",
            theme_border: "#fdba74",
            theme_active: "#f97316"
        }
    },
    {
        name: "Emerald Luxe",
        preview: "linear-gradient(to right top, #10b981 0%, #14b8a6 45%, #22d3ee 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #022c22 0%, #064e3b 100%)",
            theme_navbar: "linear-gradient(to right top, #064e3b 0%, #0f766e 100%)",
            theme_background: "linear-gradient(to right top, #ecfdf5 0%, #d1fae5 50%, #ccfbf1 100%)",
            theme_content: "linear-gradient(to right top, #f0fdf4 0%, #ecfeff 100%)",
            theme_footer: "linear-gradient(to right top, #bbf7d0 0%, #a7f3d0 100%)",
            theme_primary: "#10b981",
            theme_primary_hover: "#059669",
            theme_secondary: "#34d399",
            theme_secondary_hover: "#10b981",
            theme_success: "#22c55e",
            theme_success_hover: "#16a34a",
            theme_info: "#14b8a6",
            theme_info_hover: "#0f766e",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#0f172a",
            theme_text_secondary: "#1f2937",
            theme_text_muted: "#64748b",
            theme_border: "#86efac",
            theme_active: "#10b981"
        }
    },
    {
        name: "Violet Haze",
        preview: "linear-gradient(to right top, #8b5cf6 0%, #c084fc 45%, #ec4899 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #1f1634 0%, #312e81 100%)",
            theme_navbar: "linear-gradient(to right top, #4c1d95 0%, #7c3aed 100%)",
            theme_background: "linear-gradient(to right top, #f5f3ff 0%, #fdf2f8 45%, #eef2ff 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #f5f3ff 100%)",
            theme_footer: "linear-gradient(to right top, #ddd6fe 0%, #fbcfe8 100%)",
            theme_primary: "#8b5cf6",
            theme_primary_hover: "#7c3aed",
            theme_secondary: "#c084fc",
            theme_secondary_hover: "#a855f7",
            theme_success: "#34d399",
            theme_success_hover: "#10b981",
            theme_info: "#60a5fa",
            theme_info_hover: "#3b82f6",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#1e1b4b",
            theme_text_secondary: "#4338ca",
            theme_text_muted: "#6d28d9",
            theme_border: "#ddd6fe",
            theme_active: "#8b5cf6"
        }
    },
    {
        name: "Slate Calm",
        preview: "linear-gradient(to right top, #334155 0%, #64748b 45%, #cbd5e1 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #1f2937 0%, #334155 100%)",
            theme_navbar: "linear-gradient(to right top, #374151 0%, #475569 100%)",
            theme_background: "linear-gradient(to right top, #f8fafc 0%, #e2e8f0 52%, #cbd5e1 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #f8fafc 100%)",
            theme_footer: "linear-gradient(to right top, #e2e8f0 0%, #cbd5e1 100%)",
            theme_primary: "#475569",
            theme_primary_hover: "#334155",
            theme_secondary: "#94a3b8",
            theme_secondary_hover: "#64748b",
            theme_success: "#22c55e",
            theme_success_hover: "#16a34a",
            theme_info: "#3b82f6",
            theme_info_hover: "#1d4ed8",
            theme_warning: "#f59e0b",
            theme_warning_hover: "#d97706",
            theme_danger: "#ef4444",
            theme_danger_hover: "#dc2626",
            theme_text: "#0f172a",
            theme_text_secondary: "#475569",
            theme_text_muted: "#64748b",
            theme_border: "#cbd5e1",
            theme_active: "#475569"
        }
    },
    {
        name: "Rose Quartz",
        preview: "linear-gradient(to right top, #f472b6 0%, #fb7185 40%, #f9a8d4 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #3f1d2e 0%, #7a1c4d 100%)",
            theme_navbar: "linear-gradient(to right top, #9d174d 0%, #be185d 100%)",
            theme_background: "linear-gradient(to right top, #fff1f2 0%, #fdf2f8 55%, #fce7f3 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #fff1f2 100%)",
            theme_footer: "linear-gradient(to right top, #fbcfe8 0%, #f9a8d4 100%)",
            theme_primary: "#ec4899",
            theme_primary_hover: "#db2777",
            theme_secondary: "#fb7185",
            theme_secondary_hover: "#f43f5e",
            theme_success: "#34d399",
            theme_success_hover: "#10b981",
            theme_info: "#60a5fa",
            theme_info_hover: "#3b82f6",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#ef4444",
            theme_danger_hover: "#dc2626",
            theme_text: "#4c1d95",
            theme_text_secondary: "#7c2d12",
            theme_text_muted: "#9d174d",
            theme_border: "#f9a8d4",
            theme_active: "#ec4899"
        }
    },
    {
        name: "Forest Drift",
        preview: "linear-gradient(to right top, #15803d 0%, #22c55e 40%, #84cc16 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #052e16 0%, #14532d 100%)",
            theme_navbar: "linear-gradient(to right top, #166534 0%, #16a34a 100%)",
            theme_background: "linear-gradient(to right top, #f0fdf4 0%, #dcfce7 50%, #bbf7d0 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #f0fdf4 100%)",
            theme_footer: "linear-gradient(to right top, #bbf7d0 0%, #86efac 100%)",
            theme_primary: "#16a34a",
            theme_primary_hover: "#15803d",
            theme_secondary: "#22c55e",
            theme_secondary_hover: "#16a34a",
            theme_success: "#4ade80",
            theme_success_hover: "#22c55e",
            theme_info: "#38bdf8",
            theme_info_hover: "#0ea5e9",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#14532d",
            theme_text_secondary: "#166534",
            theme_text_muted: "#4d7c0f",
            theme_border: "#86efac",
            theme_active: "#16a34a"
        }
    },
    {
        name: "Signal Tech",
        preview: "linear-gradient(to right top, #111827 0%, #2563eb 40%, #06b6d4 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #020617 0%, #0f172a 100%)",
            theme_navbar: "linear-gradient(to right top, #0f172a 0%, #2563eb 100%)",
            theme_background: "linear-gradient(to right top, #f8fafc 0%, #e0f2fe 45%, #dbeafe 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #eff6ff 100%)",
            theme_footer: "linear-gradient(to right top, #dbeafe 0%, #cffafe 100%)",
            theme_primary: "#2563eb",
            theme_primary_hover: "#1d4ed8",
            theme_secondary: "#06b6d4",
            theme_secondary_hover: "#0891b2",
            theme_success: "#22c55e",
            theme_success_hover: "#16a34a",
            theme_info: "#38bdf8",
            theme_info_hover: "#0ea5e9",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#0f172a",
            theme_text_secondary: "#334155",
            theme_text_muted: "#64748b",
            theme_border: "#bfdbfe",
            theme_active: "#2563eb"
        }
    },
    {
        name: "Lunar Mist",
        preview: "linear-gradient(to right top, #1e293b 0%, #6d28d9 42%, #a78bfa 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #0f172a 0%, #1e293b 100%)",
            theme_navbar: "linear-gradient(to right top, #312e81 0%, #7c3aed 100%)",
            theme_background: "linear-gradient(to right top, #f8fafc 0%, #eef2ff 50%, #e0e7ff 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #f8fafc 100%)",
            theme_footer: "linear-gradient(to right top, #e0e7ff 0%, #c4b5fd 100%)",
            theme_primary: "#7c3aed",
            theme_primary_hover: "#6d28d9",
            theme_secondary: "#a78bfa",
            theme_secondary_hover: "#8b5cf6",
            theme_success: "#34d399",
            theme_success_hover: "#10b981",
            theme_info: "#60a5fa",
            theme_info_hover: "#3b82f6",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#1f2937",
            theme_text_secondary: "#4b5563",
            theme_text_muted: "#6b7280",
            theme_border: "#c4b5fd",
            theme_active: "#7c3aed"
        }
    },
    {
        name: "Peach Bloom",
        preview: "linear-gradient(to right top, #fdba74 0%, #fb7185 42%, #f472b6 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #431407 0%, #9a3d2a 100%)",
            theme_navbar: "linear-gradient(to right top, #9a3d2a 0%, #d946ef 100%)",
            theme_background: "linear-gradient(to right top, #fff7ed 0%, #ffe4e6 55%, #fdf2f8 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #fff7ed 100%)",
            theme_footer: "linear-gradient(to right top, #fed7aa 0%, #fbcfe8 100%)",
            theme_primary: "#f97316",
            theme_primary_hover: "#ea580c",
            theme_secondary: "#f472b6",
            theme_secondary_hover: "#ec4899",
            theme_success: "#34d399",
            theme_success_hover: "#10b981",
            theme_info: "#f59e0b",
            theme_info_hover: "#d97706",
            theme_warning: "#fb7185",
            theme_warning_hover: "#f43f5e",
            theme_danger: "#ef4444",
            theme_danger_hover: "#dc2626",
            theme_text: "#4b1d1d",
            theme_text_secondary: "#7c2d12",
            theme_text_muted: "#9a3d2a",
            theme_border: "#fdba74",
            theme_active: "#fb7185"
        }
    },
    {
        name: "Midnight Bloom",
        preview: "linear-gradient(to right top, #020617 0%, #312e81 45%, #c084fc 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #020617 0%, #111827 100%)",
            theme_navbar: "linear-gradient(to right top, #1e1b4b 0%, #4f46e5 100%)",
            theme_background: "linear-gradient(to right top, #0f172a 0%, #1e1b4b 52%, #312e81 100%)",
            theme_content: "linear-gradient(to right top, #111827 0%, #1f2937 100%)",
            theme_footer: "linear-gradient(to right top, #1f2937 0%, #312e81 100%)",
            theme_primary: "#8b5cf6",
            theme_primary_hover: "#7c3aed",
            theme_secondary: "#c084fc",
            theme_secondary_hover: "#a855f7",
            theme_success: "#34d399",
            theme_success_hover: "#10b981",
            theme_info: "#60a5fa",
            theme_info_hover: "#3b82f6",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#e2e8f0",
            theme_text_secondary: "#cbd5e1",
            theme_text_muted: "#a5b4fc",
            theme_border: "#4c1d95",
            theme_active: "#c084fc"
        }
    },
    {
        name: "Mint Air",
        preview: "linear-gradient(to right top, #bbf7d0 0%, #22c55e 35%, #2dd4bf 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #052e16 0%, #166534 100%)",
            theme_navbar: "linear-gradient(to right top, #14532d 0%, #14b8a6 100%)",
            theme_background: "linear-gradient(to right top, #ecfdf5 0%, #d1fae5 48%, #cffafe 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #f0fdfa 100%)",
            theme_footer: "linear-gradient(to right top, #bbf7d0 0%, #a7f3d0 100%)",
            theme_primary: "#22c55e",
            theme_primary_hover: "#16a34a",
            theme_secondary: "#2dd4bf",
            theme_secondary_hover: "#14b8a6",
            theme_success: "#4ade80",
            theme_success_hover: "#22c55e",
            theme_info: "#14b8a6",
            theme_info_hover: "#0f766e",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#14532d",
            theme_text_secondary: "#166534",
            theme_text_muted: "#4d7c0f",
            theme_border: "#99f6e4",
            theme_active: "#22c55e"
        }
    },
    {
        name: "Electric Sky",
        preview: "linear-gradient(to right top, #38bdf8 0%, #3b82f6 35%, #6366f1 100%)",
        colors: {
            theme_sidebar: "linear-gradient(to right top, #082f49 0%, #1d4ed8 100%)",
            theme_navbar: "linear-gradient(to right top, #0f172a 0%, #2563eb 100%)",
            theme_background: "linear-gradient(to right top, #f0f9ff 0%, #dbeafe 50%, #e0e7ff 100%)",
            theme_content: "linear-gradient(to right top, #ffffff 0%, #eff6ff 100%)",
            theme_footer: "linear-gradient(to right top, #dbeafe 0%, #c7d2fe 100%)",
            theme_primary: "#3b82f6",
            theme_primary_hover: "#2563eb",
            theme_secondary: "#6366f1",
            theme_secondary_hover: "#4f46e5",
            theme_success: "#22c55e",
            theme_success_hover: "#16a34a",
            theme_info: "#38bdf8",
            theme_info_hover: "#0ea5e9",
            theme_warning: "#fbbf24",
            theme_warning_hover: "#f59e0b",
            theme_danger: "#f87171",
            theme_danger_hover: "#ef4444",
            theme_text: "#0f172a",
            theme_text_secondary: "#334155",
            theme_text_muted: "#475569",
            theme_border: "#bfdbfe",
            theme_active: "#60a5fa"
        }
    }
];

const THEME_MAPPING = {
    theme_sidebar: '--sidebar',
    theme_navbar: '--navbar',
    theme_background: '--bg-body',
    theme_content: '--bg-content',
    theme_footer: '--footer',
    theme_primary: '--primary',
    theme_primary_hover: '--primary-hover',
    theme_secondary: '--secondary',
    theme_secondary_hover: '--secondary-hover',
    theme_success: '--success',
    theme_success_hover: '--success-hover',
    theme_info: '--info',
    theme_info_hover: '--info-hover',
    theme_warning: '--warning',
    theme_warning_hover: '--warning-hover',
    theme_danger: '--danger',
    theme_danger_hover: '--danger-hover',
    theme_text: '--text',
    theme_text_secondary: '--text-secondary',
    theme_text_muted: '--text-muted',
    theme_border: '--border',
    theme_active: '--active',
    theme_navbar_height: '--navbar-height',
    theme_sidebar_width: '--sidebar-width',
    theme_sidebar_width_hover: '--sidebar-width-hover',
    theme_radius: '--radius'
};

const toHex = (str) => {
    if (!str) return "#000000";
    if (str.startsWith('#')) {
        if (str.length === 4) return '#' + str[1]+str[1]+str[2]+str[2]+str[3]+str[3];
        return str.substring(0, 7);
    }
    const match = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
        return "#" + match.slice(1, 4).map(x => parseInt(x).toString(16).padStart(2, '0')).join('');
    }
    return "#000000";
};

export default function Settings() {
    const { confirm, confirmDialog } = useConfirmDialog();
    const session = useSession();
    const storeName = session?.store?.name || "NAMA TOKO";
    const [backups, setBackups] = useState(() => ({ order: getOrderBackupState(), payment: getPaymentBackupState() }));
    const backupDirectory = backups.payment?.directory || backups.order?.directory;
    useEffect(() => {
        const update = () => setBackups({ order: getOrderBackupState(), payment: getPaymentBackupState() });
        update();
        return subscribeOrderBackup(update);
    }, [session]);

    const [settings, setSettings] = useState({});
    const [defaultColors, setDefaultColors] = useState({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [alertConfig, setAlertConfig] = useState({ show: false, type: "error", message: "" });
    const fileInputRef = useRef(null);
    const hasInitialSettingsLoaded = useRef(false);

    const saveSettingsNow = useCallback(async (payload, showSuccess = false) => {
        if (!window.electron || !window.electron.saveSettings) {
            return false;
        }

        try {
            const res = await window.electron.saveSettings(payload);
            if (!res || !res.success) {
                setAlertConfig({ show: true, type: "error", message: res?.message || "Gagal menyimpan pengaturan." });
                return false;
            }

            if (showSuccess) {
                setAlertConfig({ show: true, type: "success", message: "Pengaturan berhasil disimpan. Restart aplikasi untuk menerapkan perubahan." });
            }

            return true;
        } catch (err) {
            setAlertConfig({ show: true, type: "error", message: "Terjadi kesalahan saat menyimpan." });
            return false;
        }
    }, []);

    const loadSettings = useCallback(async () => {
        setLoading(true);
        try {
            const data = await window.electron.getSettings();
            setSettings({ ...(data || {}), ...notificationPreferences(data || {}) });
        } catch (err) {
            setAlertConfig({ show: true, type: "error", message: "Gagal memuat pengaturan." });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const computedStyles = getComputedStyle(document.documentElement);
        const defaults = {};

        Object.keys(THEME_MAPPING).forEach(key => {
            let val = computedStyles.getPropertyValue(THEME_MAPPING[key]).trim();
            if (val) {
                defaults[key] = val;
            } else {
                if (key === 'theme_navbar_height') defaults[key] = '60px';
                else if (key === 'theme_sidebar_width') defaults[key] = '80px';
                else if (key === 'theme_sidebar_width_hover') defaults[key] = '250px';
                else if (key === 'theme_radius') defaults[key] = '8px';
                else defaults[key] = "#000000";
            }
        });

        setDefaultColors(defaults);
        loadSettings();
    }, [loadSettings]);

    useEffect(() => {
        if (!loading) {
            applyTheme(settings);
        }
    }, [settings, loading]);

    const handlePilihPath = async (key) => {
        try {
            const folderPath = await window.electron.pilihFolder();
            if (!folderPath) return;
            setSettings(prev => ({ ...prev, [key]: folderPath }));
        } catch (err) {
            setAlertConfig({ show: true, type: "error", message: "Gagal membuka dialog folder." });
        }
    };

    const handleInputChange = (key, value) => {
        const nextSettings = { ...settings, [key]: value };
        setSettings(nextSettings);
        applyTheme(nextSettings);
    };

    const handleResetField = (key) => {
        const nextSettings = { ...settings, [key]: "" };
        setSettings(nextSettings);
        applyTheme(nextSettings);
    };

    const handleApplyPreset = (preset) => {
        const nextSettings = { ...settings, ...preset.colors };
        setSettings(nextSettings);
        applyTheme(nextSettings);
        setAlertConfig({ show: true, type: "success", message: `Tema "${preset.name}" berhasil diterapkan.` });
    };

    const handleResetAllColors = () => {
        const next = { ...settings };
        ALL_COLOR_KEYS.forEach(key => {
            next[key] = "";
        });
        setSettings(next);
        applyTheme(next);
        setAlertConfig({ show: true, type: "success", message: "Semua warna berhasil direset ke bawaan." });
    };

    const handleRestart = async () => {
        try {
            if (window.electron && window.electron.restartApp) {
                await window.electron.restartApp();
            } else {
                setAlertConfig({ show: true, type: "error", message: "Fungsi restartApp belum ditambahkan di preload.js/main.js" });
            }
        } catch (err) {
            setAlertConfig({ show: true, type: "error", message: "Gagal melakukan restart." });
        }
    };

    const handleClearCache = async () => {
        const accepted = await confirm({
            title: "Bersihkan Cache",
            message: "Yakin ingin membersihkan semua cache?\n\nSemua data yang tersimpan sementara (produk, kategori, pengguna, mesin, statistik, dll) akan dihapus dan diambil ulang dari server saat dibutuhkan.",
            confirmText: "Bersihkan Cache",
        });
        if (!accepted) return;

        const result = clearAllCache();
        if (result.success) {
            setAlertConfig({
                show: true,
                type: "success",
                message: `Cache berhasil dibersihkan (${result.cleared} item). Data akan dimuat ulang dari server saat dibutuhkan.`,
            });
        } else {
            setAlertConfig({ show: true, type: "error", message: "Gagal membersihkan cache." });
        }
    };

    const handleExportSettings = () => {
        try {
            const dataStr = JSON.stringify(settings, null, 2);
            const blob = new Blob([dataStr], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `mgo_settings_${new Date().getTime()}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            setAlertConfig({ show: true, type: "success", message: "Pengaturan berhasil diekspor." });
        } catch (err) {
            setAlertConfig({ show: true, type: "error", message: "Gagal mengekspor pengaturan." });
        }
    };

    const handleImportSettings = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const importedSettings = JSON.parse(event.target.result);
                setSettings({ ...importedSettings, ...notificationPreferences(importedSettings) });
                setAlertConfig({ show: true, type: "success", message: "Pengaturan berhasil diimpor. Jangan lupa klik 'Simpan Pengaturan'." });
            } catch (err) {
                setAlertConfig({ show: true, type: "error", message: "File konfigurasi tidak valid." });
            }
            e.target.value = ""; 
        };
        reader.readAsText(file);
    };

    const triggerImport = () => {
        if (fileInputRef.current) {
            fileInputRef.current.click();
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const saved = await saveSettingsNow(settings, true);
            if (saved && window.electron && window.electron.getSettings) {
                const data = await window.electron.getSettings();
                if (data) {
                    setSettings({ ...data, ...notificationPreferences(data) });
                }
            }
        } finally {
            setSaving(false);
        }
    };

    useEffect(() => {
        if (loading) return;

        if (!hasInitialSettingsLoaded.current) {
            hasInitialSettingsLoaded.current = true;
            return;
        }

        const timer = setTimeout(() => {
            saveSettingsNow(settings, false);
        }, 450);

        return () => clearTimeout(timer);
    }, [settings, loading, saveSettingsNow]);

    const renderColorItem = (key, label) => {
        const rawVal = settings[key] || defaultColors[key] || "#000000";
        const isGrad = rawVal.includes('linear-gradient');
        
        let type = 'solid';
        let c1 = toHex(rawVal);
        let c2 = '#ffffff';
        let angle = '90';

        if (isGrad) {
            type = 'gradient';
            const match = rawVal.match(/linear-gradient\(\s*(\d+)deg\s*,\s*(.*?)\s*,\s*(.*?)\s*\)/);
            if (match) {
                angle = match[1];
                c1 = toHex(match[2]);
                c2 = toHex(match[3]);
            }
        }

        const updateColor = (newType, newC1, newC2, newAngle) => {
            if (newType === 'solid') {
                handleInputChange(key, newC1);
            } else {
                handleInputChange(key, `linear-gradient(${newAngle}deg, ${newC1}, ${newC2})`);
            }
        };

        return (
            <div key={key} style={{
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                padding: "14px 16px",
                backgroundColor: "var(--bg-body)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                minHeight: "150px"
            }}>
                <label style={{ fontWeight: "600", fontSize: 13, color: "var(--text)", lineHeight: 1.4 }}>
                    {label}
                </label>

                <div style={{ display: "flex", flexDirection: "column", gap: "10px", flex: 1 }}>
                    <select
                        value={type}
                        onChange={e => updateColor(e.target.value, c1, c2, angle)}
                        style={{ padding: "8px 10px", borderRadius: "var(--radius)", background: "var(--bg-content)", color: "var(--text)", border: "1px solid var(--border)", outline: "none", width: "100%" }}
                    >
                        <option value="solid">Solid</option>
                        <option value="gradient">Gradient</option>
                    </select>

                    {type === 'gradient' && (
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "var(--bg-content)", padding: "6px 8px", borderRadius: "var(--radius)", border: "1px solid var(--border)" }}>
                            <input
                                type="number"
                                value={angle}
                                onChange={e => updateColor('gradient', c1, c2, e.target.value)}
                                style={{ width: "60px", padding: "6px", borderRadius: "var(--radius)", background: "transparent", color: "var(--text)", border: "none", outline: "none" }}
                                title="Sudut rotasi (derajat)"
                            />
                            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>deg</span>
                        </div>
                    )}

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "var(--bg-content)", padding: "4px", borderRadius: "var(--radius)", border: "1px solid var(--border)" }}>
                            <input
                                type="color"
                                value={c1}
                                onChange={e => updateColor(type, e.target.value, c2, angle)}
                                style={{ width: "32px", height: "32px", padding: 0, border: "none", borderRadius: "var(--radius)", cursor: "pointer", background: "transparent" }}
                                title="Warna 1"
                            />
                            {type === 'gradient' && (
                                <input
                                    type="color"
                                    value={c2}
                                    onChange={e => updateColor('gradient', c1, e.target.value, angle)}
                                    style={{ width: "32px", height: "32px", padding: 0, border: "none", borderRadius: "var(--radius)", cursor: "pointer", background: "transparent" }}
                                    title="Warna 2"
                                />
                            )}
                        </div>

                        <div style={{ width: "38px", height: "38px", borderRadius: "var(--radius)", border: "1px solid var(--border)", background: rawVal, boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.1)" }}></div>
                    </div>

                    <Button
                        type="button"
                        variant="danger"
                        icon={<Icon name="refresh" />}
                        onClick={() => handleResetField(key)}
                        style={{ width: "100%" }}
                    >
                        Reset
                    </Button>
                </div>
            </div>
        );
    };

    const renderColorSettingsCard = () => {
        const allColorFields = [
            ...LAYOUT_COLORS,
            ...ACCENT_COLORS,
            ...TEXT_COLORS,
            ...OTHER_COLORS,
        ];

        return (
            <div style={{
                background: "linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.02) 100%)",
                padding: "28px",
                borderRadius: "var(--radius)",
                border: "1px solid var(--border)",
                gridColumn: "1 / -1",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06)"
            }}>
                <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: "16px", marginBottom: "24px" }}>
                    <h3 style={{ color: "var(--text)", margin: 0, fontSize: "18px" }}>Warna Aplikasi</h3>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                            {COLOR_PRESETS.map((preset) => (
                                <button
                                    key={preset.name}
                                    type="button"
                                    onClick={() => handleApplyPreset(preset)}
                                    style={{
                                        border: "1px solid rgba(255,255,255,0.18)",
                                        borderRadius: "var(--radius)",
                                        background: preset.preview,
                                        color: "#fff",
                                        padding: "10px 14px",
                                        fontWeight: 700,
                                        fontSize: "12px",
                                        cursor: "pointer",
                                        boxShadow: "0 8px 20px rgba(15, 23, 42, 0.18)",
                                        minWidth: "130px",
                                        textShadow: "0 1px 3px rgba(0,0,0,0.35)"
                                    }}
                                >
                                    {preset.name}
                                </button>
                            ))}
                        </div>

                        <Button
                            type="button"
                            variant="danger"
                            icon={<Icon name="refresh" />}
                            onClick={handleResetAllColors}
                        >
                            Reset All Color
                        </Button>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px" }}>
                        {allColorFields.map(({ key, label }) => renderColorItem(key, label))}
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div style={{ display: "flex", flexDirection: "column", height: "100%", overflowY: "auto" }}>
            {alertConfig.show && (
                <Alert
                    type={alertConfig.type}
                    message={alertConfig.message}
                    onClose={() => setAlertConfig({ ...alertConfig, show: false, message: "" })}
                />
            )}

            <Header
                title="Pengaturan"
                subtitle="Konfigurasi sistem, path folder, dan personalisasi tampilan aplikasi."
            />


            {canBackupOrders(session) && (
                <div style={{ background: "var(--bg-content)", padding: "28px", marginBottom: "32px", border: "1px solid var(--border)", borderRadius: "var(--radius)" }}>
                    <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: "16px", marginBottom: "24px" }}>
                        <h3 style={{ margin: 0, color: "var(--text)", fontSize: "18px" }}>Backup Data</h3>
                    </div>
                    <p style={{ marginTop: 0 }}>Otomatis dari cache lokal setiap data diperbarui. File pada hari yang sama ditimpa.</p>
                    <p>Order mengikuti tanggal order hari ini. Pembayaran mengikuti tanggal bayar hari ini, termasuk nota lama.</p>
                    {[{ label: "Order", state: backups.order }, { label: "Pembayaran", state: backups.payment }].map(({ label, state }) => (
                        <p key={label} style={{ color: state?.success === false ? "var(--danger)" : "var(--text-muted)" }}>
                            <strong>{label}: </strong>{state?.message || "Menunggu cache tersedia."}
                        </p>
                    ))}
                    {backupDirectory && (
                        <>
                            <p style={{ overflowWrap: "anywhere" }}>{backupDirectory}</p>
                            <Button variant="secondary" icon={<Icon name="folder" />} onClick={async () => {
                                const result = await tauriApi.openFolder(backupDirectory);
                                if (!result?.success) setAlertConfig({ show: true, type: "error", message: result?.message || "Folder backup tidak dapat dibuka." });
                            }}>Buka Folder Backup</Button>
                        </>
                    )}
                </div>
            )}

            {loading ? (
                <div style={{ color: "var(--secondary)", textAlign: "center", padding: "40px" }}>
                    Memuat pengaturan...
                </div>
            ) : (
                <Form id="formSettings" onSubmit={handleSubmit}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
                    <div style={{ background: 'var(--bg-content)', padding: 28, borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
                        <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: "16px", marginBottom: "24px" }}>
                            <h3 style={{ margin: 0, color: 'var(--text)', fontSize: "18px" }}>Notifikasi</h3>
                        </div>
                        {[
                            ['notifications_enabled', 'Tampilkan notifikasi popup'],
                            ['notifications_persistent', 'Tetap tampil sampai tombol Tutup ditekan']
                        ].map(([key, label]) => (
                            <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, color: 'var(--text)', cursor: 'pointer' }}>
                                <input type="checkbox" checked={settings[key] !== false}
                                    disabled={key === 'notifications_persistent' && settings.notifications_enabled === false}
                                    onChange={event => handleInputChange(key, event.target.checked)} style={{ width: 18, height: 18 }} />
                                {label}
                            </label>
                        ))}
                        <small style={{ color: 'var(--text-muted)' }}>Berlaku untuk popup MGO dan notifikasi Windows. Daftar pada lonceng tetap tersedia.</small>
                    </div>

                    <div style={{ background: 'var(--bg-content)', padding: 28, borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
                        <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: "16px", marginBottom: "24px" }}>
                            <h3 style={{ margin: 0, color: 'var(--text)', fontSize: "18px" }}>Pengaturan Kuintansi</h3>
                            <p style={{ color: 'var(--text-muted)', margin: "8px 0 0" }}>Pengaturan ini berlaku untuk tampilan kuintansi, nota PDF, dan cetak struk. Kosongkan atau reset ke nilai bawaan untuk kembali ke tampilan standar.</p>
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 340px)", gap: 24, alignItems: "start" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "20px" }}>
                                <Input label="Lebar kuintansi (mm)" name="receipt_width_mm" type="number" min="58" max="120" value={settings.receipt_width_mm ?? DEFAULT_RECEIPT_PREFERENCES.receipt_width_mm} onChange={e => handleInputChange("receipt_width_mm", e.target.value)} />
                                <Input label="Padding atas/bawah (mm)" name="receipt_margin_top_bottom_mm" type="number" min="0" max="20" step="0.01" value={getReceiptMarginValue(settings, "receipt_margin_top_bottom_mm")} onChange={e => handleInputChange("receipt_margin_top_bottom_mm", e.target.value)} />
                                <Input label="Padding kiri (mm)" name="receipt_margin_left_mm" type="number" min="0" max="20" step="0.01" value={getReceiptMarginValue(settings, "receipt_margin_left_mm")} onChange={e => handleInputChange("receipt_margin_left_mm", e.target.value)} />
                                <Input label="Padding kanan (mm)" name="receipt_margin_right_mm" type="number" min="0" max="20" step="0.01" value={getReceiptMarginValue(settings, "receipt_margin_right_mm")} onChange={e => handleInputChange("receipt_margin_right_mm", e.target.value)} />
                                <Select label="Jenis font" name="receipt_font_family" value={settings.receipt_font_family ?? DEFAULT_RECEIPT_PREFERENCES.receipt_font_family} onChange={e => handleInputChange("receipt_font_family", e.target.value)} options={RECEIPT_FONT_OPTIONS} />
                                <Input label="Ukuran font utama (px)" name="receipt_font_size" type="number" min="8" max="20" value={settings.receipt_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_font_size} onChange={e => handleInputChange("receipt_font_size", e.target.value)} />
                                <Input label="Jarak baris" name="receipt_line_height" type="number" min="1" max="2" step="0.1" value={settings.receipt_line_height ?? DEFAULT_RECEIPT_PREFERENCES.receipt_line_height} onChange={e => handleInputChange("receipt_line_height", e.target.value)} />
                                <Input label="Tinggi logo (px)" name="receipt_logo_height_px" type="number" min="10" max="80" value={settings.receipt_logo_height_px ?? DEFAULT_RECEIPT_PREFERENCES.receipt_logo_height_px} onChange={e => handleInputChange("receipt_logo_height_px", e.target.value)} />
                                <Select label="Font nama toko" name="receipt_store_name_font" value={settings.receipt_store_name_font ?? DEFAULT_RECEIPT_PREFERENCES.receipt_store_name_font} onChange={e => handleInputChange("receipt_store_name_font", e.target.value)} options={RECEIPT_STORE_FONT_OPTIONS} />
                                <Input label="Ukuran nama toko (px)" name="receipt_store_name_font_size" type="number" min="10" max="30" value={settings.receipt_store_name_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_store_name_font_size} onChange={e => handleInputChange("receipt_store_name_font_size", e.target.value)} />
                                <Input label="Ukuran info toko (px)" name="receipt_store_info_font_size" type="number" min="8" max="16" value={settings.receipt_store_info_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_store_info_font_size} onChange={e => handleInputChange("receipt_store_info_font_size", e.target.value)} />
                                <Input label="Ukuran nomor telepon (px)" name="receipt_store_phone_font_size" type="number" min="8" max="16" value={settings.receipt_store_phone_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_store_phone_font_size} onChange={e => handleInputChange("receipt_store_phone_font_size", e.target.value)} />
                                <Input label="Ukuran detail nota (px)" name="receipt_details_font_size" type="number" min="8" max="20" value={settings.receipt_details_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_details_font_size} onChange={e => handleInputChange("receipt_details_font_size", e.target.value)} />
                                <Input label="Ukuran status lunas (px)" name="receipt_status_font_size" type="number" min="8" max="20" value={settings.receipt_status_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_status_font_size} onChange={e => handleInputChange("receipt_status_font_size", e.target.value)} />
                                <Input label="Ukuran daftar item (px)" name="receipt_item_font_size" type="number" min="8" max="20" value={settings.receipt_item_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_item_font_size} onChange={e => handleInputChange("receipt_item_font_size", e.target.value)} />
                                <Input label="Ukuran ringkasan pembayaran (px)" name="receipt_payment_font_size" type="number" min="8" max="20" value={settings.receipt_payment_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_payment_font_size} onChange={e => handleInputChange("receipt_payment_font_size", e.target.value)} />
                                <Input label="Ukuran catatan/footer (px)" name="receipt_footer_font_size" type="number" min="6" max="16" value={settings.receipt_footer_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_footer_font_size} onChange={e => handleInputChange("receipt_footer_font_size", e.target.value)} />
                                <Input label="Ukuran tanda tangan (px)" name="receipt_signature_font_size" type="number" min="8" max="16" value={settings.receipt_signature_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_signature_font_size} onChange={e => handleInputChange("receipt_signature_font_size", e.target.value)} />
                                <Button type="button" variant="secondary" icon={<Icon name="refresh" />} style={{ alignSelf: "end" }} onClick={() => setSettings(prev => ({ ...prev, ...DEFAULT_RECEIPT_PREFERENCES }))}>
                                    Kembalikan Kuintansi ke Default
                                </Button>
                            </div>
                            <div style={{ position: "sticky", top: 16, alignSelf: "start" }}>
                                <div style={{ color: "var(--text)", fontWeight: 600, marginBottom: 12 }}>Preview Kuintansi</div>
                                <div style={{ display: "flex", justifyContent: "center", padding: 16, borderRadius: "var(--radius)", border: "1px dashed var(--border)", background: "var(--bg-background)", maxHeight: "620px", overflow: "auto" }}>
                                <div
                                    style={{
                                        width: `${settings.receipt_width_mm ?? DEFAULT_RECEIPT_PREFERENCES.receipt_width_mm}mm`,
                                        maxWidth: "100%",
                                        boxSizing: "border-box",
                                        padding: `${getReceiptMarginValue(settings, "receipt_margin_top_bottom_mm")}mm ${getReceiptMarginValue(settings, "receipt_margin_right_mm")}mm ${getReceiptMarginValue(settings, "receipt_margin_top_bottom_mm")}mm ${getReceiptMarginValue(settings, "receipt_margin_left_mm")}mm`,
                                        background: "#fff",
                                        color: "#000",
                                        fontFamily: getReceiptFontStack(settings.receipt_font_family ?? DEFAULT_RECEIPT_PREFERENCES.receipt_font_family),
                                        fontSize: `${settings.receipt_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_font_size}px`,
                                        lineHeight: settings.receipt_line_height ?? DEFAULT_RECEIPT_PREFERENCES.receipt_line_height,
                                        boxShadow: "0 4px 16px rgba(0,0,0,.18)"
                                    }}
                                >
                                    <div style={{ textAlign: "center" }}>
                                        <div
                                            style={{
                                                height: `${settings.receipt_logo_height_px ?? DEFAULT_RECEIPT_PREFERENCES.receipt_logo_height_px}px`,
                                                width: 70,
                                                margin: "0 auto 4px",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                background: "#eef2f7",
                                                color: "#64748b",
                                                fontSize: 9
                                            }}
                                        >
                                            LOGO
                                        </div>
                                        <strong style={{ fontFamily: getReceiptFontStack(settings.receipt_store_name_font ?? DEFAULT_RECEIPT_PREFERENCES.receipt_store_name_font), fontSize: `${settings.receipt_store_name_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_store_name_font_size}px` }}>{titleCase("MGO STORE")}</strong>
                                    </div>
                                    <div style={{ width: "100%", margin: "4px auto 0", textAlign: "center", fontSize: `${settings.receipt_store_info_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_store_info_font_size}px` }}>
                                        <div>Spanduk | Banner Kain | Baligho | Stiker One Way | Stiker Outdoor | Backlite | X-Banner | Roll Banner | ID Card | dll</div>
                                        <div>Jl. Garut Bandung No. 123 Kec. Jauh 12345</div>
                                        <div style={{ fontSize: `${settings.receipt_store_phone_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_store_phone_font_size}px` }}>Telp: 08123456789</div>
                                    </div>
                                    <div style={{ borderTop: "1px dashed #000", margin: "8px 0" }} />
                                    <div style={{ display: "grid", gridTemplateColumns: "80% 20%", marginBottom: 8, fontSize: `${settings.receipt_details_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_details_font_size}px` }}>
                                        <div>
                                            <div>Tanggal&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {formatTime("2026-12-31T08:30:00")}</div>
                                            <div>Kepada Yth&nbsp;: Budi Santoso</div>
                                            <div>Nota No.&nbsp;&nbsp;&nbsp;&nbsp;: INV-001</div>
                                            <div>Deadline&nbsp;&nbsp;&nbsp;&nbsp;: {formatTime("2027-01-02T17:00:00")}</div>
                                            <div>Operator&nbsp;&nbsp;&nbsp;&nbsp;: AD</div>
                                        </div>
                                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                                            <div
                                                style={{
                                                    transform: "rotate(270deg)",
                                                    fontWeight: "bold",
                                                    fontSize: `${settings.receipt_status_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_status_font_size}px`,
                                                    lineHeight: "90%",
                                                    whiteSpace: "nowrap"
                                                }}
                                            >
                                                BELUM<br />LUNAS
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ borderTop: "1px dashed #000", margin: "8px 0" }} />
                                    <div
                                        style={{
                                            display: "grid",
                                            gridTemplateColumns: "45% 20% 35%",
                                            fontSize: `${settings.receipt_item_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_item_font_size}px`
                                        }}
                                    >
                                        <span>FX250</span>
                                        <span>2x1</span>
                                        <strong style={{ textAlign: "right" }}>Rp30.000</strong>
                                    </div>
                                    <div style={{ borderBottom: "1px solid #000", marginTop: 2, paddingBottom: 4, fontSize: `${settings.receipt_item_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_item_font_size}px` }}>
                                        1 x Rp30.000
                                    </div>
                                    <div style={{ borderTop: "1px dashed #000", margin: "8px 0" }} />
                                    <div
                                        style={{
                                            textAlign: "right",
                                            fontSize: `${settings.receipt_payment_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_payment_font_size}px`
                                        }}
                                    >
                                        <strong>TOTAL: Rp30.000</strong><br />
                                        Uang Muka: Rp20.000<br />
                                        Sisa: Rp10.000
                                    </div>
                                    <div
                                        style={{
                                            marginTop: 12,
                                            fontSize: `${settings.receipt_footer_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_footer_font_size}px`
                                        }}
                                    >
                                        - Periksalah kembali barang pesanan anda saat pengambilan, kami tidak menerima komplen setelah barang diambil<br />
                                        - Apabila pesanan di atas tidak diambil setelah satu bulan, kami tidak bertanggung jawab atas kehilangan/kerusakan barang tersebut
                                    </div>
                                    <div
                                        style={{
                                            display: "grid",
                                            gridTemplateColumns: "1fr 1fr",
                                            textAlign: "center",
                                            marginTop: 12,
                                            fontSize: `${settings.receipt_signature_font_size ?? DEFAULT_RECEIPT_PREFERENCES.receipt_signature_font_size}px`
                                        }}
                                    >
                                        <div>Hormat Kami</div>
                                        <div>TTD Pemesan</div>
                                        <div style={{ height: 60, display: "flex", alignItems: "end", justifyContent: "center" }}>
                                            <div style={{ borderTop: "1px solid #000", width: "70%", marginBottom: 4 }} />
                                        </div>
                                        <div style={{ height: 60, display: "flex", alignItems: "end", justifyContent: "center" }}>
                                            <div style={{ borderTop: "1px solid #000", width: "70%", marginBottom: 4 }} />
                                        </div>
                                    </div>
                                </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "32px", alignItems: "start" }}>
                        
                        <div style={{ backgroundColor: "var(--bg-content)", padding: "28px", borderRadius: "var(--radius)", border: "1px solid var(--border)", gridColumn: "1 / -1" }}>
                            <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: "16px", marginBottom: "24px" }}>
                                <h3 style={{ color: "var(--text)", margin: 0, fontSize: "18px" }}>Path Folder Produksi</h3>
                            </div>
                            
                            {isWindows && (
                                <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "20px", color: "var(--text)", fontSize: 13, cursor: "pointer" }}>
                                    <input
                                        type="checkbox"
                                        checked={settings.change_folder_icon_on_process === true}
                                        onChange={(e) => handleInputChange("change_folder_icon_on_process", e.target.checked)}
                                        style={{ width: 18, height: 18 }}
                                    />
                                    Ubah ikon folder secara default saat proses order
                                </label>
                            )}

                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
                                {PATH_FIELDS.map(({ key, label }) => (
                                    <div key={key} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                                        <label style={{ fontWeight: "600", fontSize: 13, color: "var(--text-secondary)" }}>
                                            {label}
                                        </label>
                                        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                                            <div style={{ flex: "1 1 180px" }}>
                                                <Input
                                                    name={key}
                                                    value={settings[key] || ""}
                                                    onChange={(e) => handleInputChange(key, e.target.value)}
                                                    placeholder="Belum diatur..."
                                                    margin="0"
                                                />
                                            </div>
                                            <div style={{ display: "flex", gap: "8px" }}>
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    icon={<Icon name="folder" />}
                                                    onClick={() => handlePilihPath(key)}
                                                >
                                                    Pilih
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="danger"
                                                    icon={<Icon name="refresh" />}
                                                    onClick={() => handleResetField(key)}
                                                >
                                                    Reset
                                                </Button>
                                            </div>
                                        </div>
                                        <Select
                                            label="Format folder bulan"
                                            value={getProductionFolderOptions(settings, key).monthFormat}
                                            onChange={(e) => handleInputChange(`${key}_month_format`, e.target.value)}
                                            options={[
                                                { value: "number_name", label: "Angka dan nama — 10 Oktober (default)" },
                                                { value: "number", label: "Angka saja — 10" },
                                                { value: "name", label: "Nama saja — Oktober" },
                                            ]}
                                        />
                                        <label style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--text)", fontSize: 13 }}>
                                            <input
                                                type="checkbox"
                                                checked={getProductionFolderOptions(settings, key).separateByProduct}
                                                onChange={(e) => handleInputChange(`${key}_separate_by_product`, e.target.checked)}
                                            />
                                            Pisahkan per produk
                                        </label>
                                        <label style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--text)", fontSize: 13 }}>
                                            <input
                                                type="checkbox"
                                                checked={getProductionFolderOptions(settings, key).addStoreName}
                                                onChange={(e) => handleInputChange(`${key}_add_store_name`, e.target.checked)}
                                            />
                                            Tambahkan nama toko
                                        </label>
                                        <div style={{ padding: "10px", border: "1px solid var(--border)", borderRadius: "var(--radius)", color: "var(--text-secondary)", fontSize: 12, overflowWrap: "anywhere" }}>
                                            <strong>Preview folder produksi</strong>
                                            <div>{buildProductionPathPreview(settings[key], getProductionFolderOptions(settings, key), "2026-10-26", "PRINTPRESS", storeName)}</div>
                                            <small>Contoh tanggal 26 Oktober 2026, produk PRINTPRESS. Folder nota dibuat di dalamnya.</small>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div style={{ backgroundColor: "var(--bg-content)", padding: "28px", borderRadius: "var(--radius)", border: "1px solid var(--border)", gridColumn: "1 / -1" }}>
                            <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: "16px", marginBottom: "24px" }}>
                                <h3 style={{ color: "var(--text)", margin: 0, fontSize: "18px" }}>Pengaturan Tata Letak & Tabel</h3>
                            </div>
                            
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "20px" }}>
                                <Input
                                    labelPosition="top"
                                    label="Tinggi Navbar (px/rem)"
                                    name="theme_navbar_height"
                                    value={settings.theme_navbar_height || defaultColors.theme_navbar_height || ""}
                                    onChange={(e) => handleInputChange("theme_navbar_height", e.target.value)}
                                    placeholder="Contoh: 60px"
                                />
                                <Input
                                    labelPosition="top"
                                    label="Lebar Sidebar (px/rem)"
                                    name="theme_sidebar_width"
                                    value={settings.theme_sidebar_width || defaultColors.theme_sidebar_width || ""}
                                    onChange={(e) => handleInputChange("theme_sidebar_width", e.target.value)}
                                    placeholder="Contoh: 80px"
                                />
                                <Input
                                    labelPosition="top"
                                    label="Lebar Sidebar Saat Hover (px/rem)"
                                    name="theme_sidebar_width_hover"
                                    value={settings.theme_sidebar_width_hover || defaultColors.theme_sidebar_width_hover || ""}
                                    onChange={(e) => handleInputChange("theme_sidebar_width_hover", e.target.value)}
                                    placeholder="Contoh: 250px"
                                />
                                <Input
                                    labelPosition="top"
                                    label="Lengkungan Sudut / Radius (px/rem)"
                                    name="theme_radius"
                                    value={settings.theme_radius || defaultColors.theme_radius || ""}
                                    onChange={(e) => handleInputChange("theme_radius", e.target.value)}
                                    placeholder="Contoh: 8px"
                                />
                            </div>
                        </div>

                        {renderColorSettingsCard()}
                        
                    </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "16px", marginTop: "16px", paddingBottom: "24px", flexWrap: "wrap" }}>
                        <input 
                            type="file" 
                            accept=".json" 
                            style={{ display: 'none' }} 
                            ref={fileInputRef} 
                            onChange={handleImportSettings} 
                        />
                        
                        <Button
                            type="button"
                            size="lg"
                            variant="secondary"
                            onClick={triggerImport}
                            icon={<Icon name="upload" />}
                        >
                            Import Tema
                        </Button>
                        <Button
                            type="button"
                            size="lg"
                            variant="info"
                            onClick={handleExportSettings}
                            icon={<Icon name="download" />}
                        >
                            Export Tema
                        </Button>
                        <Button
                            type="button"
                            size="lg"
                            variant="danger"
                            onClick={handleClearCache}
                            icon={<Icon name="delete" />}
                        >
                            Bersihkan Cache
                        </Button>
                        <Button
                            type="button"
                            size="lg"
                            variant="warning"
                            onClick={handleRestart}
                            icon={<Icon name="refresh" />}
                        >
                            Restart Aplikasi
                        </Button>
                        <Button
                            type="submit"
                            size="lg"
                            variant="success"
                            disabled={saving}
                            icon={<Icon name={saving ? "hourglass_empty" : "save"} />}
                        >
                            {saving ? "Menyimpan Pengaturan..." : "Simpan Pengaturan"}
                        </Button>
                    </div>
                </Form>
            )}
            {confirmDialog}
        </div>
    );
}
