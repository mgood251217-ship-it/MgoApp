import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { NOTIFICATION_SETTINGS_EVENT } from '../services/notificationPreferences';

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

    getSettings: () => invoke("get_settings"),
    saveSettings: async (newSettings) => {
        const result = await invoke("save_settings", { newSettings });
        if (result?.success) window.dispatchEvent(new CustomEvent(NOTIFICATION_SETTINGS_EVENT, { detail: result.data }));
        return result;
    },
    restartApp: () => invoke("restart_app"),

    savePdfData: (args) => invoke("save_pdf_data", { args }),
    saveOrderBackup: (args) => invoke("save_order_backup", { args }),
    savePaymentBackup: (args) => invoke("save_payment_backup", { args }),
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
