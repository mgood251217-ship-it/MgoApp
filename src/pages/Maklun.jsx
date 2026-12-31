import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/axios";
import Header from "../components/Header/Header";
import DateFilter from "../components/DateFilter/DateFilter";
import Table from "../components/Table/Table";
import Button from "../components/Button/Button";
import Modal from "../components/Modal/Modal";
import OrderFiles from "../components/OrderFiles/OrderFiles";
import Form from "../components/Form/Form";
import Input from "../components/Input/Input";
import { formatRupiah, formatTime, getTodayDate } from "../services/helpers";
import { exportMaklunExcel } from "../services/excelService";
import usePageAlert from "../hooks/usePageAlert";

const PROCESS_OPTIONS = [
    { value: "BELUM", label: "Belum diproses", color: "var(--text-muted)", variant: "secondary" },
    { value: "DIPROSES", label: "Diproses", color: "var(--primary)", variant: "primary" },
    { value: "SELESAI", label: "Selesai", color: "var(--success)", variant: "success" }
];
const productColumn = {
    key: "judul",
    title: "Nama",
    render: row => <>
        <span style={{ fontWeight: "600", color: "var(--text)" }}>{row.judul}</span>
        {row.variant?.label && <small style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginTop: "4px", maxWidth: "240px", whiteSpace: "normal" }}>Varian: {row.variant.label}</small>}
    </>
};
const deadlineColumn = {
    key: "deadline",
    title: "Deadline",
    render: row => <span style={{ fontSize: "12px", color: "var(--warning)", whiteSpace: "nowrap" }}>{formatTime(row.deadline)}</span>
};
const processColumn = {
    key: "maklun_process",
    title: "Proses",
    render: row => {
        const text = String(row.maklun_process ?? "").trim();
        const status = PROCESS_OPTIONS.find(option => option.value === text.toUpperCase() || option.label.toUpperCase() === text.toUpperCase());
        return <span style={{ color: status?.color || "var(--text)", fontSize: "12px", display: "inline-block", maxWidth: "220px", whiteSpace: "normal", overflowWrap: "anywhere" }}>{status?.label || text || (row.maklun_process == null ? "Belum tersedia" : "Belum diproses")}</span>;
    }
};

