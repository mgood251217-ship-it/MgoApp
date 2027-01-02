import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import Header from "../components/Header/Header";
import Table from "../components/Table/Table";
import Pagination from "../components/Pagination/Pagination";
import Modal from "../components/Modal/Modal";
import Input from "../components/Input/Input";
import Button from "../components/Button/Button";
import Icon from "../components/Icon/Icon";
import ImageUpload from "../components/ImageUpload/ImageUpload";
import { useSession } from "../services/session";
import { authStore } from "../services/session";
import { getCachedMyFailures, getCachedMyMaklunOut, getCachedMyPiutang, getCachedMyStatistics, getCachedMyUnpickedOrders } from "../services/apiCache";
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
    const [failures, setFailures] = useState([]);
    const [failuresLoading, setFailuresLoading] = useState(false);
    const [maklunOut, setMaklunOut] = useState([]);
    const [maklunOutLoading, setMaklunOutLoading] = useState(false);
    const [employeeStatistics, setEmployeeStatistics] = useState({
        receiver: 0,
        setting: 0,
        pickup: 0,
    });
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [editOpen, setEditOpen] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileError, setProfileError] = useState("");
    const [profileForm, setProfileForm] = useState({
        name: "",
        username: "",
        initial: "",
        password: "",
        picture: null,
        production_section: "OUTDOOR",
    });
    const name = valueOrDash(user.name || user.username);
    const role = valueOrDash(user.role);
    const avatar = user.foto_link;
    const initials = String(name)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0]?.toUpperCase())
        .join("") || "U";

    const openEditProfile = () => {
        setProfileError("");
        setProfileForm({
            name: user.name || "",
            username: user.username || "",
            initial: user.initial || "",
            password: "",
            picture: null,
            production_section: Array.isArray(user.production_sections)
                ? user.production_sections[0] || "OUTDOOR"
                : "OUTDOOR",
        });
        setEditOpen(true);
    };

    const saveProfile = async (event) => {
        event.preventDefault();
        setSavingProfile(true);
        setProfileError("");
        try {
            const payload = new FormData();
            payload.append("name", profileForm.name);
            payload.append("username", profileForm.username);
            payload.append("initial", profileForm.initial);
            payload.append("old_picture", user.foto || "");
            if (profileForm.password) payload.append("password", profileForm.password);
            if (profileForm.picture) payload.append("picture", profileForm.picture);
            if (String(user.role || "").toUpperCase() === "PRODUKSI") {
                payload.append("production_sections_present", "1");
                payload.append("production_sections", profileForm.production_section);
            }

            const { data } = await api.put("/users/me", payload, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            if (!data?.success) throw new Error(data?.message || "Gagal memperbarui profile.");
            await authStore.refreshSession();
            setEditOpen(false);
        } catch (error) {
            setProfileError(error.response?.data?.message || error.message || "Gagal memperbarui profile.");
        } finally {
            setSavingProfile(false);
        }
    };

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

    const fetchFailures = useCallback(async () => {
        setFailuresLoading(true);
        try {
            const result = await getCachedMyFailures(undefined, userId);
            setFailures(Array.isArray(result) ? result : []);
        } catch {
            setFailures([]);
        } finally {
            setFailuresLoading(false);
        }
    }, [userId]);

    const fetchMaklunOut = useCallback(async () => {
        setMaklunOutLoading(true);
        try {
            const result = await getCachedMyMaklunOut(undefined, userId, true);
            setMaklunOut(Array.isArray(result) ? result : []);
        } catch {
            setMaklunOut([]);
        } finally {
            setMaklunOutLoading(false);
        }
    }, [userId]);

    const fetchEmployeeStatistics = useCallback(async () => {
        try {
            const result = await getCachedMyStatistics(undefined, userId, true);
            setEmployeeStatistics({
                receiver: Number(result?.receiver) || 0,
                setting: Number(result?.setting) || 0,
                pickup: Number(result?.pickup) || 0,
            });
        } catch {
            setEmployeeStatistics({ receiver: 0, setting: 0, pickup: 0 });
        }
    }, [userId]);

    useEffect(() => {
        fetchUnpickedOrders();
        fetchReceivables();
        fetchFailures();
        fetchMaklunOut();
        fetchEmployeeStatistics();
        const refreshAll = () => {
            fetchUnpickedOrders();
            fetchReceivables();
            fetchFailures();
            fetchMaklunOut();
            fetchEmployeeStatistics();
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
    }, [fetchEmployeeStatistics, fetchFailures, fetchMaklunOut, fetchReceivables, fetchUnpickedOrders]);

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

    const totalOperatorLoss = failures
        .filter(row => String(row.loss_burden || "").toUpperCase() === "OPERATOR")
        .reduce((total, row) => total + Number(row.total_loss || 0), 0);

    const failureColumns = useMemo(() => [
        {
            key: "date",
            title: "Tanggal",
            render: row => (
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {row.formatted_date || formatTime(row.date)}
                </span>
            )
        },
        {
            key: "nomorator",
            title: "Nomorator",
            render: row => <span style={{ fontWeight: "700" }}>#{row.nomorator}</span>
        },
        {
            key: "customer_name",
            title: "Customer"
        },
        {
            key: "operator_name",
            title: "Operator",
            render: row => row.operator_name || "-"
        },
        {
            key: "nama_mesin",
            title: "Mesin",
            render: row => row.nama_mesin || "-"
        },
        {
            key: "judul",
            title: "Judul",
            render: row => (
                <>
                    <span style={{ fontWeight: "600" }}>{row.judul || "-"}</span>
                    {row.variant?.label && (
                        <small style={{ display: "block", fontSize: "12px", color: "var(--text-muted)" }}>
                            {row.variant.label}
                        </small>
                    )}
                </>
            )
        },
        {
            key: "size",
            title: "Ukuran",
            render: row => row.size || "-"
        },
        {
            key: "quantity",
            title: "Qty"
        },
        {
            key: "failed_price",
            title: "Harga Gagal",
            render: row => formatRupiah(Number(row.failed_price) || 0)
        },
        {
            key: "finishing_names_str",
            title: "Finishing",
            render: row => row.finishing_names_str || "-"
        },
        {
            key: "detail_gagal",
            title: "Detail Gagal",
            render: row => (
                <div
                    style={{ fontSize: "12px", lineHeight: "1.4", whiteSpace: "nowrap" }}
                    dangerouslySetInnerHTML={{ __html: row.detail_gagal || "-" }}
                />
            )
        },
        {
            key: "total_loss",
            title: "Kerugian",
            render: row => (
                <span style={{ fontWeight: "600", color: "var(--danger)" }}>
                    {formatRupiah(Number(row.total_loss) || 0)}
                </span>
            )
        },
        {
            key: "loss_burden",
            title: "Beban",
            render: row => row.loss_burden || "-"
        },
        {
            key: "info",
            title: "Keterangan",
            render: row => row.info || "-"
        }
    ], []);

    const maklunOutColumns = useMemo(() => [
        {
            key: "nomorator",
            title: "Nota",
            render: row => <span style={{ fontWeight: "700" }}>#{row.nomorator}</span>
        },
        {
            key: "customer_name",
            title: "Customer"
        },
        {
            key: "judul",
            title: "Nama",
            render: row => (
                <>
                    <span style={{ fontWeight: "600" }}>{row.judul || row.product_name || "-"}</span>
                    {row.variant?.label && (
                        <small style={{ display: "block", fontSize: "12px", color: "var(--text-muted)" }}>
                            {row.variant.label}
                        </small>
                    )}
                </>
            )
        },
        {
            key: "size",
            title: "Ukuran",
            render: row => row.size || "-"
        },
        {
            key: "quantity",
            title: "Qty"
        },
        {
            key: "finishing_names",
            title: "Finishing",
            render: row => row.finishing_names || "-"
        },
        {
            key: "harga_satuan_calc",
            title: "Satuan",
            render: row => formatRupiah(Number(row.harga_satuan_calc) || 0)
        },
        {
            key: "reasonable_price",
            title: "Harga Maklun",
            render: row => row.reasonable_price == null
                ? "-"
                : formatRupiah(Number(row.reasonable_price))
        },
        {
            key: "jumlah_harga_calc",
            title: "Jumlah",
            render: row => (
                <span style={{ fontWeight: "600", color: "var(--danger)" }}>
                    {formatRupiah(Number(row.jumlah_harga_calc) || 0)}
                </span>
            )
        },
        {
            key: "branch_name",
            title: "Ke Cabang",
            render: row => row.branch_name || "-"
        },
        {
            key: "maklun_process",
            title: "Proses",
            render: row => row.maklun_process || "-"
        },
        {
            key: "date",
            title: "Tanggal",
            render: row => (
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {formatTime(row.date)}
                </span>
            )
        },
        {
            key: "deadline",
            title: "Deadline",
            render: row => (
                <span style={{ fontSize: "12px", color: "var(--warning)", whiteSpace: "nowrap" }}>
                    {formatTime(row.deadline)}
                </span>
            )
        }
    ], []);

    return (
        <div style={{ width: "100%", minHeight: "100%", background: "var(--background)" }}>
            <Header
                title="Profile"
                subtitle="Informasi akun dan toko yang sedang aktif"
                actions={
                    <Button
                        variant="primary"
                        size="lg"
                        icon={<Icon name="edit" />}
                        onClick={openEditProfile}
                    >
                        Edit Profile
                    </Button>
                }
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
                background: "var(--background)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                boxShadow: "var(--shadow)",
                padding: "22px"
            }}>
                <h3 style={{ margin: "0 0 18px", color: "var(--text)", fontSize: "16px" }}>
                    Statistik Saya Bulan Ini
                </h3>
                <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: "12px"
                }}>
                    {[
                        { label: "Penerimaan Order", value: employeeStatistics.receiver, unit: "Kali" },
                        { label: "Durasi Setting", value: employeeStatistics.setting, unit: "Menit" },
                        { label: "Pengambilan Barang", value: employeeStatistics.pickup, unit: "Kali" },
                    ].map(item => (
                        <div key={item.label} style={{
                            padding: "16px",
                            border: "1px solid var(--border)",
                            borderRadius: "var(--radius)",
                            background: "var(--background)"
                        }}>
                            <div style={{ color: "var(--text-secondary)", fontSize: "12px", marginBottom: "6px" }}>
                                {item.label}
                            </div>
                            <strong style={{ color: "var(--primary)", fontSize: "20px" }}>
                                {item.value.toLocaleString("id-ID")} {item.unit}
                            </strong>
                        </div>
                    ))}
                </div>
            </section>

            <section style={{
                margin: "0 18px 18px",
                background: "var(--background)",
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
                background: "var(--background)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                boxShadow: "var(--shadow)",
                padding: "22px",
                minWidth: 0
            }}>
                    <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "16px",
                        marginBottom: "18px"
                    }}>
                        <div>
                            <h3 style={{ margin: "0 0 6px", color: "var(--text)", fontSize: "16px" }}>
                                Kegagalan Saya Bulan Ini
                            </h3>
                            <p style={{ margin: "0", color: "var(--text-secondary)", fontSize: "13px" }}>
                                Daftar kegagalan milik akun ini pada bulan berjalan.
                            </p>
                        </div>
                        <div style={{ textAlign: "right", flexShrink: 0 }}>
                            <div style={{ color: "var(--text-secondary)", fontSize: "12px" }}>
                                Total Kerugian
                            </div>
                            <strong style={{ color: "var(--danger)", fontSize: "20px" }}>
                                {formatRupiah(totalOperatorLoss)}
                            </strong>
                        </div>
                    </div>
                    {failuresLoading && failures.length === 0 ? (
                        <p style={{ margin: "0", color: "var(--text-secondary)" }}>Memuat kegagalan...</p>
                    ) : (
                        <Table
                            id="table-profile-failures"
                            columns={failureColumns}
                            rows={failures}
                            rowKey="failure_id"
                            size="sm"
                            showNumber
                        />
                    )}
            </section>

            <section style={{
                margin: "0 18px 18px",
                background: "var(--background)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                boxShadow: "var(--shadow)",
                padding: "22px",
                minWidth: 0
            }}>
                    <div style={{ marginBottom: "18px" }}>
                        <h3 style={{ margin: "0 0 6px", color: "var(--text)", fontSize: "16px" }}>
                            Maklun Keluar Saya Bulan Ini
                        </h3>
                        <p style={{ margin: "0", color: "var(--text-secondary)", fontSize: "13px" }}>
                            Pesanan maklun keluar milik akun ini pada bulan berjalan.
                        </p>
                    </div>
                    {maklunOutLoading && maklunOut.length === 0 ? (
                        <p style={{ margin: "0", color: "var(--text-secondary)" }}>Memuat maklun keluar...</p>
                    ) : (
                        <Table
                            id="table-profile-maklun-out"
                            columns={maklunOutColumns}
                            rows={maklunOut}
                            rowKey="order_item_id"
                            size="sm"
                            showNumber
                        />
                    )}
            </section>

            <section style={{
                margin: "0 18px 18px",
                background: "var(--background)",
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

            <Modal open={editOpen} title="Edit Profile" size="sm" onClose={() => setEditOpen(false)}>
                <form onSubmit={saveProfile}>
                    <Input
                        label="Nama"
                        name="name"
                        value={profileForm.name}
                        onChange={event => setProfileForm(current => ({ ...current, name: event.target.value }))}
                        required
                    />
                    <Input
                        label="Username"
                        name="username"
                        value={profileForm.username}
                        onChange={event => setProfileForm(current => ({ ...current, username: event.target.value }))}
                        required
                    />
                    <Input
                        label="Inisial"
                        name="initial"
                        value={profileForm.initial}
                        onChange={event => setProfileForm(current => ({ ...current, initial: event.target.value }))}
                        required
                    />
                    <Input
                        label="Password Baru"
                        name="password"
                        type="password"
                        value={profileForm.password}
                        onChange={event => setProfileForm(current => ({ ...current, password: event.target.value }))}
                        placeholder="Kosongkan jika tidak diubah"
                    />
                    {String(user.role || "").toUpperCase() === "PRODUKSI" && (
                        <label style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px", color: "var(--text)", fontSize: "14px" }}>
                            Bagian Produksi
                            <select
                                value={profileForm.production_section}
                                onChange={event => setProfileForm(current => ({ ...current, production_section: event.target.value }))}
                                style={{
                                    width: "100%",
                                    padding: "10px",
                                    border: "1px solid var(--border)",
                                    borderRadius: "var(--radius)",
                                    background: "var(--background)",
                                    color: "var(--text)"
                                }}
                            >
                                {["OUTDOOR", "INDOOR", "DTF", "SUBLIM", "ENGRAVE"].map(section => (
                                    <option key={section} value={section}>{section}</option>
                                ))}
                            </select>
                        </label>
                    )}
                    <ImageUpload
                        label="Foto Profile"
                        value={profileForm.picture}
                        onChange={picture => setProfileForm(current => ({ ...current, picture }))}
                        maxFileSize={2 * 1024 * 1024}
                        helperText="Ukuran maksimal 2 MB."
                    />
                    {profileError && (
                        <p role="alert" style={{ color: "var(--danger)", margin: "12px 0" }}>
                            {profileError}
                        </p>
                    )}
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "18px" }}>
                        <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={savingProfile}>
                            Batal
                        </Button>
                        <Button type="submit" loading={savingProfile}>
                            Simpan
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
