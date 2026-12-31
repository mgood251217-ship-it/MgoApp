import { isLinux, isMac } from "../../services/platform";
import "./UpdatePrompt.css";
import logo from "/logo.png";

export default function UpdatePrompt({ latestVersion, downloading, progress, mandatory, releaseNotes, onContinueOld, onUpdateNow, installing = false, error, installerReady = false, onDownloadAgain }) {
    return (
        <div className="update-prompt">
            <div className="update-prompt-container">
                <img src={logo} alt="MGO" className="update-prompt-logo" />

                <h1 className="update-prompt-title">
                    {mandatory ? "Update Wajib" : "Update Tersedia"}
                </h1>

                <p className="update-prompt-message">
                    {mandatory
                        ? `Versi baru (${latestVersion}) wajib diinstall untuk melanjutkan menggunakan aplikasi.`
                        : `Versi baru (${latestVersion}) sudah tersedia. Update sekarang atau lanjutkan dengan versi yang ada?`}
                </p>

                {releaseNotes?.length > 0 && (
                    <div className="update-prompt-notes">
                        <p className="update-prompt-notes-title">Apa yang baru:</p>
                        <ul className="update-prompt-notes-list">
                            {releaseNotes.map((note, idx) => (
                                <li key={idx}>{note}</li>
                            ))}
                        </ul>
                    </div>
                )}

                {error && <p role="alert" className="update-prompt-message">{error}</p>}

                {downloading ? (
                    <div className="update-prompt-progress">
                        <div className="update-prompt-progress-track">
                            <div className="update-prompt-progress-bar" style={{ width: `${progress}%` }}></div>
                        </div>
                        <span className="update-prompt-progress-text">{installing ? (isLinux ? "Memasang update. Masukkan sandi administrator Linux saat diminta, lalu buka kembali MGO setelah selesai." : isMac ? "Membuka installer .dmg. Jika macOS meminta izin, izinkan lalu buka kembali MGO setelah selesai." : "Membuka installer. Jika Windows meminta izin administrator, izinkan untuk melanjutkan.") : `${progress}%`}</span>
                    </div>
                ) : (
                    <div className="update-prompt-actions">
                        {!mandatory && (
                            <button className="update-prompt-button-secondary" onClick={onContinueOld}>
                                Lanjutkan Versi Lama
                            </button>
                        )}
                        <button className="update-prompt-button-primary" onClick={onUpdateNow}>
                            {installerReady ? "Coba Jalankan Installer Lagi" : "Update Sekarang"}
                        </button>
                        {installerReady && onDownloadAgain && (
                            <button className="update-prompt-button-secondary" onClick={onDownloadAgain}>
                                Unduh Ulang
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
