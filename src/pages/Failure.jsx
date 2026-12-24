import { useEffect, useState, useMemo, useCallback } from "react";
import api from "../api/axios";
import Header from "../components/Header/Header";
import DateFilter from "../components/DateFilter/DateFilter";
import Table from "../components/Table/Table";
import Modal from "../components/Modal/Modal";
import Button from "../components/Button/Button";
import Input from "../components/Input/Input";
import Select from "../components/Select/Select";
import Icon from "../components/Icon/Icon";
import Alert from "../components/Alert/Alert";
import useConfirmDialog from "../components/ConfirmDialog/ConfirmDialog";
import { formatRupiah } from "../services/helpers";
import { exportFailureExcel } from "../services/excelService"; 
import OrderItemForm from "../components/OrderItemForm/OrderItemForm";
import { getCachedUsers, getCachedMachines, getCachedFailures, clearFailuresCache } from "../services/apiCache";

export default function Failure() {
    const { confirm, confirmDialog } = useConfirmDialog();
    const today = new Date().toISOString().split("T")[0];
    const [startDate, setStartDate] = useState(today);
    const [endDate, setEndDate] = useState(today);
    const [loading, setLoading] = useState(false);
    
    const [failures, setFailures] = useState([]);

    const [operators, setOperators] = useState([]);
    const [machines, setMachines] = useState([]);
    const [failureReasons, setFailureReasons] = useState([]);
    const [reasonsLoading, setReasonsLoading] = useState(false);
    const [reasonsError, setReasonsError] = useState("");

    const [modalOpen, setModalOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [alertConfig, setAlertConfig] = useState({ show: false, type: "error", message: "" });

    const [editInfoModalOpen, setEditInfoModalOpen] = useState(false);
    const [editInfoData, setEditInfoData] = useState({ failure_id: "", info: "" });

    const [initialFormItem, setInitialFormItem] = useState({
        order_item_id: "", category_id: "", product_id: "", panjang: "", lebar: "",
        qty: "", diskon: "", finishings: [], kiloan: "", waktu: "", ukuranJersey: "", paketSize: "", size: "", product_variant_id: "", variant_options: {}, variant: null
    });

    const [failureData, setFailureData] = useState({
        failure_id: "",
        nomorator: "",
        customer_name: "",
        user_id: "",
        machine_id: "",
        loss_burden: "KANTOR",
        date: today,
        info: "",
        failure_reason_ids: [],
        failure_cause_other: ""
    });

    const fetchFailures = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getCachedFailures(startDate, endDate, (fresh) => {
                setFailures(fresh);
            });
            setFailures(res);
        } catch (error) {
            console.error(error);
            setAlertConfig({
                show: true,
                type: "error",
                message: error.response?.data?.message || error.message || "Gagal memuat data kegagalan.",
            });
        } finally {
            setLoading(false);
        }
    }, [startDate, endDate]);

    const loadOperatorsAndMachines = useCallback(async () => {
        try {
            const resUsers = await getCachedUsers((fresh) => setOperators(fresh));
            setOperators(resUsers);

            const resMachines = await getCachedMachines((fresh) => setMachines(fresh));
            setMachines(resMachines);
        } catch (err) {
            console.error("Gagal load dropdown:", err);
        }
    }, []);

    useEffect(() => {
        fetchFailures();
        loadOperatorsAndMachines();
    }, [fetchFailures, loadOperatorsAndMachines]);

    const loadFailureReasons = useCallback(async () => {
        setReasonsLoading(true);
        setReasonsError("");
        try {
            const res = await api.get("", { params: { action: "failure_reasons" } });
            const data = res.data?.data ?? res.data;
            if (res.data?.success === false || !Array.isArray(data) || data.length === 0) {
                throw new Error("Master alasan kegagalan belum tersedia.");
            }
            const reasons = data.filter(reason => ["design", "print", "finishing"].includes(reason.type))
                .map(reason => ({ ...reason, failure_reason_id: Number(reason.failure_reason_id) }));
            if (reasons.length === 0) throw new Error("Master alasan kegagalan belum tersedia.");
            if (reasons.some(reason => !Number.isInteger(reason.failure_reason_id) || reason.failure_reason_id < 1 || !reason.name)) {
                throw new Error("Master alasan kegagalan tidak valid.");
            }
            setFailureReasons(reasons);
        } catch (error) {
            setReasonsError(error.response?.data?.message || error.message || "Gagal memuat alasan kegagalan.");
        } finally {
            setReasonsLoading(false);
        }
    }, []);

    const handleExportExcel = async () => {
        if (failures.length === 0) {
            setAlertConfig({ show: true, type: "warning", message: "Tidak ada data kegagalan produksi untuk diexport." });
            return;
        }

        try {
            await exportFailureExcel({
                failures,
                startDate,
                endDate
            });
        } catch (error) {
            console.error("Gagal export excel:", error);
            setAlertConfig({ show: true, type: "error", message: "Terjadi kesalahan saat melakukan export." });
        }
    };

    const resetForm = () => {
        setInitialFormItem({
            order_item_id: "", category_id: "", product_id: "", panjang: "", lebar: "",
            qty: "", diskon: "", finishings: [], kiloan: "", waktu: "", ukuranJersey: "", paketSize: "", size: "", product_variant_id: "", variant_options: {}, variant: null
        });
        setFailureData({
            failure_id: "", nomorator: "", customer_name: "", user_id: "", machine_id: "",
            loss_burden: "KANTOR", date: today, info: "",
            failure_reason_ids: [], failure_cause_other: ""
        });
    };

    const handleOpenAddModal = () => {
        resetForm();
        setModalOpen(true);
        if (failureReasons.length === 0) loadFailureReasons();
    };

    const handleEdit = (row) => {
        setEditInfoData({
            failure_id: row.failure_id,
            info: row.info || ""
        });
        setEditInfoModalOpen(true);
    };

    const handleUpdateInfo = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const payload = new FormData();
            payload.append("failure_id", editInfoData.failure_id);
            payload.append("info", editInfoData.info);

            const res = await api.post("", payload, { params: { action: "update_failure_info" } });
            
            if (res.data && res.data.success === false) {
                setAlertConfig({ show: true, type: "error", message: res.data.message || "Gagal update info." });
            } else {
                setEditInfoModalOpen(false);
                await clearFailuresCache();
                fetchFailures();
            }
        } catch (err) {
            const errorMsg = err.response?.data?.message || err.message || "Terjadi kesalahan sistem.";
            setAlertConfig({ show: true, type: "error", message: errorMsg });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async (row) => {
        const accepted = await confirm({
            message: `Yakin ingin menghapus data kegagalan ${row.judul}?`,
            confirmText: "Hapus",
        });
        if (!accepted) return;

        try {
            const payload = new FormData();
            payload.append("failure_id", row.failure_id);
            await api.post("", payload, { params: { action: "delete_failure" } });
            await clearFailuresCache();
            fetchFailures();
        } catch (err) {
            console.error(err);
            setAlertConfig({ show: true, type: "error", message: "Gagal menghapus data." });
        }
    };

    const handleSubmitFailure = async (submittedItemForm) => {
        if (reasonsLoading || failureReasons.length === 0) {
            setAlertConfig({ show: true, type: "error", message: "Muat daftar alasan kegagalan terlebih dahulu." });
            return;
        }
        setIsSubmitting(true);
        try {
            const payload = new FormData();
            
            payload.append("product_id", submittedItemForm.product_id);
            payload.append("product_variant_id", submittedItemForm.product_variant_id || 0);
            payload.append("judul", submittedItemForm.selectedProductName || ""); 
            payload.append("quantity", submittedItemForm.qty || 0);
            payload.append("finishing", (submittedItemForm.finishings || []).join(","));
            payload.append("panjang", submittedItemForm.panjang || 0);
            payload.append("lebar", submittedItemForm.lebar || 0);
            
            payload.append("kiloan", submittedItemForm.kiloan || 0);
            payload.append("waktu", submittedItemForm.waktu || 0);
            payload.append("size", submittedItemForm.size || submittedItemForm.ukuranJersey || submittedItemForm.paketSize || "");

            
            payload.append("date", failureData.date);
            payload.append("nomorator", failureData.nomorator);
            payload.append("customer_name", failureData.customer_name);
            payload.append("user_id", failureData.user_id);
            payload.append("machine_id", failureData.machine_id);
            payload.append("loss_burden", failureData.loss_burden);
            payload.append("info", failureData.info);
            
            failureData.failure_reason_ids.forEach(id => {
                payload.append("failure_reason_ids[]", id);
            });
            payload.append("failure_cause_other", failureData.failure_cause_other);

            const res = await api.post("", payload, { params: { action: "create_failure" } });
            
            if (res.data && res.data.success === false) {
                setAlertConfig({ show: true, type: "error", message: res.data.message || "Gagal menyimpan data." });
            } else {
                setModalOpen(false);
                await clearFailuresCache();
                fetchFailures();
                resetForm();
            }
        } catch (err) {
            const errorMsg = err.response?.data?.message || err.message || "Terjadi kesalahan sistem.";
            setAlertConfig({ show: true, type: "error", message: errorMsg });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleFailureDataChange = (e) => {
        const { name, value } = e.target;
        setFailureData(prev => ({ ...prev, [name]: value }));
    };

    const handleCheckboxToggle = (value) => {
        setFailureData(prev => {
            const currentList = prev.failure_reason_ids;
            const isChecked = currentList.includes(value);
            return {
                ...prev,
                failure_reason_ids: isChecked
                    ? currentList.filter(item => item !== value)
                    : [...currentList, value]
            };
        });
    };

    const operatorOptions = useMemo(() => operators.map(u => ({ value: u.user_id, label: u.name })), [operators]);
    const machineOptions = useMemo(() => machines.map(m => ({ value: m.machine_id, label: m.name })), [machines]);
    const burdenOptions = [
        { value: "KANTOR", label: "Kantor" },
        { value: "OPERATOR", label: "Operator" }
    ];

    const columns = useMemo(() => [
        { 
            key: "formatted_date", 
            title: "Tanggal", 
            render: (row) => <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{row.formatted_date}</span> 
        },
        { 
            key: "nomorator", 
            title: "Nomorator", 
            render: (row) => <span style={{ fontWeight: "bold" }}>{row.nomorator}</span> 
        },
        { key: "customer_name", title: "Customer" },
        { key: "operator_name", title: "Operator" },
        { key: "nama_mesin", title: "Mesin" },
        { key: "judul", title: "Judul", render: (row) => <><span style={{ fontWeight: "600" }}>{row.judul}</span>{row.variant && <small style={{ display: "block", fontSize: "12px", color: "var(--text-muted)" }}>{row.variant.label}</small>}</> },
        { key: "size", title: "Ukuran", render: (row) => row.size || "-" },
        { key: "quantity", title: "Qty" },
        { key: "failed_price", title: "Harga Gagal", render: (row) => formatRupiah(Number(row.failed_price) || 0) },
        { key: "finishing_names_str", title: "Finishing", render: (row) => row.finishing_names_str || "-" },
        { 
            key: "detail_gagal", 
            title: "Detail Gagal", 
            render: (row) => (
                <div 
                    style={{ fontSize: "12px", lineHeight: "1.4", whiteSpace: "nowrap" }}
                    dangerouslySetInnerHTML={{ __html: row.detail_gagal }}
                />
            ) 
        },
        { 
            key: "total_loss", 
            title: "Kerugian", 
            render: (row) => <span style={{ fontWeight: "600", color: "#ef4444" }}>{formatRupiah(Number(row.total_loss))}</span> 
        },
        { 
            key: "loss_burden", 
            title: "Beban", 
            render: (row) => (
                <span style={{ 
                    fontWeight: "bold", 
                    color: row.loss_burden === "OPERATOR" ? "#f59e0b" : "var(--primary)" 
                }}>
                    {row.loss_burden}
                </span>
            )
        },
        { 
            key: "info", 
            title: "Keterangan",
            render: (row) => <span style={{ fontSize: "12px" }}>{row.info || "-"}</span>
        },
        {
            key: "aksi",
            title: "Aksi",
            render: (row) => (
                <div style={{ display: "flex", gap: "8px" }}>
                    <Button 
                        onClick={() => handleEdit(row)}
                    >
                        Edit
                    </Button>
                    <Button 
                        onClick={() => handleDelete(row)}
                        variant="danger"
                    >
                        Hapus
                    </Button>
                </div>
            )
        }
    ], []);

    const renderCheckboxGroup = (title, type) => (
        <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "8px", fontWeight: "bold", fontSize: "14px" }}>
                {title}
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", padding: "12px", border: "1px solid var(--border)", borderRadius: "var(--radius)", backgroundColor: "var(--bg-body)" }}>
                {failureReasons.filter(reason => reason.type === type).map((reason) => (
                    <label key={reason.failure_reason_id} style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", fontSize: "14px", width: "calc(50% - 12px)" }}>
                        <input
                            type="checkbox"
                            checked={failureData.failure_reason_ids.includes(reason.failure_reason_id)}
                            onChange={() => handleCheckboxToggle(reason.failure_reason_id)}
                        />
                        {reason.name}
                    </label>
                ))}
            </div>
        </div>
    );

    return (
        <div style={{ 
            display: "flex", 
            flexDirection: "column", 
            width: "100%", 
            maxWidth: "100vw", 
            boxSizing: "border-box",
            paddingBottom: "40px"
        }}>
            <Header 
                title="Laporan Kegagalan Produksi" 
                subtitle="Pantau rincian kegagalan produksi (reject) beserta beban kerugian."
                actions={
                    <Button 
                        variant="primary" 
                        size="full-lg"
                        icon={<Icon name="add" />} 
                        onClick={handleOpenAddModal}
                    >
                        Input Kegagalan
                    </Button>
                }
            />
            
            {alertConfig.show && (
                <div style={{ padding: "0 24px" }}>
                    <Alert 
                        type={alertConfig.type} 
                        message={alertConfig.message} 
                        onClose={() => setAlertConfig({ ...alertConfig, show: false, message: "" })} 
                    />
                </div>
            )}

            <DateFilter 
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onFilter={fetchFailures}
                onExport={handleExportExcel}
                loading={loading}
            />

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <h3 style={{ margin: 0, fontSize: "16px", color: "var(--text)", fontWeight: "600" }}>
                    Data Kegagalan
                </h3>
                    <Table 
                        id="table-failure"
                        columns={columns}   
                        rows={failures}
                        rowKey="failure_id"
                        size="sm"
                        showNumber={true}
                    />
                {failures.length === 0 && !loading && (
                    <div style={{ textAlign: "center", padding: "20px", color: "var(--text-muted)", background: "var(--surface)", borderRadius: "var(--radius)", border: "1px dashed var(--border)" }}>
                        Tidak ada data kegagalan produksi pada rentang tanggal ini.
                    </div>
                )}
            </div>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={failureData.failure_id ? "Edit Kegagalan Produksi" : "Input Kegagalan Produksi"}
                size="md"
            >
                <div style={{ padding: "16px" }}>
                    <OrderItemForm 
                        initialData={initialFormItem}
                        isSubmitting={isSubmitting || reasonsLoading || failureReasons.length === 0}
                        onSubmit={handleSubmitFailure}
                        submitText={failureData.failure_id ? "Update Kegagalan" : "Simpan Kegagalan"}
                        submitIcon={failureData.failure_id ? "edit" : "save"}
                        submitVariant={failureData.failure_id ? "warning" : "danger"}
                        showCancel={false}
                    >
                        <div style={{ marginTop: "24px", paddingTop: "24px", borderTop: "2px dashed var(--border)" }}>
                            <h4 style={{ marginBottom: "16px", color: "var(--danger)" }}>Detail Kegagalan</h4>
                            
                            <div style={{ display: "flex", gap: "12px", marginBottom: "16px" }}>
                                <div style={{ flex: 1 }}>
                                    <Input
                                        labelPosition="top"
                                        name="date"
                                        type="date"
                                        label="Tanggal"
                                        value={failureData.date}
                                        onChange={handleFailureDataChange}
                                        required
                                    />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <Input
                                        labelPosition="top"
                                        name="nomorator"
                                        type="text"
                                        label="Nomorator"
                                        placeholder="No pesanan..."
                                        value={failureData.nomorator}
                                        onChange={handleFailureDataChange}
                                        required
                                    />
                                </div>
                            </div>

                            <Input
                                labelPosition="top"
                                name="customer_name"
                                type="text"
                                label="Nama Customer"
                                placeholder="Masukkan nama..."
                                value={failureData.customer_name}
                                onChange={handleFailureDataChange}
                                required
                            />

                            <div style={{ display: "flex", gap: "12px", marginTop: "16px", marginBottom: "16px" }}>
                                <div style={{ flex: 1 }}>
                                    <Select
                                        labelPosition="top"
                                        name="user_id"
                                        label="Operator"
                                        value={failureData.user_id}
                                        onChange={handleFailureDataChange}
                                        options={operatorOptions}
                                        placeholder="Pilih Operator"
                                        required
                                    />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <Select
                                        labelPosition="top"
                                        name="machine_id"
                                        label="Mesin"
                                        value={failureData.machine_id}
                                        onChange={handleFailureDataChange}
                                        options={machineOptions}
                                        placeholder="Pilih Mesin"
                                    />
                                </div>
                            </div>

                            <Select
                                labelPosition="top"
                                name="loss_burden"
                                label="Beban Kerugian"
                                value={failureData.loss_burden}
                                onChange={handleFailureDataChange}
                                options={burdenOptions}
                                required
                            />

                            <div style={{ marginTop: "24px" }}>
                                {reasonsLoading && <p role="status">Memuat alasan kegagalan...</p>}
                                {reasonsError && (
                                    <div style={{ marginBottom: "16px" }}>
                                        <Alert type="error" message={reasonsError} />
                                        <Button onClick={loadFailureReasons} loading={reasonsLoading}>Coba Lagi</Button>
                                    </div>
                                )}
                                {failureReasons.length > 0 && <>
                                    {renderCheckboxGroup("1. Kesalahan Desain", "design")}
                                    {renderCheckboxGroup("2. Kesalahan Cetak", "print")}
                                    {renderCheckboxGroup("3. Kesalahan Finishing", "finishing")}
                                </>}
                            </div>

                            <div style={{ marginBottom: "16px" }}>
                                <Input
                                    labelPosition="top"
                                    name="failure_cause_other"
                                    type="text"
                                    label="4. Penyebab (Isi Manual, Opsional)"
                                    placeholder="Tuliskan penyebab kegagalan..."
                                    value={failureData.failure_cause_other}
                                    onChange={handleFailureDataChange}
                                />
                            </div>

                            <Input
                                labelPosition="top"
                                name="info"
                                type="text"
                                label="Keterangan Tambahan"
                                placeholder="Info tambahan..."
                                value={failureData.info}
                                onChange={handleFailureDataChange}
                            />
                        </div>
                    </OrderItemForm>
                </div>
            </Modal>

            <Modal
                open={editInfoModalOpen}
                onClose={() => setEditInfoModalOpen(false)}
                title="Edit Keterangan"
                size="sm"
            >
                <form onSubmit={handleUpdateInfo} style={{ padding: "16px" }}>
                    <Input
                        labelPosition="top"
                        name="info"
                        type="text"
                        label="Keterangan (Info)"
                        placeholder="Masukkan keterangan tambahan..."
                        value={editInfoData.info}
                        onChange={(e) => setEditInfoData({ ...editInfoData, info: e.target.value })}
                        required
                    />
                    
                    <div style={{ marginTop: "24px", display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                        <Button 
                            type="button" 
                            variant="secondary" 
                            onClick={() => setEditInfoModalOpen(false)}
                        >
                            Batal
                        </Button>
                        <Button 
                            type="submit" 
                            variant="primary" 
                            disabled={isSubmitting} 
                            icon={<Icon name={isSubmitting ? "hourglass_empty" : "save"} />}
                        >
                            {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
                        </Button>
                    </div>
                </form>
            </Modal>
            {confirmDialog}
        </div>
    );
}
