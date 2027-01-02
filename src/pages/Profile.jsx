import { useCallback, useEffect, useMemo, useState } from "react";
import Header from "../components/Header/Header";
import Table from "../components/Table/Table";
import Pagination from "../components/Pagination/Pagination";
import { useSession } from "../services/session";
import { getCachedMyPiutang, getCachedMyUnpickedOrders } from "../services/apiCache";
import { formatKeInternasional, formatRupiah, formatTime } from "../services/helpers";
import { subscribeOrderChanges } from "../services/orderEvents";

function valueOrDash(value) {
    return value === undefined || value === null || value === "" ? "-" : value;
}

export default function Profile() {
    const session = useSession();
    const user = session?.user || {};
    const store = session?.store || {};
    const userId = user.user_id;
    const [unpickedOrders, setUnpickedOrders] = useState([]);
    const [unpickedOrdersLoading, setUnpickedOrdersLoading] = useState(false);
    const [receivables, setReceivables] = useState([]);
    const [receivablesLoading, setReceivablesLoading] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const name = valueOrDash(user.name || user.username);
    const role = valueOrDash(user.role);
    const avatar = user.foto_link;
    const initials = String(name)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0]?.toUpperCase())
        .join("") || "U";

    const applyUnpickedOrders = useCallback((result) => {
            const rows = Array.isArray(result?.data) ? result.data : [];
            setUnpickedOrders(rows);
            setTotalPages(Math.max(1, Number(result?.total_pages) || 1));
    }, [userId]);

    const fetchUnpickedOrders = useCallback(async () => {
        setUnpickedOrdersLoading(true);
        try {
            const result = await getCachedMyUnpickedOrders(applyUnpickedOrders, userId, page);
            applyUnpickedOrders(result);
        } catch {
            setUnpickedOrders([]);
        } finally {
            setUnpickedOrdersLoading(false);
        }
    }, [applyUnpickedOrders, page, userId]);

    const fetchReceivables = useCallback(async () => {
        setReceivablesLoading(true);
        try {
            const result = await getCachedMyPiutang(undefined, userId, true);
            setReceivables(Array.isArray(result?.data) ? result.data : []);
        } catch {
            setReceivables([]);
        } finally {
            setReceivablesLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        fetchUnpickedOrders();
        fetchReceivables();
        const refreshAll = () => {
            fetchUnpickedOrders();
            fetchReceivables();
        };
        const unsubscribe = subscribeOrderChanges(refreshAll);
        const refreshOnFocus = () => refreshAll();
        window.addEventListener("focus", refreshOnFocus);
        window.addEventListener("online", refreshOnFocus);
        document.addEventListener("visibilitychange", refreshOnFocus);

        return () => {
            unsubscribe();
            window.removeEventListener("focus", refreshOnFocus);
            window.removeEventListener("online", refreshOnFocus);
            document.removeEventListener("visibilitychange", refreshOnFocus);
        };
    }, [fetchReceivables, fetchUnpickedOrders]);

    const unpickedOrderColumns = useMemo(() => [
        {
            key: "nomorator",
            title: "Nomorator",
            render: row => <span style={{ fontWeight: "700" }}>#{row.nomorator}</span>
        },
        {
            key: "nama",
            title: "Nama Konsumen",
            render: row => <span style={{ fontWeight: "600", color: "var(--text)" }}>{row.nama}</span>
        },
        {
            key: "nomor",
            title: "Nomor",
            render: row => row.nomor ? (
                <a
                    href={formatKeInternasional(row.nomor)}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "var(--primary)", textDecoration: "none", fontWeight: "500" }}
                >
                    {row.nomor}
                </a>
            ) : "-"
        },
        {
            key: "process",
            title: "Status Proses",
            render: row => (
                <span style={{ fontWeight: "700", color: "var(--warning)" }}>
                    {row.process || "-"}
                </span>
            )
        },
        {
            key: "date",
            title: "Tanggal",
            render: row => (
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {formatTime(row.date)}
                </span>
            )
        }
    ], []);

    const receivableColumns = useMemo(() => [
        {
            key: "nomorator",
            title: "Nomorator",
            render: row => <span style={{ fontWeight: "700" }}>#{row.nomorator}</span>
        },
        {
            key: "nama",
            title: "Nama Konsumen",
            render: row => <span style={{ fontWeight: "600", color: "var(--text)" }}>{row.nama}</span>
        },
        {
            key: "nomor",
            title: "Nomor",
            render: row => row.nomor ? (
                <a
                    href={formatKeInternasional(row.nomor)}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "var(--primary)", textDecoration: "none", fontWeight: "500" }}
                >
                    {row.nomor}
                </a>
            ) : "-"
        },
        {
            key: "hutang",
            title: "Piutang",
            render: row => (
                <span style={{ fontWeight: "700", color: "var(--danger)" }}>
                    {formatRupiah(Number(row.hutang))}
                </span>
            )
        },
        {
            key: "date",
            title: "Tanggal",
            render: row => (
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {formatTime(row.date)}
                </span>
            )
        }
    ], []);

    const totalReceivables = receivables.reduce(
        (total, row) => total + Number(row.hutang || 0),
        0
    );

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
                    background: "var(--background)",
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
                    background: "var(--background)",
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
                    background: "var(--background)",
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

            <section style={{
                margin: "0 18px 18px",
                background: "var(--bg-content)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                boxShadow: "var(--shadow)",
                padding: "22px"
            }}>
                <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "16px",
                    marginBottom: "18px"
                }}>
                    <div>
                        <h3 style={{ margin: "0 0 6px", color: "var(--text)", fontSize: "16px" }}>
                            Daftar Piutang Saya
                        </h3>
                        <p style={{ margin: "0", color: "var(--text-secondary)", fontSize: "13px" }}>
                            Piutang dari pesanan milik akun ini.
                        </p>
                    </div>
                    <div style={{ textAlign: "right" }}>
                        <div style={{ color: "var(--text-secondary)", fontSize: "12px" }}>Total Piutang</div>
                        <strong style={{ color: "var(--danger)", fontSize: "20px" }}>
                            {formatRupiah(totalReceivables)}
                        </strong>
                    </div>
                </div>

                {receivablesLoading && receivables.length === 0 ? (
                    <p style={{ margin: "0", color: "var(--text-secondary)" }}>Memuat piutang...</p>
                ) : (
                    <Table
                        id="table-profile-receivables"
                        columns={receivableColumns}
                        rows={receivables}
                        rowKey="order_id"
                        size="md"
                        showNumber
                    />
                )}
            </section>

            <section style={{
                margin: "0 18px 18px",
                background: "var(--bg-content)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                boxShadow: "var(--shadow)",
                padding: "22px"
            }}>
                <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "16px",
                    marginBottom: "18px"
                }}>
                    <div>
                        <h3 style={{ margin: "0 0 6px", color: "var(--text)", fontSize: "16px" }}>
                            Pesanan Belum Diambil
                        </h3>
                        <p style={{ margin: "0", color: "var(--text-secondary)", fontSize: "13px" }}>
                            Pesanan dalam 7 hari terakhir yang belum diambil oleh akun ini.
                        </p>
                    </div>
                    <div style={{ textAlign: "right" }}>
                        <div style={{ color: "var(--text-secondary)", fontSize: "12px" }}>Halaman</div>
                        <strong style={{ color: "var(--primary)", fontSize: "16px" }}>{page} / {totalPages}</strong>
                    </div>
                </div>

                {unpickedOrdersLoading && unpickedOrders.length === 0 ? (
                    <p style={{ margin: "0", color: "var(--text-secondary)" }}>Memuat pesanan...</p>
                ) : (
                    <Table
                        id="table-profile-unpicked-orders"
                        columns={unpickedOrderColumns}
                        rows={unpickedOrders}
                        rowKey="order_id"
                        size="md"
                        showNumber
                    />
                )}
                <div style={{ display: "flex", justifyContent: "center", marginTop: "18px" }}>
                    <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                </div>
            </section>
        </div>
    );
}
