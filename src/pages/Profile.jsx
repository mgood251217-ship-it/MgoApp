import Header from "../components/Header/Header";
import { useSession } from "../services/session";

function valueOrDash(value) {
    return value === undefined || value === null || value === "" ? "-" : value;
}

export default function Profile() {
    const session = useSession();
    const user = session?.user || {};
    const store = session?.store || {};
    const name = valueOrDash(user.name || user.username);
    const role = valueOrDash(user.role);
    const avatar = user.foto_link;
    const initials = String(name)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0]?.toUpperCase())
        .join("") || "U";

    return (
        <div style={{ width: "100%", minHeight: "100%", background: "var(--background)" }}>
            <Header
                title="Profile"
                subtitle="Informasi akun dan toko yang sedang aktif"
            />

            <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "18px",
                padding: "18px"
            }}>
                <section style={{
                    background: "var(--bg-content)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius)",
                    boxShadow: "var(--shadow)",
                    padding: "22px",
                    textAlign: "center"
                }}>
                    <div style={{
                        width: "112px",
                        height: "112px",
                        margin: "8px auto 18px",
                        border: "4px solid var(--hover)",
                        borderRadius: "50%",
                        display: "grid",
                        placeItems: "center",
                        overflow: "hidden",
                        background: "var(--primary)",
                        color: "#ffffff",
                        fontSize: "36px",
                        fontWeight: "700"
                    }}>
                        {avatar ? (
                            <img
                                src={avatar}
                                alt={`Foto profil ${name}`}
                                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                        ) : (
                            <span aria-hidden="true">{initials}</span>
                        )}
                    </div>
                    <h2 style={{ margin: "0 0 8px", color: "var(--text)", fontSize: "21px" }}>{name}</h2>
                    <span style={{
                        display: "inline-block",
                        padding: "5px 10px",
                        borderRadius: "999px",
                        background: "var(--hover)",
                        color: "var(--primary)",
                        fontSize: "12px",
                        fontWeight: "700"
                    }}>{role}</span>
                    {user.initial && (
                        <p style={{ margin: "14px 0 0", color: "var(--text-secondary)" }}>
                            Inisial: {user.initial}
                        </p>
                    )}
                </section>

                <section style={{
                    background: "var(--bg-content)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius)",
                    boxShadow: "var(--shadow)",
                    padding: "22px"
                }}>
                    <h3 style={{ margin: "0 0 18px", color: "var(--text)", fontSize: "16px" }}>Informasi Akun</h3>
                    <dl style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                        gap: "16px",
                        margin: "0"
                    }}>
                        <div>
                            <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "12px" }}>Nama</dt>
                            <dd style={{ margin: "0", color: "var(--text)", overflowWrap: "anywhere" }}>{valueOrDash(user.name)}</dd>
                        </div>
                        <div>
                            <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "12px" }}>Username</dt>
                            <dd style={{ margin: "0", color: "var(--text)", overflowWrap: "anywhere" }}>{valueOrDash(user.username)}</dd>
                        </div>
                        <div>
                            <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "12px" }}>ID Pengguna</dt>
                            <dd style={{ margin: "0", color: "var(--text)", overflowWrap: "anywhere" }}>{valueOrDash(user.user_id)}</dd>
                        </div>
                        <div>
                            <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "12px" }}>Role</dt>
                            <dd style={{ margin: "0", color: "var(--text)", overflowWrap: "anywhere" }}>{role}</dd>
                        </div>
                        {String(user.role || "").toUpperCase() === "PRODUKSI" && (
                            <div>
                                <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "12px" }}>Bagian Produksi</dt>
                                <dd style={{ margin: "0", color: "var(--text)", overflowWrap: "anywhere" }}>
                                    {Array.isArray(user.production_sections) && user.production_sections.length
                                        ? user.production_sections.join(", ")
                                        : "-"}
                                </dd>
                            </div>
                        )}
                    </dl>
                </section>

                <section style={{
                    background: "var(--bg-content)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius)",
                    boxShadow: "var(--shadow)",
                    padding: "22px"
                }}>
                    <h3 style={{ margin: "0 0 18px", color: "var(--text)", fontSize: "16px" }}>Toko Aktif</h3>
                    <dl style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                        gap: "16px",
                        margin: "0"
                    }}>
                        <div>
                            <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "12px" }}>Nama Toko</dt>
                            <dd style={{ margin: "0", color: "var(--text)", overflowWrap: "anywhere" }}>{valueOrDash(store.name)}</dd>
                        </div>
                        <div>
                            <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "12px" }}>ID Toko</dt>
                            <dd style={{ margin: "0", color: "var(--text)", overflowWrap: "anywhere" }}>{valueOrDash(store.store_id)}</dd>
                        </div>
                        <div>
                            <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "12px" }}>Alamat</dt>
                            <dd style={{ margin: "0", color: "var(--text)", overflowWrap: "anywhere" }}>{valueOrDash(store.address)}</dd>
                        </div>
                    </dl>
                </section>
            </div>
        </div>
    );
}
