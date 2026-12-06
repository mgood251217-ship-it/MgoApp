import { useState, useEffect } from "react";
import { GoogleReCaptchaProvider, useGoogleReCaptcha } from "react-google-recaptcha-v3";
import { isTauri } from "@tauri-apps/api/core";

import Input from "../../components/Input/Input";
import PasswordInput from "../../components/PasswordInput/PasswordInput";
import Button from "../../components/Button/Button";
import Alert from "../../components/Alert/Alert";
import { authStore } from "../../services/session";
import api from "../../api/axios";
import { testConnection } from "../../api/testApi";
import { isDesktop } from "../../services/platform";
import "./Login.css";

async function getRecaptchaSiteKey() {
    const response = await testConnection();
    const key = response?.data?.site_key || response?.site_key || "";

    if (!key) {
        throw new Error("reCAPTCHA site key unavailable");
    }

    return key;
}

async function login(payload) {
    const formData = new FormData();
    formData.append("username", payload.username);
    formData.append("password", payload.password);
    formData.append("g-recaptcha-response", payload["g-recaptcha-response"] ?? "");

    const { data } = await api.post("", formData, {params: {action : "login" } });
    return data;
}

function LoginInternal({ executeRecaptcha, requiresRecaptcha = true }) {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [rememberMe, setRememberMe] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");


    useEffect(() => {
        const savedUsername = localStorage.getItem("mgo_remember_username");
        const savedPassword = localStorage.getItem("mgo_remember_password");
        if (savedUsername && savedPassword) {
            setUsername(savedUsername);
            setPassword(savedPassword);
            setRememberMe(true);
        }
    }, []);

    const handleFormSubmit = (e) => {
        e.preventDefault();

        if (loading) return; 

        if (!username) {
            const userInput = document.querySelector('.login-form input[type="text"]');
            if (userInput) userInput.focus();
            return;
        }

        if (!password) {
            const passInput = document.querySelector('.login-form input[type="password"]');
            if (passInput) passInput.focus();
            return;
        }

        handleLogin();
    };

    async function handleLogin() {
        setError("");

        if (requiresRecaptcha && !executeRecaptcha) {
            setError("reCAPTCHA sedang disiapkan. Tunggu sebentar.");
            return;
        }

        try {
            setLoading(true);

            let token = "";
            if (requiresRecaptcha) {
                try {
                    token = await executeRecaptcha("login");
                } catch {
                    setError("Verifikasi reCAPTCHA gagal. Coba lagi.");
                    return;
                }
            }

            const response = await login({
                username,
                password,
                "g-recaptcha-response": token
            });

            if (!response.success) {
                setError(response.message || "Login gagal.");
                if (!rememberMe) {
                    setPassword(""); 
                }
                
                setTimeout(() => {
                    const passInput = document.querySelector('.login-form input[type="password"]');
                    if (passInput) passInput.focus();
                }, 100);
                
                return;
            }

            if (rememberMe) {
                localStorage.setItem("mgo_remember_username", username);
                localStorage.setItem("mgo_remember_password", password);
            } else {
                localStorage.removeItem("mgo_remember_username");
                localStorage.removeItem("mgo_remember_password");
            }

            if (response.data?.token && response.data?.user && response.data?.store) {
                authStore.setSession(response.data);
            } else if (!await authStore.checkSession()) {
                setError("Sesi login belum tersimpan. Coba login kembali.");
            }
        } catch (err) {
            setError(err.response?.data?.message || "Server tidak dapat dihubungi. Coba lagi.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="login-page">
            <div className="login-box">
                <div className="login-header">
                    <div className="app-title">MGO Desktop</div>
                    <div className="app-subtitle">Sign in to continue</div>
                </div>

                <form className="login-form" onSubmit={handleFormSubmit}>
                    {error && <Alert type="error" message={error} onClose={() => setError("")} />}

                    <Input
                        label="Username"
                        placeholder="Masukkan username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        disabled={loading}
                    />

                    <PasswordInput
                        label="Password"
                        placeholder="Masukkan password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={loading}
                    />

                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
                        <input
                            type="checkbox"
                            id="rememberMe"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            disabled={loading}
                            style={{ cursor: "pointer", width: "16px", height: "16px" }}
                        />
                        <label htmlFor="rememberMe" style={{ cursor: "pointer", fontSize: "14px", color: "var(--text)", userSelect: "none" }}>
                            Remember me
                        </label>
                    </div>

                    <Button
                        type="submit"
                        size="full-lg"
                        loading={loading}
                        disabled={loading}
                    >
                        Login
                    </Button>
                </form>
            </div>
        </div>
    );
}

function RecaptchaLoginForm() {
    const { executeRecaptcha } = useGoogleReCaptcha();
    return <LoginInternal executeRecaptcha={executeRecaptcha} />;
}

function LoginWithRecaptcha() {
    const [siteKey, setSiteKey] = useState("");
    const [loadingKey, setLoadingKey] = useState(true);

    useEffect(() => {
        let mounted = true;

        const fetchSiteKey = async () => {
            try {
                const key = await getRecaptchaSiteKey();

                if (mounted) {
                    setSiteKey(key);
                    setLoadingKey(false);
                }
            } catch (error) {
                if (mounted) {
                    setSiteKey("");
                    setLoadingKey(false);
                }
            }
        };

        fetchSiteKey();

        return () => {
            mounted = false;
        };
    }, []);

    if (loadingKey) {
        return (
            <div className="login-page">
                <div className="login-box">
                    <div className="login-header">
                        <div className="app-title">MGO Desktop</div>
                        <div className="app-subtitle">Loading security setup...</div>
                    </div>
                </div>
            </div>
        );
    }

    if (!siteKey) {
        return (
            <div className="login-page">
                <div className="login-box">
                    <div className="login-header">
                        <div className="app-title">MGO Desktop</div>
                        <div className="app-subtitle">Security configuration unavailable</div>
                    </div>
                    <Alert type="error" message="reCAPTCHA site key tidak tersedia dari server." />
                </div>
            </div>
        );
    }

    return (
        <GoogleReCaptchaProvider reCaptchaKey={siteKey}>
            <RecaptchaLoginForm />
        </GoogleReCaptchaProvider>
    );
}
export default function Login() {
    return isDesktop || isTauri() ? <LoginInternal requiresRecaptcha={false} /> : <LoginWithRecaptcha />;
}
