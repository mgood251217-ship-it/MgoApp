import "./Splash.css";
import logo from "/logo.png";
import config from "../../services/config";
import Select from "../Select/Select";

export default function Splash({
    message = "Initializing application...",
    error = false,
    onRetry,
    apiMode,
    onApiModeChange,
    waitingForApi = false,
}) {
    const version = config?.version || '1.0.0';
    return (
        <div className="splash">
            <div className="splash-container">
                <img
                    src={logo}
                    alt="MGO"
                    className="splash-logo"
                />

                <h1 className="splash-title">
                    MGO Desktop
                </h1>

                <p className={error ? "splash-message splash-message-error" : "splash-message"}>
                    {message}
                </p>

                {onApiModeChange && (
                    <div className="splash-api-selector">
                        <Select
                            label="API yang digunakan"
                            name="api_mode"
                            value={apiMode}
                            onChange={onApiModeChange}
                            options={[
                                { value: "local", label: "API lokal (localhost:5000)" },
                                { value: "server", label: "API server (api.mgood.my.id)" },
                            ]}
                            placeholder="Pilih API..."
                            margin="0"
                        />
                    </div>
                )}

                {waitingForApi ? null : error ? (
                    <button className="splash-retry-button" onClick={onRetry}>
                        Coba Lagi
                    </button>
                ) : (
                    <div className="splash-loading">
                        <div className="splash-loading-bar"></div>
                    </div>
                )}

                <span className="splash-version">
                    Version {version}
                </span>
            </div>
        </div>
    );
}
