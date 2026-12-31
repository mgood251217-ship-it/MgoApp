import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { NOTIFICATION_SETTINGS_EVENT } from '../services/notificationPreferences';

const SETTINGS_STORAGE_KEY = "mgo_settings";

const isTauriRuntime = () => Boolean(window.__TAURI_INTERNALS__);

const readBrowserSettings = () => {
    try {
        const stored = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
        return stored ? JSON.parse(stored) : {};
    } catch (error) {
        console.error("Gagal memuat pengaturan dari browser:", error);
        return {};
    }
};

const saveBrowserSettings = (newSettings) => {
    const current = readBrowserSettings();
    const data = { ...current, ...(newSettings || {}) };
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(data));
    return { success: true, data };
};

const downloadBase64File = (base64Data, fileName) => {
    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};

export const tauriApi = {
    version: () => "1.0.8",
    getTutorialVideo: (args) => invoke("get_tutorial_video", args),

    analisisFolderOrder: (folderPath) => invoke("analisis_folder_order", { folderPath }),
    buatFolderOrder: (args) => invoke("buat_folder_order", { args }),
    pindahFileKeFolder: (args) => invoke("pindah_file_ke_folder", { args }),
    renameFileOrder: (args) => invoke("rename_file_order", { args }),
    deleteFileOrder: (filePath) => invoke("delete_file_order", { filePath }),
    setIconFolderOrder: (args) => invoke("set_icon_folder_order", args),
    cekFolderOrder: (folderPath) => invoke("cek_folder_order", { folderPath }),
    cariFolderOrder: (args) => invoke("cari_folder_order", { args }),
    openFolder: (folderPath) => invoke("buka_folder", { folderPath }),

    pilihFolder: () => invoke("pilih_folder"),
    pilihFileOrder: () => invoke("pilih_file_order"),
    bukaLinkEksternal: (url) => invoke("buka_link_eksternal", { url }),

    downloadUpdate: (url) => invoke("download_update", { url }),
    jalankanInstaller: (filePath) => invoke("jalankan_installer", { filePath }),
    onDownloadProgress: (callback) => {
        let unlisten = () => {};
        listen("download-update-progress", (event) => callback(event.payload)).then((fn) => {
            unlisten = fn;
        });
        return () => unlisten();
    },

    getSettings: async () => {
        if (!isTauriRuntime()) return readBrowserSettings();
        return invoke("get_settings");
    },
    saveSettings: async (newSettings) => {
        if (!isTauriRuntime()) {
            const result = saveBrowserSettings(newSettings);
            window.dispatchEvent(new CustomEvent(NOTIFICATION_SETTINGS_EVENT, { detail: result.data }));
            return result;
        }
        const result = await invoke("save_settings", { newSettings });
        if (result?.success) window.dispatchEvent(new CustomEvent(NOTIFICATION_SETTINGS_EVENT, { detail: result.data }));
        return result;
    },
    restartApp: () => invoke("restart_app"),

    savePdfData: (args) => invoke("save_pdf_data", { args }),
    saveOrderBackup: async (args) => {
        if (!isTauriRuntime()) {
            downloadBase64File(args.base64Data, `Order_${args.date}.xlsx`);
            return { success: true, directory: "Download browser" };
        }
        return invoke("save_order_backup", { args });
    },
    savePaymentBackup: async (args) => {
        if (!isTauriRuntime()) {
            downloadBase64File(args.base64Data, `Payment_${args.date}.xlsx`);
            return { success: true, directory: "Download browser" };
        }
        return invoke("save_payment_backup", { args });
    },
    simpanTempFile: (args) => invoke("simpan_temp_file", { args }),

    simpanFile: async (blob, defaultFileName, filters = null) => {
        const path = await save({
            defaultPath: defaultFileName,
            filters: filters?.map(([name, extensions]) => ({ name, extensions })),
        });

        if (!path) {
            return { success: false, cancelled: true };
        }

        const arrayBuffer = await blob.arrayBuffer();
        await writeFile(path, new Uint8Array(arrayBuffer));

        return { success: true, filePath: path };
    },

    cetakStruk: () => invoke("print_window"),
};

if (typeof window !== "undefined") {
    window.electron = tauriApi;
}