export default function Maklun() {
    const { showAlert, alertElement } = usePageAlert();
    const [params] = useSearchParams();
    const initialDate = key => /^\d{4}-\d{2}-\d{2}$/.test(params.get(key) || "") ? params.get(key) : getTodayDate();
    const [startDate, setStartDate] = useState(() => initialDate("start_date"));
    const [endDate, setEndDate] = useState(() => initialDate("end_date"));
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState(() => params.get("tab") === "keluar" ? "keluar" : "masuk");
    
    const [maklunMasuk, setMaklunMasuk] = useState([]);
    const [maklunKeluar, setMaklunKeluar] = useState([]);
    const [processItem, setProcessItem] = useState(null);
    const [processStatus, setProcessStatus] = useState("");
    const [savingProcess, setSavingProcess] = useState(false);
    const [processError, setProcessError] = useState("");

    const openProcess = row => {
        setProcessItem(row);
        setProcessStatus(PROCESS_OPTIONS.find(option => option.value === row.maklun_process)?.label || row.maklun_process || "");
        setProcessError("");
    };
    const handleProcessSubmit = async event => {
        event.preventDefault();
        if (savingProcess || !processItem || !processStatus.trim() || Array.from(processStatus.trim()).length > 255) return;
        setSavingProcess(true);
        setProcessError("");
        try {
            const payload = new FormData();
            payload.append("order_item_id", processItem.order_item_id);
            payload.append("status", processStatus.trim());
            const res = await api.put(`/order-items/${processItem.order_item_id}/maklun-process`, payload);
            if (!res.data?.success) throw new Error(res.data?.message || "Gagal memperbarui proses maklun.");
            const status = res.data.data?.maklun_process || processStatus.trim();
            setMaklunMasuk(rows => rows.map(row => String(row.order_item_id) === String(processItem.order_item_id) ? { ...row, maklun_process: status } : row));
            setProcessItem(null);
            showAlert(res.data.message || "Proses maklun berhasil diperbarui.", "success");
        } catch (error) {
            setProcessError(error.response?.data?.message || error.message || "Gagal memperbarui proses maklun.");
        } finally {
            setSavingProcess(false);
        }
    };


    const fetchMaklun = async () => {
        setLoading(true);
        try {
            const res = await api.get("/reports/maklun", {
                params: { 
                    start_date: startDate,
                    end_date: endDate
                } 
            });

            if (!res.data?.success) throw new Error(res.data?.message || "Gagal memuat laporan maklun.");
            setMaklunMasuk(res.data.data.maklunIn || []);
            setMaklunKeluar(res.data.data.maklunOut || []);
        } catch (error) {
            showAlert(error.response?.data?.message || error.message || "Gagal memuat laporan maklun.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMaklun();
    }, []);

    const handleExportExcel = async () => {
        if (maklunMasuk.length === 0 && maklunKeluar.length === 0) {
            showAlert("Tidak ada data maklun untuk diexport.");
            return;
        }

        try {
            await exportMaklunExcel({
                maklunMasuk,
                maklunKeluar,
                startDate,
                endDate
            });
        } catch (error) {
            console.error("Gagal export excel:", error);
            showAlert("Terjadi kesalahan saat melakukan export.");
        }
    };

    const kolomMaklunMasuk = useMemo(() => [
        productColumn,
        { key: "size", title: "Ukuran", render: (row) => row.size || "-" },
        { key: "finishing_names", title: "Finishing", render: (row) => row.finishing_names || "-" },
        { key: "quantity", title: "Qty" },
        { key: "harga_satuan_calc", title: "Satuan", render: (row) => formatRupiah(Number(row.harga_satuan_calc)) },
        { key: "reasonable_price", title: "Harga Maklun", render: (row) => row.reasonable_price == null ? "-" : formatRupiah(Number(row.reasonable_price)) },
        { key: "jumlah_harga_calc", title: "Jumlah", render: (row) => <span style={{ fontWeight: "600", color: "var(--primary)" }}>{formatRupiah(Number(row.jumlah_harga_calc))}</span> },
        { key: "branch_name", title: "Dari Cabang", render: (row) => <span style={{ fontWeight: "bold" }}>{row.branch_name}</span> },
        { key: "date", title: "Tanggal", render: (row) => <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{formatTime(row.date)}</span> },
        deadlineColumn,
        processColumn,
        { key: "action", title: "Aksi", render: row => (
            <Button size="sm" variant="primary" disabled={row.maklun_process == null} onClick={() => openProcess(row)}>
                Update Proses
            </Button>
        ) }
    ], []);

    const kolomMaklunKeluar = useMemo(() => [
        productColumn,
        { key: "size", title: "Ukuran", render: (row) => row.size || "-" },
        { key: "finishing_names", title: "Finishing", render: (row) => row.finishing_names || "-" },
        { key: "quantity", title: "Qty" },
        { key: "harga_satuan_calc", title: "Satuan", render: (row) => formatRupiah(Number(row.harga_satuan_calc)) },
        { key: "reasonable_price", title: "Harga Maklun", render: (row) => row.reasonable_price == null ? "-" : formatRupiah(Number(row.reasonable_price)) },
        { key: "jumlah_harga_calc", title: "Jumlah", render: (row) => <span style={{ fontWeight: "600", color: "#ef4444" }}>{formatRupiah(Number(row.jumlah_harga_calc))}</span> },
        { key: "branch_name", title: "Ke Cabang", render: (row) => <span style={{ fontWeight: "bold" }}>{row.branch_name}</span> },
        { key: "date", title: "Tanggal", render: (row) => <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{formatTime(row.date)}</span> },
        deadlineColumn,
        processColumn
    ], []);

    const updateFileSummary = (orderId,count,pending,allowed) => {
        const update=rows=>rows.map(row=>String(row.order_id)===String(orderId) ? {...row,maklun_file_count:count,maklun_pending_file_count:allowed?pending:0} : row);
        setMaklunMasuk(update);setMaklunKeluar(update);
    };
    const groups = rows => Object.values(rows.reduce((all,row)=>{
        (all[row.order_id] ||= {order_id:row.order_id,rows:[]}).rows.push(row);return all;
    },{}));
    const renderOrders = (rows, columns, prefix) =>
        groups(rows).map((group) => {
            const order = group.rows[0];

            return (
                <section
                    key={group.order_id}
                    style={{ marginBottom: 20, border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                            marginBottom: 12,
                        }}
                    >
                        <strong>
                            Nota {order.nomorator || `#${group.order_id}`}
                            <small style={{ display: "block", fontWeight: 400, color: "var(--text-muted)" }}>
                                {order.customer_name || ""}
                            </small>
                            <small style={{ display: "block", fontWeight: 400, color: "var(--text-muted)" }}>
                                Operator: {order.operator_initial || "-"}
                            </small>
                        </strong>
                        <OrderFiles
                            orderId={group.order_id}
                            initialCount={order.maklun_file_count ?? null}
                            initialPendingCount={order.maklun_pending_file_count || 0}
                            canUploadHint={order.maklun_can_upload}
                            onFilesChanged={updateFileSummary}
                            useImageUploadDropzone
                        />
                    </div>
                    <Table
                        id={`${prefix}-${group.order_id}`}
                        columns={columns}
                        rows={group.rows}
                        rowKey="order_item_id"
                        rowDataKey="order_item_id"
                        size="sm"
                        showNumber
                    />
                </section>
            );
        });

    return (
        <div style={{ 
            display: "flex", 
            flexDirection: "column", 
            width: "100%", 
            maxWidth: "100vw", 
            boxSizing: "border-box",
            paddingBottom: "40px"
        }}>
            {alertElement}
            <Modal open={!!processItem} onClose={() => { if (!savingProcess) setProcessItem(null); }} title="Proses Maklun" size="sm">
                <Form onSubmit={handleProcessSubmit}>
                    <p style={{ margin: "0 0 8px", fontWeight: 600 }}>{processItem?.judul}</p>
                    {processItem?.variant?.label && <p style={{ margin: "0 0 8px", fontSize: "12px", color: "var(--text-muted)" }}>Varian: {processItem.variant.label}</p>}
                    <p style={{ margin: "0 0 8px", fontSize: "13px", color: "var(--text-muted)" }}>Dari {processItem?.branch_name}</p>
                    <p style={{ margin: "0 0 16px", fontSize: "13px", color: "var(--warning)" }}>Deadline: {formatTime(processItem?.deadline)}</p>
                    <Input
                        label="Proses / keterangan"
                        name="maklun_process"
                        value={processStatus}
                        onChange={event => setProcessStatus(event.target.value)}
                        placeholder="Contoh: Dijahit, Dicancel, atau Diambil"
                        maxLength={255}
                        disabled={savingProcess}
                        required
                    />
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", margin: "12px 0 16px" }}>
                        {PROCESS_OPTIONS.map(option => (
                            <Button key={option.value} size="sm" variant={processStatus.trim().toUpperCase() === option.label.toUpperCase() ? option.variant : "secondary"} disabled={savingProcess} onClick={() => setProcessStatus(option.label)}>
                                {option.label}
                            </Button>
                        ))}
                    </div>
                    {processError && <p role="alert" style={{ color: "var(--danger)", fontSize: "13px", margin: "0 0 12px" }}>{processError}</p>}
                    <Button type="submit" size="full-lg" loading={savingProcess} disabled={!processStatus.trim() || Array.from(processStatus.trim()).length > 255}>Simpan Proses</Button>
                </Form>
            </Modal>
            <Header title="Laporan Maklun" subtitle="Pantau rincian pekerjaan maklun masuk dan maklun keluar antar cabang." />
            
            <DateFilter 
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onFilter={fetchMaklun}
                onExport={handleExportExcel}
                loading={loading}
            />

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", width: "100%", minWidth: 0 }}>
                <div role="tablist" aria-label="Jenis maklun" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {[
                        { id: "masuk", label: "Maklun Masuk", count: new Set(maklunMasuk.map(row=>row.order_id)).size },
                        { id: "keluar", label: "Maklun Keluar", count: new Set(maklunKeluar.map(row=>row.order_id)).size }
                    ].map(tab => (
                        <button
                            key={tab.id}
                            id={`maklun-tab-${tab.id}`}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === tab.id}
                            aria-controls={`maklun-panel-${tab.id}`}
                            tabIndex={activeTab === tab.id ? 0 : -1}
                            className={`btn btn-lg btn-${activeTab === tab.id ? "primary" : "secondary"}`}
                            onClick={() => setActiveTab(tab.id)}
                            onKeyDown={event => {
                                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                                event.preventDefault();
                                const next = event.key === "Home" ? "masuk" : event.key === "End" ? "keluar" : tab.id === "masuk" ? "keluar" : "masuk";
                                setActiveTab(next);
                                document.getElementById(`maklun-tab-${next}`)?.focus();
                            }}
                        >
                            {tab.label} ({tab.count})
                        </button>
                    ))}
                </div>
                <div id="maklun-panel-masuk" role="tabpanel" aria-labelledby="maklun-tab-masuk" hidden={activeTab !== "masuk"} style={{ width: "100%", minWidth: 0 }}>
                    {renderOrders(maklunMasuk,kolomMaklunMasuk,"maklun-masuk")}
                </div>
                <div id="maklun-panel-keluar" role="tabpanel" aria-labelledby="maklun-tab-keluar" hidden={activeTab !== "keluar"} style={{ width: "100%", minWidth: 0 }}>
                    {renderOrders(maklunKeluar,kolomMaklunKeluar,"maklun-keluar")}
                </div>
            </div>
        </div>
    );
}
