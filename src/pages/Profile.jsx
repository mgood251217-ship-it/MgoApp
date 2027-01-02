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
import OrderDetailModal from "../components/OrderDetailModal/OrderDetailModal";
import { useSession } from "../services/session";
import { authStore } from "../services/session";
import { getCachedMyFailures, getCachedMyMaklunOut, getCachedMyPiutang, getCachedMyStatistics, getCachedMyUnpickedOrders, getCachedOrderDetail, getCachedInitials } from "../services/apiCache";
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
    const [editFailureOpen, setEditFailureOpen] = useState(false);
    const [savingFailureInfo, setSavingFailureInfo] = useState(false);
    const [failureInfoError, setFailureInfoError] = useState("");
    const [editFailureData, setEditFailureData] = useState({ failure_id: "", info: "" });
    const [viewModalOpen, setViewModalOpen] = useState(false);
    const [viewOrderData, setViewOrderData] = useState({ total: 0, items: [], diskon_per_produk: {} });
    const [viewOrderDetails, setViewOrderDetails] = useState(null);
    const [operatorOptions, setOperatorOptions] = useState([]);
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

    const openFailureEdit = useCallback((row) => {
        setFailureInfoError("");
        setEditFailureData({
            failure_id: row.failure_id,
            info: row.info || "",
        });
        setEditFailureOpen(true);
    }, []);

    const saveFailureInfo = useCallback(async (event) => {
        event.preventDefault();
        setSavingFailureInfo(true);
        setFailureInfoError("");
        try {
            const payload = new FormData();
            payload.append("failure_id", editFailureData.failure_id);
            payload.append("info", editFailureData.info);
            const { data } = await api.put(`/failures/${editFailureData.failure_id}/info`, payload);
            if (!data?.success) throw new Error(data?.message || "Gagal memperbarui keterangan.");
            setEditFailureOpen(false);
            await fetchFailures();
        } catch (error) {
            setFailureInfoError(error.response?.data?.message || error.message || "Gagal memperbarui keterangan.");
        } finally {
            setSavingFailureInfo(false);
        }
    }, [editFailureData, fetchFailures]);

    const openOrderDetail = useCallback(async (row) => {
        try {
            const details = await getCachedOrderDetail(row.order_id, fresh => {
                setViewOrderData(fresh || { total: 0, items: [], diskon_per_produk: {} });
                setViewOrderDetails(row);
            });
            setViewOrderData(details || { total: 0, items: [], diskon_per_produk: {} });
            setViewOrderDetails(row);
            setViewModalOpen(true);
        } catch {
            setViewOrderData({ total: 0, items: [], diskon_per_produk: {} });
            setViewOrderDetails(row);
            setViewModalOpen(true);
        }
    }, []);

    useEffect(() => {
        getCachedInitials()
            .then(initials => setOperatorOptions(
                Object.entries(initials || {}).map(([id, label]) => ({ value: id, label }))
            ))
            .catch(() => setOperatorOptions([]));
    }, []);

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
            key: "total",
            title: "Total",
            render: row => (
                <span style={{ fontWeight: "600", color: "var(--text)" }}>
                    {formatRupiah(Number(row.total) || 0)}
                </span>
            )
        },
        {
            key: "total_paid",
            title: "Dibayar",
            render: row => (
                <span style={{ fontWeight: "600", color: "var(--success)" }}>
                    {Number(row.is_lunas) === 1 && Number(row.total) !== 0
                        ? `Lunas ${row.lunas_method || ""}`.trim()
                        : formatRupiah(Number(row.total_paid) || 0)}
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
        },
        {
            key: "deadline",
            title: "Deadline",
            render: row => (
                <span style={{ fontSize: "12px", color: "var(--warning)", whiteSpace: "nowrap" }}>
                    {formatTime(row.deadline)}
                </span>
            )
        },
        {
            key: "aksi",
            title: "Aksi",
            render: row => (
                <Button size="sm" variant="info" icon={<Icon name="visibility" />} onClick={() => openOrderDetail(row)}>
                    Detail
                </Button>
            )
        }
    ], [openOrderDetail]);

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
        },
        {
            key: "aksi",
            title: "Aksi",
            render: row => (
                <Button size="sm" variant="info" icon={<Icon name="visibility" />} onClick={() => openOrderDetail(row)}>
                    Detail
                </Button>
            )
        }
    ], [openOrderDetail]);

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
        },
        {
            key: "aksi",
            title: "Aksi",
            render: row => (
                <Button
                    size="sm"
                    variant="warning"
                    icon={<Icon name="edit" />}
                    onClick={() => openFailureEdit(row)}
                >
                    Edit
                </Button>
            )
        }
    ], [openFailureEdit]);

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
        },
        {
            key: "aksi",
            title: "Aksi",
            render: row => (
                <Button size="sm" variant="info" icon={<Icon name="visibility" />} onClick={() => openOrderDetail(row)}>
                    Detail
                </Button>
            )
        }
    ], [openOrderDetail]);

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
                    background: "linear-gradient(145deg, var(--primary), var(--primary-hover))",
                    border: "1px solid var(--border)",
                    borderRadius: "16px",
                    boxShadow: "0 12px 28px rgba(37, 99, 235, 0.22)",
                    padding: "22px",
                    textAlign: "center",
                    position: "relative",
                    overflow: "hidden"
                }}>
                    {user.initial && (
                        <span style={{
                            position: "absolute",
                            top: "14px",
                            right: "14px",
                            minWidth: "42px",
                            padding: "7px 10px",
                            borderRadius: "10px",
                            background: "rgba(255,255,255,.18)",
                            color: "#fff",
                            fontSize: "12px",
                            fontWeight: "700",
                            letterSpacing: ".5px",
                            border: "1px solid rgba(255,255,255,.28)"
                        }}>
                            {user.initial}
                        </span>
                    )}
                    <div style={{
                        width: "112px",
                        height: "112px",
                        margin: "8px auto 18px",
                        border: "4px solid rgba(255,255,255,.45)",
                        borderRadius: "50%",
                        display: "grid",
                        placeItems: "center",
                        overflow: "hidden",
                        background: "rgba(255,255,255,.18)",
                        color: "#fff",
                        fontSize: "36px",
                        fontWeight: "700",
                        boxShadow: "0 8px 24px rgba(0,0,0,.16)"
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
                    <h2 style={{ margin: "0 0 8px", color: "#fff", fontSize: "22px" }}>{name}</h2>
                    <span style={{
                        display: "inline-block",
                        padding: "5px 10px",
                        borderRadius: "999px",
                        background: "rgba(255,255,255,.18)",
                        color: "#fff",
                        fontSize: "12px",
                        fontWeight: "700"
                    }}>{role}</span>
                </section>

                <section style={{
                    background: "var(--bg-content)",
                    border: "1px solid var(--border)",
                    borderRadius: "16px",
                    boxShadow: "0 10px 26px rgba(15,23,42,.08)",
                    padding: "22px"
                }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px" }}>
                        <span style={{
                            width: "38px",
                            height: "38px",
                            borderRadius: "11px",
                            display: "grid",
                            placeItems: "center",
                            color: "var(--primary)",
                            background: "rgba(37,99,235,.12)"
                        }}>
                            <Icon name="user" size={19} />
                        </span>
                        <div>
                            <h3 style={{ margin: 0, color: "var(--text)", fontSize: "16px" }}>Informasi Akun</h3>
                            <span style={{ color: "var(--text-secondary)", fontSize: "12px" }}>Data identitas pengguna</span>
                        </div>
                    </div>
                    <dl style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: "12px",
                        margin: "0"
                    }}>
                        {[
                            ["Nama", valueOrDash(user.name)],
                            ["Username", valueOrDash(user.username)],
                            ["Role", role],
                            ...(String(user.role || "").toUpperCase() === "PRODUKSI"
                                ? [["Bagian Produksi", Array.isArray(user.production_sections) && user.production_sections.length
                                    ? user.production_sections.join(", ")
                                    : "-"]]
                                : []),
                        ].map(([label, value]) => (
                            <div key={label} style={{
                                padding: "12px",
                                borderRadius: "10px",
                                background: "var(--background)",
                                border: "1px solid var(--border)"
                            }}>
                                <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "11px" }}>{label}</dt>
                                <dd style={{ margin: "0", color: "var(--text)", fontWeight: "600", overflowWrap: "anywhere" }}>{value}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <section style={{
                    background: "var(--bg-content)",
                    border: "1px solid var(--border)",
                    borderRadius: "16px",
                    boxShadow: "0 10px 26px rgba(15,23,42,.08)",
                    padding: "22px"
                }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px" }}>
                        <span style={{
                            width: "38px",
                            height: "38px",
                            borderRadius: "11px",
                            display: "grid",
                            placeItems: "center",
                            color: "var(--success)",
                            background: "rgba(34,197,94,.12)"
                        }}>
                            <Icon name="home" size={19} />
                        </span>
                        <div>
                            <h3 style={{ margin: 0, color: "var(--text)", fontSize: "16px" }}>Toko Aktif</h3>
                            <span style={{ color: "var(--text-secondary)", fontSize: "12px" }}>Cabang yang sedang digunakan</span>
                        </div>
                    </div>
                    <dl style={{
                        display: "grid",
                        gridTemplateColumns: "1fr",
                        gap: "12px",
                        margin: "0"
                    }}>
                        {[
                            ["Nama Toko", valueOrDash(store.name)],
                            ["Alamat", valueOrDash(store.address)],
                        ].map(([label, value]) => (
                            <div key={label} style={{
                                padding: "12px",
                                borderRadius: "10px",
                                background: "var(--background)",
                                border: "1px solid var(--border)"
                            }}>
                                <dt style={{ marginBottom: "5px", color: "var(--text-secondary)", fontSize: "11px" }}>{label}</dt>
                                <dd style={{ margin: "0", color: "var(--text)", fontWeight: "600", overflowWrap: "anywhere" }}>{value}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            </div>

            {receivables.length > 0 && <section style={{
                margin: "0 18px 18px",
                background: "var(--background)",
                border: "1px solid var(--border)",
                borderRadius: "14px",
                boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)",
                padding: "22px",
                overflow: "hidden"
            }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "18px" }}>
                    <div>
                        <h3 style={{ margin: "0 0 4px", color: "var(--text)", fontSize: "17px" }}>
                            Statistik Saya Bulan Ini
                        </h3>
                        <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "12px" }}>
                            Aktivitas kinerja pada bulan berjalan
                        </p>
                    </div>
                    <span style={{
                        padding: "6px 10px",
                        borderRadius: "999px",
                        background: "var(--hover)",
                        color: "var(--primary)",
                        fontSize: "11px",
                        fontWeight: "700"
                    }}>
                        BULAN INI
                    </span>
                </div>
                <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: "14px"
                }}>
                    {[
                        {
                            label: "Penerimaan Order",
                            value: employeeStatistics.receiver,
                            unit: "Kali",
                            icon: "payments",
                            accent: "var(--primary)",
                            tint: "rgba(37, 99, 235, 0.12)"
                        },
                        {
                            label: "Durasi Setting",
                            value: employeeStatistics.setting,
                            unit: "Menit",
                            icon: "engineering",
                            accent: "var(--warning)",
                            tint: "rgba(234, 179, 8, 0.14)"
                        },
                        {
                            label: "Pengambilan Barang",
                            value: employeeStatistics.pickup,
                            unit: "Kali",
                            icon: "check",
                            accent: "var(--success)",
                            tint: "rgba(34, 197, 94, 0.14)"
                        },
                    ].map(item => (
                        <div key={item.label} style={{
                            position: "relative",
                            minHeight: "116px",
                            padding: "18px",
                            border: `1px solid ${item.accent}30`,
                            borderRadius: "12px",
                            background: `linear-gradient(135deg, ${item.tint}, var(--bg-content))`,
                            boxShadow: "0 6px 18px rgba(15, 23, 42, 0.06)",
                            overflow: "hidden"
                        }}>
                            <div style={{
                                position: "absolute",
                                right: "-16px",
                                top: "-18px",
                                width: "92px",
                                height: "92px",
                                borderRadius: "50%",
                                background: item.tint
                            }} />
                            <div style={{
                                position: "relative",
                                display: "flex",
                                alignItems: "flex-start",
                                justifyContent: "space-between",
                                gap: "12px"
                            }}>
                                <div>
                                    <div style={{ color: "var(--text-secondary)", fontSize: "12px", fontWeight: "600", marginBottom: "10px" }}>
                                        {item.label}
                                    </div>
                                    <strong style={{ color: item.accent, fontSize: "26px", lineHeight: 1 }}>
                                        {item.value.toLocaleString("id-ID")}
                                    </strong>
                                    <span style={{ color: "var(--text-secondary)", fontSize: "12px", marginLeft: "6px" }}>
                                        {item.unit}
                                    </span>
                                </div>
                                <div style={{
                                    width: "42px",
                                    height: "42px",
                                    borderRadius: "12px",
                                    display: "grid",
                                    placeItems: "center",
                                    color: item.accent,
                                    background: item.tint,
                                    flexShrink: 0
                                }}>
                                    <Icon name={item.icon} size={21} />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </section>}

            {(receivablesLoading || receivables.length > 0) && <section style={{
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
            </section>}

            {failures.length > 0 && <section style={{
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
            </section>}

            {maklunOut.length > 0 && <section style={{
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
            </section>}

            {unpickedOrders.length > 0 && <section style={{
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
            </section>}

            <OrderDetailModal
                open={viewModalOpen}
                onClose={() => setViewModalOpen(false)}
                viewOrderDetails={viewOrderDetails}
                viewOrderData={viewOrderData}
                setAlertConfig={() => {}}
                onRefresh={() => viewOrderDetails && openOrderDetail(viewOrderDetails)}
                operatorOptions={operatorOptions}
                onProcessed={() => {
                    fetchReceivables();
                    fetchMaklunOut();
                    fetchUnpickedOrders();
                }}
            />

            <Modal
                open={editFailureOpen}
                onClose={() => setEditFailureOpen(false)}
                title="Edit Keterangan Kegagalan"
                size="sm"
            >
                <form onSubmit={saveFailureInfo}>
                    <Input
                        labelPosition="top"
                        name="info"
                        label="Keterangan"
                        placeholder="Masukkan keterangan tambahan..."
                        value={editFailureData.info}
                        onChange={event => setEditFailureData(current => ({
                            ...current,
                            info: event.target.value,
                        }))}
                        required
                    />
                    {failureInfoError && (
                        <p role="alert" style={{ color: "var(--danger)", margin: "12px 0" }}>
                            {failureInfoError}
                        </p>
                    )}
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "24px" }}>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setEditFailureOpen(false)}
                            disabled={savingFailureInfo}
                        >
                            Batal
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            loading={savingFailureInfo}
                            icon={<Icon name="save" />}
                        >
                            Simpan Perubahan
                        </Button>
                    </div>
                </form>
            </Modal>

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
