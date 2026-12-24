import { useEffect, useState, useCallback, useRef } from "react";
import Splash from "../../components/Splash/Splash";
import UpdatePrompt from "../../components/UpdatePrompt/UpdatePrompt";
import { getApiMode, setApiMode } from "../../api/axios";
import { isMobile } from "../../services/platform";
import { bootSteps } from "./steps";

export default function Boot({ onComplete }) {
    const [message, setMessage] = useState("Pilih API yang ingin digunakan.");
    const [error, setError] = useState(null);
    const [updateInfo, setUpdateInfo] = useState(null);
    const [downloading, setDownloading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [installerPath, setInstallerPath] = useState(null);
    const [installing, setInstalling] = useState(false);
    const [updateError, setUpdateError] = useState("");
    const [apiMode, setSelectedApiMode] = useState(() => {
        const currentMode = getApiMode();
        if (currentMode) return currentMode;
        if (import.meta.env.PROD) {
            setApiMode("server");
            return "server";
        }
        return null;
    });

    const bootRun = useRef(0);
    const runSteps = useCallback(async (startIndex) => {
        const runId = ++bootRun.current;
        try {
            for (let i = startIndex; i < bootSteps.length; i++) {
                const step = bootSteps[i];
                setMessage(step.message);
                const result = await step.action();
                if (runId !== bootRun.current) return;

                if (step.key === "internet" && !result) {
                    setError("Tidak ada koneksi internet.");
                    return;
                }
                if (step.key === "server" && !result) {
                    setError("Server tidak dapat dihubungi.");
                    return;
                }
                if (step.key === "update" && result?.hasUpdate) {
                    setUpdateInfo({ ...result, nextStepIndex: i + 1 });
                    return;
                }
                if (step.key === "session") {
                    onComplete(Boolean(result));
                    return;
                }
            }
            onComplete(false);
        } catch (err) {
            if (runId !== bootRun.current) return;
            if (import.meta.env.DEV) console.error(err);
            const messages = {
                HOSTING_CHALLENGE: import.meta.env.DEV
                    ? "Akses MGO diblokir verifikasi keamanan hosting. Hubungi administrator hosting, lalu klik Coba Lagi."
                    : "Server sedang memverifikasi akses. Coba lagi sebentar lagi.",
                SERVER_RESPONSE_INVALID: import.meta.env.DEV
                    ? "Server mengirim respons yang tidak sesuai. Periksa alamat server atau pengaturan hosting, lalu klik Coba Lagi."
                    : "Server belum dapat dihubungi. Coba lagi sebentar lagi."
            };
            setError(err.code === "SERVER_CONNECTION_FAILED"
                ? err.message
                : messages[err.code] || "Terjadi kesalahan saat memulai aplikasi.");
        }
    }, [onComplete]);

    const initialize = useCallback(() => {
        setError(null);
        setUpdateInfo(null);
        return runSteps(0);
    }, [runSteps]);

    const handleApiModeChange = useCallback((event) => {
        const nextMode = event.target.value;
        if (nextMode === apiMode || !setApiMode(nextMode)) return;
        setSelectedApiMode(nextMode);
    }, [apiMode]);

    useEffect(() => {
        if (apiMode) initialize();
        else setMessage("Pilih API yang ingin digunakan.");
        return () => { bootRun.current++; };
    }, [apiMode, initialize]);

    const handleContinueOld = () => {
        if (updateInfo?.forceUpdate) return;
        const resumeIndex = updateInfo.nextStepIndex;
        setUpdateInfo(null);
        runSteps(resumeIndex);
    };

    const handleUpdateNowMobile = async () => {
        try {
            await window.electron.bukaLinkEksternal(updateInfo.downloadUrl);
        } catch (err) {
            setError("Gagal membuka link download.");
            return;
        }

        if (!updateInfo.forceUpdate) {
            const resumeIndex = updateInfo.nextStepIndex;
            setUpdateInfo(null);
            runSteps(resumeIndex);
        }
    };

    const handleUpdateNowDesktop = async () => {
        if (downloading) return;
        setDownloading(true);
        setUpdateError("");
        let stopListening = () => {};
        try {
            let filePath = installerPath;
            if (!filePath) {
                setProgress(0);
                stopListening = window.electron.onDownloadProgress(setProgress);
                const res = await window.electron.downloadUpdate(updateInfo.downloadUrl);
                if (!res.success || !res.filePath) throw new Error(res.message || "Gagal download update.");
                filePath = res.filePath;
                setInstallerPath(filePath);
            }
            setProgress(100);
            setInstalling(true);
            const result = await window.electron.jalankanInstaller(filePath);
            if (!result?.success) throw new Error(result?.message || "Gagal membuka installer.");
            // Keep the busy state until the native command closes MGO after launch succeeds.
        } catch (err) {
            setUpdateError(err.message || String(err) || "Gagal memperbarui aplikasi.");
            setDownloading(false);
            setInstalling(false);
        } finally {
            stopListening();
        }
    };

    const handleUpdateNow = isMobile ? handleUpdateNowMobile : handleUpdateNowDesktop;

    if (updateInfo) {
        return (
            <UpdatePrompt
                latestVersion={updateInfo.latestVersion}
                downloading={downloading}
                progress={progress}
                installing={installing}
                error={updateError}
                installerReady={!!installerPath}
                onDownloadAgain={() => { setInstallerPath(null); setProgress(0); setUpdateError(""); }}
                mandatory={updateInfo.forceUpdate}
                releaseNotes={updateInfo.releaseNotes}
                onContinueOld={handleContinueOld}
                onUpdateNow={handleUpdateNow}
                showProgress={!isMobile}
            />
        );
    }

    return (
        <Splash
            message={error ?? message}
            error={!!error}
            onRetry={initialize}
            apiMode={apiMode}
            onApiModeChange={import.meta.env.DEV ? handleApiModeChange : undefined}
            waitingForApi={!apiMode}
        />
    );
}
