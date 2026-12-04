import { useEffect, useState, useMemo, useRef, memo } from "react";
import api from "../api/axios";
import Header from "../components/Header/Header";
import Icon from "../components/Icon/Icon";
import Modal from "../components/Modal/Modal";
import Input from "../components/Input/Input";
import Select from "../components/Select/Select";
import Button from "../components/Button/Button";
import Alert from "../components/Alert/Alert";
import Table from "../components/Table/Table";
import "./GlobalStocks.css";
import { useSession } from "../services/session";
import { formatRupiah, rapihkanAngka, getTodayDate, getDaysInMonth } from "../services/helpers";
import { exportGlobalStocksToExcel } from "../services/excelService";
import { getCachedStoreNames, getCachedGlobalStocks, clearGlobalStocksCache } from "../services/apiCache";

const stockResult = (response, fallback) => {
    if (response.data?.success !== true) throw new Error(response.data?.message || fallback);
    return response.data;
};

const stockError = async (error, fallback) => {
    let data = error?.response?.data;
    if (data instanceof Blob) {
        try { data = JSON.parse(await data.text()); } catch { data = null; }
    }
    return data?.message || error?.message || fallback;
};

const StockRow = memo(({ productDetails, index, daysInMonth, monthFilter, hoveredCell, onHover, onEdit, onDelete, onCellClick, canManage }) => {
    const isEven = index % 2 === 0;
    const rowBg = isEven ? "rgba(0,0,0,0.02)" : "var(--bg-content)";

    return (
        <tr className={hoveredCell?.rowIndex === index ? "global-stock-row-active" : ""} style={{ borderBottom: "1px solid var(--border)", backgroundColor: rowBg }}>
            <td className="global-stock-sticky global-stock-sticky-no" style={{ padding: "8px", textAlign: "center", borderRight: "1px solid var(--border)" }}>{index}</td>
            <td className="global-stock-sticky global-stock-sticky-item" style={{ padding: "8px 12px", borderRight: "1px solid var(--border)", whiteSpace: "nowrap" }}>
                <strong>{productDetails.name}</strong> {productDetails.size && productDetails.size !== "-" ? `(${productDetails.size})` : ""}
            </td>
            <td style={{ padding: "8px", textAlign: "right", borderRight: "1px solid var(--border)", whiteSpace: "nowrap" }}>
                <span style={{ fontSize: "12px", color: "var(--text-muted)", backgroundColor: "rgba(0,0,0,0.05)", padding: "2px 6px", borderRadius: "4px" }}>
                    {formatRupiah(productDetails.price || 0)}
                </span>
            </td>
            {canManage && <td style={{ padding: "8px", textAlign: "center", borderRight: "1px solid var(--border)" }}>
                <div style={{ display: "flex", gap: "4px", justifyContent: "center" }}>
                    <Button size="sm" icon={<Icon name="edit" />} onClick={() => onEdit(productDetails)} title="Edit Produk" variant="warning" />
                    <Button size="sm" icon={<Icon name="delete" />} onClick={() => onDelete(productDetails)} title="Hapus Produk" variant="danger" />
                </div>
            </td>}
            <td style={{ padding: "8px", textAlign: "center", fontWeight: "bold", borderRight: "1px solid var(--border)", backgroundColor: "rgba(var(--info-rgb), 0.1)" }}>
                {productDetails.sa_awal || 0}
            </td>
            {daysInMonth.map(day => {
                const dailyData = productDetails.daily?.[day];
                const stockIn = dailyData?.sm || '';
                const stockOut = dailyData?.sk || '';
                return (
                    <td key={day} className={hoveredCell?.day === day ? "global-stock-column-active" : ""} style={{ padding: "0", borderRight: "1px solid var(--border)", minWidth: "40px" }}>
                        <div style={{ display: "flex", width: "100%", height: "100%", cursor: "pointer" }}>
                            <div 
                                className="global-stock-value"
                                data-tooltip={`${productDetails.name} - Tanggal ${String(day).padStart(2, "0")}: M (Masuk)`}
                                onMouseEnter={() => onHover(index, day, "M")}
                                onFocus={() => onHover(index, day, "M")}
                                onClick={() => onCellClick(productDetails, day, stockIn, stockOut, 'in')} 
                                style={{ flex: 1, textAlign: "center", padding: "8px 2px", borderRight: "1px dotted var(--border)", color: stockIn > 0 ? "var(--success)" : "inherit", fontWeight: stockIn > 0 ? "bold" : "normal" }}>
                                {stockIn}
                            </div>
                            <div 
                                className="global-stock-value"
                                data-tooltip={`${productDetails.name} - Tanggal ${String(day).padStart(2, "0")}: K (Keluar)`}
                                onMouseEnter={() => onHover(index, day, "K")}
                                onFocus={() => onHover(index, day, "K")}
                                onClick={() => onCellClick(productDetails, day, stockIn, stockOut, 'out')} 
                                style={{ flex: 1, textAlign: "center", padding: "8px 2px", color: stockOut > 0 ? "var(--danger)" : "inherit", fontWeight: stockOut > 0 ? "bold" : "normal" }}>
                                {stockOut}
                            </div>
                        </div>
                    </td>
                );
            })}
            <td style={{ padding: "8px", textAlign: "center", fontWeight: "bold", borderLeft: "1px solid var(--border)", backgroundColor: "rgba(var(--warning-rgb), 0.1)" }}>
                {productDetails.sa_akhir || 0}
            </td>
        </tr>
    );
}, (prevProps, nextProps) => {
    return prevProps.productDetails === nextProps.productDetails && prevProps.index === nextProps.index && prevProps.hoveredCell === nextProps.hoveredCell && prevProps.canManage === nextProps.canManage && prevProps.monthFilter === nextProps.monthFilter;
});

export default function GlobalStocks() {
    const session = useSession();
    const canManage = ["ADMIN", "MANAGER"].includes(String(session?.user?.role || "").toUpperCase());
    const [monthFilter, setMonthFilter] = useState(() => getTodayDate("Asia/Jakarta").slice(0, 7));
    const [loading, setLoading] = useState(false);
    const [groupedStocks, setGroupedStocks] = useState({});
    const [stockCategories, setStockCategories] = useState([]);
    const stockRequest = useRef(0);
    const [hoveredCell, setHoveredCell] = useState(null);

    const [alertConfig, setAlertConfig] = useState({ show: false, type: "error", message: "" });
    const [stores, setStores] = useState([]); 

    const fileInputRef = useRef(null);
    const [isImporting, setIsImporting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [categoryError, setCategoryError] = useState("");
    const [productError, setProductError] = useState("");
    const [sendError, setSendError] = useState("");
    const [historyError, setHistoryError] = useState("");

    const handleExportCSV = async () => {
        if (!canManage || isExporting) return;
        setIsExporting(true);
        let url;
        try {
            const res = await api.get("", { params: { action: "export_csv_global_stock", month: monthFilter }, responseType: "blob" });
            const blob = res.data instanceof Blob ? res.data : new Blob([res.data]);
            const type = String(res.headers?.["content-type"] || blob.type).toLowerCase().split(";")[0];
            if (!["text/csv", "application/csv"].includes(type)) {
                let message = "Server tidak mengirim file CSV yang valid. Coba lagi.";
                try { message = JSON.parse(await blob.text()).message || message; } catch { /* Respons HTML/teks bukan file CSV. */ }
                throw new Error(message);
            }
            url = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `Global_Stock_${monthFilter}.csv`;
            document.body.appendChild(link);
            try { link.click(); } finally { link.remove(); }
        } catch (error) {
            setAlertConfig({ show: true, type: "error", message: await stockError(error, "Gagal mengekspor CSV.") });
        } finally {
            if (url) window.URL.revokeObjectURL(url);
            setIsExporting(false);
        }
    };

    const handleTriggerImport = () => {
        fileInputRef.current.click();
    };

    const handleImportCSV = async (e) => {
        const input = e.target;
        const file = input.files[0];
        if (!canManage || !file || isImporting) return;
        const payload = new FormData();
        payload.append("csv_file", file);
        setIsImporting(true);
        try {
            const res = await api.post("", payload, { params: { action: "import_csv_global_stock" } });
            stockResult(res, "Server tidak mengembalikan hasil impor yang valid.");
            setAlertConfig({ show: true, type: res.data.data?.cache_updated === false ? "warning" : "success", message: res.data.message || "Impor selesai." });
            fetchGlobalStocks(true);
        } catch (err) {
            setAlertConfig({ show: true, type: "error", message: await stockError(err, "Permintaan stok gagal.") });
        } finally {
            input.value = "";
            setIsImporting(false);
        }
    };

    const handleExportExcel = async () => {
        if (!canManage || isExporting) return;
        if (!Object.keys(groupedStocks).length) {
            setAlertConfig({ show: true, type: "warning", message: "Belum ada barang stok untuk diekspor ke Excel." });
            return;
        }
        setIsExporting(true);
        try { await exportGlobalStocksToExcel({ groupedStocks, month: monthFilter }); }
        catch (error) { setAlertConfig({ show: true, type: "error", message: await stockError(error, "Gagal mengekspor Excel.") }); }
        finally { setIsExporting(false); }
    };

    const [historyModalOpen, setHistoryModalOpen] = useState(false);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [deliveriesHistory, setDeliveriesHistory] = useState([]);
    const historyRequest = useRef(0);

    const handleCloseHistory = () => {
        ++historyRequest.current;
        setHistoryModalOpen(false);
    };

    const handleOpenHistory = async () => {
        const request = ++historyRequest.current;
        setHistoryModalOpen(true); setHistoryLoading(true); setHistoryError(""); setDeliveriesHistory([]);
        try {
            const res = await api.get("", { params: { action: "deliveries_global_stock", month: monthFilter } });
            const result = stockResult(res, "Gagal mengambil riwayat pengiriman.");
            if (!Array.isArray(result.data)) throw new Error("Data riwayat pengiriman tidak valid.");
            if (request === historyRequest.current) setDeliveriesHistory(result.data);
        } catch (error) {
            const message = await stockError(error, "Gagal mengambil riwayat pengiriman.");
            if (request === historyRequest.current) setHistoryError(message);
        } finally { if (request === historyRequest.current) setHistoryLoading(false); }
    };

    const handleMonthChange = (event) => {
        const month = event.target.value;
        if (!getDaysInMonth(month) || month === monthFilter) return;
        ++stockRequest.current;
        handleCloseHistory();
        setGroupedStocks({}); setStockCategories([]); setHoveredCell(null);
        setMonthFilter(month);
    };

    const [sendModalOpen, setSendModalOpen] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const sendPending = useRef(false);
    const [destinationProducts, setDestinationProducts] = useState([]);
    const [loadingDestProducts, setLoadingDestProducts] = useState(false);
    const [sendForm, setSendForm] = useState(() => ({
        to_store_id: "", global_stock_id: "", to_global_stock_id: "", date: getTodayDate("Asia/Jakarta"), qty: ""
    }));

    const handleOpenSendStock = () => {
        setSendError("");
        setSendForm({ to_store_id: "", global_stock_id: "", to_global_stock_id: "", date: getTodayDate("Asia/Jakarta"), qty: "" });
        setDestinationProducts([]);
        setSendModalOpen(true);
    };

    useEffect(() => {
        let active = true;
        const fetchDestinationProducts = async () => {
            setDestinationProducts([]);
            if (!sendModalOpen || !sendForm.to_store_id) { setLoadingDestProducts(false); return; }
            setLoadingDestProducts(true);
            try {
                const res = await api.get("", { params: { action: "global_stocks_by_store", store_id: sendForm.to_store_id } });
                const result = stockResult(res, "Gagal memuat barang cabang tujuan.");
                if (!Array.isArray(result.data)) throw new Error("Data barang tujuan tidak valid.");
                if (active) setDestinationProducts(result.data);
            } catch (error) {
                if (active) setSendError(await stockError(error, "Gagal memuat barang cabang tujuan."));
            } finally { if (active) setLoadingDestProducts(false); }
        };
        fetchDestinationProducts();
        return () => { active = false; };
    }, [sendForm.to_store_id, sendModalOpen]);

    const handleSubmitSendStock = async (e) => {
        e.preventDefault();
        if (sendPending.current) return;
        sendPending.current = true;
        setIsSending(true); setSendError("");
        try {
            const payload = new FormData();
            payload.append("global_stock_id", sendForm.global_stock_id); payload.append("to_store_id", sendForm.to_store_id); payload.append("to_global_stock_id", sendForm.to_global_stock_id); payload.append("qty", sendForm.qty); payload.append("date", sendForm.date);
            const res = await api.post("", payload, { params: { action: "send_global_stock" } });
            stockResult(res, "Gagal mengirim stok.");
            setSendModalOpen(false); fetchGlobalStocks(true);
            if (res.data.data?.cache_updated === false) setAlertConfig({ show: true, type: "warning", message: res.data.message });
        } catch (err) { setSendError(await stockError(err, "Gagal mengirim stok.")); }
        finally { sendPending.current = false; setIsSending(false); }
    };

    const localProductsOptions = useMemo(() => {
        const options = [];
        Object.keys(groupedStocks).forEach(cat => {
            Object.keys(groupedStocks[cat]).forEach(prodName => {
                const variations = groupedStocks[cat][prodName];
                Object.keys(variations).forEach(id => {
                    const p = variations[id]; options.push({ value: p.id, label: `${p.name} ${p.size && p.size !== "-" ? `(${p.size})` : ""}` });
                });
            });
        });
        return options;
    }, [groupedStocks]);

    const [updateModalOpen, setUpdateModalOpen] = useState(false);
    const [dailyStockError, setDailyStockError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedCell, setSelectedCell] = useState(null);
    const [updateForm, setUpdateForm] = useState({ stock_in: 0, stock_out: 0 });

    const [categoryModalOpen, setCategoryModalOpen] = useState(false);
    const [isCategorySubmitting, setIsCategorySubmitting] = useState(false);
    const [categoryForm, setCategoryForm] = useState({ id: "", name: "" });

    const [productModalOpen, setProductModalOpen] = useState(false);
    const [isProductSubmitting, setIsProductSubmitting] = useState(false);
    const [productForm, setProductForm] = useState({ id: "", name: "", size: "", price: 0, category_id: "" });

    useEffect(() => {
        if (!canManage) { setCategoryModalOpen(false); setProductModalOpen(false); }
    }, [canManage]);

    const fetchGlobalStocks = async (force = false) => {
        const request = ++stockRequest.current;
        if (force) clearGlobalStocksCache();
        setLoading(true);
        try {
            const data = await getCachedGlobalStocks(monthFilter, (fresh) => {
                if (request === stockRequest.current) setGroupedStocks(fresh || {});
            }, (categories) => {
                if (request === stockRequest.current) setStockCategories(categories);
            });
            if (request === stockRequest.current) setGroupedStocks(data || {});
        } catch (error) {
            if (request === stockRequest.current) setAlertConfig({ show: true, type: "error", message: error.response?.data?.message || error.message || "Gagal memuat data stok." });
        } finally {
            if (request === stockRequest.current) setLoading(false);
        }
    };

    const fetchStores = async () => {
        try {
            const res = await getCachedStoreNames((fresh) => {
                setStores(fresh || []);
            });
            setStores(res || []);
        } catch (err) { setAlertConfig({ show: true, type: "error", message: await stockError(err, "Gagal memuat daftar cabang.") }); }
    };

    useEffect(() => { fetchGlobalStocks(); }, [monthFilter]); 
    useEffect(() => { fetchStores(); }, []);

    const handleCellClick = (details, day, sm, sk, type) => {
        if (day < 1 || day > getDaysInMonth(monthFilter)) return;
        const fullDate = `${monthFilter}-${String(day).padStart(2, "0")}`;
        const daily = details.daily?.[day];
        const hasTransferData = ["transfer_in", "transfer_out"].every(key => daily?.[key] !== undefined && Number.isFinite(Number(daily[key])));
        const transferIn = hasTransferData ? Number(daily.transfer_in) : 0;
        const transferOut = hasTransferData ? Number(daily.transfer_out) : 0;
        setSelectedCell({
            global_stock_id: details.id, productName: `${details.name} ${details.size && details.size !== "-" ? `(${details.size})` : ""}`,
            day, fullDate, stockMode: hasTransferData ? "manual" : "total", transferIn, transferOut
        });
        setUpdateForm({ stock_in: Math.max(0, rapihkanAngka(Number(sm || 0) - transferIn)), stock_out: Math.max(0, rapihkanAngka(Number(sk || 0) - transferOut)) });
        setDailyStockError("");
        setUpdateModalOpen(true);
        setTimeout(() => {
            const inputName = type === 'in' ? 'stock_in' : 'stock_out';
            const inputEl = document.querySelector(`input[name="${inputName}"]`);
            if (inputEl) { inputEl.focus(); if (typeof inputEl.select === 'function') inputEl.select(); }
        }, 150);
    };

    const handleUpdateDailyStock = async (e) => {
        e.preventDefault(); setIsSubmitting(true); setDailyStockError("");
        try {
            const payload = new FormData(); payload.append("global_stock_id", selectedCell.global_stock_id); payload.append("date", selectedCell.fullDate); payload.append("stock_mode", selectedCell.stockMode); payload.append("stock_in", updateForm.stock_in || 0); payload.append("stock_out", updateForm.stock_out || 0);
            const res = await api.post("", payload, { params: { action: "update_daily_global_stock" } });
            stockResult(res, "Gagal memperbarui stok harian.");
            setUpdateModalOpen(false); clearGlobalStocksCache(); fetchGlobalStocks();
            if (res.data.data?.cache_updated === false) setAlertConfig({ show: true, type: "warning", message: res.data.message });
        } catch (err) { setDailyStockError(await stockError(err, "Gagal memperbarui stok harian.")); }
        finally { setIsSubmitting(false); }
    };

    const handleOpenAddCategory = () => { setCategoryError(""); setCategoryForm({ id: "", name: "" }); setCategoryModalOpen(true); };
    const handleOpenEditCategory = (id, name) => { setCategoryError(""); setCategoryForm({ id, name }); setCategoryModalOpen(true); };
    const handleDeleteCategory = async (id, name) => {
        if (window.confirm(`PERINGATAN KRITIS!\n\nApakah Anda yakin ingin menghapus kategori "${name.toUpperCase()}"?`)) {
            try {
                const payload = new FormData(); payload.append("id", id);
                const res = await api.post("", payload, { params: { action: "delete_category_global_stock" } });
                if (!res.data?.success) throw new Error(res.data?.message || "Gagal menghapus kategori.");
                fetchGlobalStocks(true);
                if (res.data.data?.cache_updated === false) setAlertConfig({ show: true, type: "warning", message: res.data.message });
            } catch (err) { setAlertConfig({ show: true, type: "error", message: await stockError(err, "Permintaan stok gagal.") }); }
        }
    };
    const handleSubmitCategory = async (e) => {
        e.preventDefault(); setIsCategorySubmitting(true); setCategoryError("");
        try {
            const payload = new FormData(); payload.append("name", categoryForm.name);
            if (categoryForm.id) payload.append("id", categoryForm.id);
            const action = categoryForm.id ? "update_category_global_stock" : "create_category_global_stock";
            const res = await api.post("", payload, { params: { action: action } });
            stockResult(res, "Gagal menyimpan kategori.");
            setCategoryModalOpen(false); fetchGlobalStocks(true);
            if (res.data.data?.cache_updated === false) setAlertConfig({ show: true, type: "warning", message: res.data.message });
        } catch (err) { setCategoryError(await stockError(err, "Penyimpanan stok gagal.")); }
        finally { setIsCategorySubmitting(false); }
    };

    const handleOpenAddProduct = (categoryId) => { setProductError(""); setProductForm({ id: "", name: "", size: "", price: 0, category_id: categoryId }); setProductModalOpen(true); };
    const handleOpenEditProduct = (details) => { setProductError(""); setProductForm({ id: details.id, name: details.name || "", size: details.size || "", price: details.price || 0, category_id: details.global_stock_category_id || "" }); setProductModalOpen(true); };
    const handleDeleteProduct = async (details) => {
        if (window.confirm(`PERINGATAN!\n\nApakah Anda yakin ingin menghapus produk "${details.name}"?`)) {
            try {
                const payload = new FormData(); payload.append("id", details.id);
                const res = await api.post("", payload, { params: { action: "delete_global_stock" } });
                if (!res.data?.success) throw new Error(res.data?.message || "Gagal menghapus barang.");
                fetchGlobalStocks(true);
                if (res.data.data?.cache_updated === false) setAlertConfig({ show: true, type: "warning", message: res.data.message });
            } catch (err) { setAlertConfig({ show: true, type: "error", message: await stockError(err, "Permintaan stok gagal.") }); }
        }
    };
    const handleSubmitProduct = async (e) => {
        e.preventDefault(); setIsProductSubmitting(true); setProductError("");
        try {
            const payload = new FormData(); payload.append("name", productForm.name); payload.append("size", productForm.size); payload.append("price", productForm.price); payload.append("category_id", productForm.category_id);
            if (productForm.id) payload.append("id", productForm.id);
            const action = productForm.id ? "update_global_stock" : "create_global_stock";
            const res = await api.post("", payload, { params: { action: action } });
            stockResult(res, "Gagal menyimpan barang.");
            setProductModalOpen(false); fetchGlobalStocks(true);
            if (res.data.data?.cache_updated === false) setAlertConfig({ show: true, type: "warning", message: res.data.message });
        } catch (err) { setProductError(await stockError(err, "Penyimpanan stok gagal.")); }
        finally { setIsProductSubmitting(false); }
    };

    const categoryList = useMemo(() => {
        const categories = new Map(stockCategories.map(category => [String(category.id), { id: category.id, name: category.name }]));
        // Tetap tampilkan barang ketika cache atau backend lama belum menyertakan daftar kategori.
        Object.entries(groupedStocks).forEach(([name, products]) => {
            Object.values(products).forEach(variations => Object.values(variations).forEach(item => {
                const id = item.global_stock_category_id;
                if (id && !categories.has(String(id))) categories.set(String(id), { id, name });
            }));
        });
        return [...categories.values()];
    }, [stockCategories, groupedStocks]);

    const daysInMonth = useMemo(() => Array.from({ length: getDaysInMonth(monthFilter) }, (_, i) => i + 1), [monthFilter]);
    const renderTableHeaders = () => (
        <thead>
            <tr>
                <th rowSpan={2} className="global-stock-sticky global-stock-sticky-no" style={{ padding: "12px", border: "1px solid var(--border)", backgroundColor: "var(--bg-body)", width: "40px" }}>No</th>
                <th rowSpan={2} className="global-stock-sticky global-stock-sticky-item" style={{ padding: "12px", border: "1px solid var(--border)", backgroundColor: "var(--bg-body)", minWidth: "200px" }}>Item</th>
                <th rowSpan={2} style={{ padding: "12px", border: "1px solid var(--border)", backgroundColor: "var(--bg-body)", width: "110px" }}>Harga</th>
                {canManage && <th rowSpan={2} style={{ padding: "12px", border: "1px solid var(--border)", backgroundColor: "var(--bg-body)", width: "70px" }}>Aksi</th>}
                <th rowSpan={2} style={{ padding: "12px 6px", border: "1px solid var(--border)", backgroundColor: "var(--bg-body)", whiteSpace: "normal", width: "60px", lineHeight: "1.2" }}>Stok<br/>Awal</th>
                <th colSpan={daysInMonth.length} style={{ padding: "8px", border: "1px solid var(--border)", backgroundColor: "var(--bg-body)", textAlign: "center" }}>Tanggal (M: Masuk, K: Keluar)</th>
                <th rowSpan={2} style={{ padding: "12px 6px", border: "1px solid var(--border)", backgroundColor: "var(--bg-body)", whiteSpace: "normal", width: "60px", lineHeight: "1.2" }}>Stok<br/>Akhir</th>
            </tr>
            <tr>
                {daysInMonth.map(day => (
                    <th key={day} className={`global-stock-date-header ${hoveredCell?.day === day ? "global-stock-day-active" : ""}`} style={{ padding: "0", border: "1px solid var(--border)", backgroundColor: "var(--bg-body)", minWidth: "40px" }}>
                        <div style={{ textAlign: "center", borderBottom: "1px solid var(--border)", padding: "4px", backgroundColor: "rgba(0,0,0,0.02)" }}>{day}</div>
                        <div style={{ display: "flex", fontSize: "11px" }}>
                            <div style={{ flex: 1, padding: "4px 2px", borderRight: "1px solid var(--border)", color: "var(--success)" }}>M</div>
                            <div style={{ flex: 1, padding: "4px 2px", color: "var(--danger)" }}>K</div>
                        </div>
                    </th>
                ))}
            </tr>
        </thead>
    );

    return (
        <div style={{ display: "flex", flexDirection: "column", width: "100%", maxWidth: "100vw", boxSizing: "border-box", paddingBottom: "40px" }}>
            <Header 
                title="Global Stocks" 
                subtitle="Pantau pergerakan masuk dan keluar stok global (Bulanan)." 
                actions={
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <Button variant="secondary" icon={<Icon name="refresh" />} onClick={() => fetchGlobalStocks(true)} disabled={loading || isSubmitting || isSending || isCategorySubmitting || isProductSubmitting}>
                            Refresh
                        </Button>
                        {canManage && <>
                        <Button variant="secondary" icon={<Icon name="download" />} onClick={handleExportCSV} disabled={isExporting}>
                            Export CSV
                        </Button>
                        <Button variant="secondary" icon={<Icon name="upload" />} onClick={handleTriggerImport} disabled={isImporting}>
                            {isImporting ? "Mengimpor..." : "Import CSV"}
                        </Button>
                        <Button variant="success" icon={<Icon name="excel" />} onClick={handleExportExcel} disabled={isExporting}>
                            Export Excel
                        </Button>
                        </>}
                        <Button variant="secondary" icon={<Icon name="history" />} onClick={handleOpenHistory}>
                            Riwayat
                        </Button>
                        <Button variant="info" icon={<Icon name="send" />} onClick={handleOpenSendStock}>
                            Kirim Stok
                        </Button>
                        {canManage && <Button variant="primary" icon={<Icon name="add" />} onClick={handleOpenAddCategory}>
                            Kategori
                        </Button>}
                    </div>
                }
            />

            <input 
                type="file" 
                ref={fileInputRef} 
                style={{ display: 'none' }} 
                accept=".csv"
                disabled={isImporting || !canManage}
                onChange={handleImportCSV} 
            />
            
            {alertConfig.show && (
                <div style={{ padding: "0 24px" }}>
                    <Alert type={alertConfig.type} message={alertConfig.message} onClose={() => setAlertConfig({ ...alertConfig, show: false, message: "" })} />
                </div>
            )}

            <div style={{ display: "flex", gap: "16px", alignItems: "flex-end" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <label style={{ fontSize: "14px", fontWeight: "600", color: "var(--text)" }}>Bulan & Tahun</label>
                    <input type="month" required min="1000-01" max="9999-12" value={monthFilter} onChange={handleMonthChange} style={{ padding: "10px 16px", borderRadius: "var(--radius)", border: "1px solid var(--border)", backgroundColor: "var(--bg-content)", color: "var(--text)", outline: "none", fontSize: "14px" }} />
                </div>
                {loading && <span style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "10px" }}><Icon name="sync" /> Memuat data...</span>}
            </div>

            <div style={{ padding: "24px 0" }}>
                {categoryList.length === 0 && !loading ? (
                    <div style={{ textAlign: "center", color: "var(--text-muted)", background: "var(--bg-content)", border: "1px solid var(--border)", borderRadius: "var(--radius)" }}>
                        Belum ada kategori stok.
                    </div>
                ) : (
                    categoryList.map(({ id: categoryId, name: categoryName }) => {
                        const categoryProducts = groupedStocks[categoryName] || {};
                        const items = Object.values(categoryProducts).flatMap(variations => Object.values(variations))
                            .filter(item => String(item.global_stock_category_id) === String(categoryId));
                        return (
                            <div key={categoryId} className="global-stock-category" style={{ marginBottom: "32px", background: "var(--bg-content)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "16px" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: "16px" }}>
                                    <h3 style={{ margin: 0, color: "var(--text)", fontWeight: "700" }}>
                                        Kategori: <span style={{ color: "var(--primary)" }}>{categoryName.toUpperCase()}</span>
                                    </h3>
                                    {canManage && categoryId && (
                                        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                                            <Button
                                                onClick={() => handleOpenAddProduct(categoryId)}>
                                                <Icon name="add"/>Produk
                                            </Button>
                                            <Button
                                                variant="warning"
                                                onClick={() => handleOpenEditCategory(categoryId, categoryName)}>
                                                <Icon name="edit"/> Edit Kategori
                                            </Button>
                                            <Button
                                                onClick={() => handleDeleteCategory(categoryId, categoryName)}>
                                                <Icon name="delete" /> Hapus Kategori
                                            </Button>
                                        </div>
                                    )}
                                </div>
                                {items.length === 0 ? <p style={{ padding: "12px 0", fontSize: 13, color: "var(--text-secondary)" }}>Belum ada barang di kategori ini.</p> : <div className="global-stocks-table-scroll">
                                    <table className="global-stocks-table">
                                        {renderTableHeaders()}
                                        <tbody>
                                            {items.map((details, index) => <StockRow
                                                key={details.id}
                                                productDetails={details}
                                                index={index + 1}
                                                daysInMonth={daysInMonth}
                                                monthFilter={monthFilter}
                                                hoveredCell={hoveredCell}
                                                onHover={(rowIndex, day, type) => setHoveredCell({ rowIndex, day, type })}
                                                canManage={canManage}
                                                onEdit={handleOpenEditProduct}
                                                onDelete={handleDeleteProduct}
                                                onCellClick={handleCellClick}
                                            />)}
                                        </tbody>
                                    </table>
                                </div>}
                            </div>
                        );
                    })
                )}
            </div>

            <Modal open={sendModalOpen} onClose={() => setSendModalOpen(false)} title="Kirim Barang ke Toko Lain" size="md">
                {sendError && <p role="alert" className="global-stock-error">{sendError}</p>}
                <form onSubmit={handleSubmitSendStock}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "24px" }}>
                        
                        <Select
                            labelPosition="top"
                            name="global_stock_id"
                            label="Barang yang akan dikirim"
                            value={sendForm.global_stock_id}
                            onChange={(e) => setSendForm({ ...sendForm, global_stock_id: e.target.value })}
                            options={localProductsOptions}
                            placeholder="-- Pilih Produk Asal --"
                            required
                        />

                        <Select
                            labelPosition="top"
                            name="to_store_id"
                            label="Toko Tujuan"
                            value={sendForm.to_store_id}
                            onChange={(e) => { setSendError(""); setSendForm({ ...sendForm, to_store_id: e.target.value, to_global_stock_id: "" }); }}
                            options={stores.filter(s => String(s.store_id) !== String(session?.store?.store_id || session?.user?.store_id)).map(s => ({ value: s.store_id, label: s.name }))}
                            placeholder="-- Pilih Toko Tujuan --"
                            required
                        />

                        {sendForm.to_store_id && (
                            <Select
                                labelPosition="top"
                                name="to_global_stock_id"
                                label="Diterima di tujuan sebagai barang"
                                value={sendForm.to_global_stock_id}
                                onChange={(e) => setSendForm({ ...sendForm, to_global_stock_id: e.target.value })}
                                options={[
                                    { value: "NEW", label: "🌟 -- BUAT BARU OTOMATIS -- 🌟" },
                                    ...destinationProducts.map(p => ({ 
                                        value: p.id, 
                                        label: `${p.category_name} - ${p.name} ${p.size && p.size !== "-" ? `(${p.size})` : ""}` 
                                    }))
                                ]}
                                placeholder={loadingDestProducts ? "Memuat produk..." : "-- Pilih Produk Tujuan --"}
                                required
                            />
                        )}

                        <div style={{ display: "flex", gap: "12px" }}>
                            <div style={{ flex: 1 }}>
                                <Input
                                    labelPosition="top"
                                    name="date"
                                    type="date"
                                    label="Tanggal Kirim"
                                    value={sendForm.date}
                                    onChange={(e) => setSendForm({ ...sendForm, date: e.target.value })}
                                    required
                                />
                            </div>
                            <div style={{ flex: 1 }}>
                                <Input
                                    labelPosition="top"
                                    name="qty"
                                    type="number"
                                    label="Quantity (Qty)"
                                    value={sendForm.qty}
                                    onChange={(e) => setSendForm({ ...sendForm, qty: e.target.value })}
                                    required
                                />
                            </div>
                        </div>

                    </div>
                    
                    <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                        <Button type="button" variant="secondary" onClick={() => setSendModalOpen(false)}>Batal</Button>
                        <Button type="submit" variant="info" disabled={isSending} icon={<Icon name={isSending ? "hourglass_empty" : "send"} />}>
                            {isSending ? "Mengirim..." : "Kirim Stok"}
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal open={historyModalOpen} onClose={handleCloseHistory} title={`Riwayat Pengiriman & Penerimaan Stok (${monthFilter})`} size="lg">
                {historyError && <><p role="alert" className="global-stock-error">{historyError}</p><Button size="sm" onClick={handleOpenHistory} disabled={historyLoading}>Coba lagi</Button></>}
                    {historyLoading ? (
                        <div style={{ textAlign: "center", padding: "24px", color: "var(--text-muted)" }}><Icon name="sync" /> Memuat data riwayat...</div>
                    ) : (
                        <Table
                            id="table-delivery-history"
                            size="sm"
                            showNumber={true}
                            rowKey="id"
                            columns={[
                                { key: "date", title: "Tanggal", render: (row) => <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{row.date}</span> },
                                { key: "status", title: "Status", render: (row) => <span style={{ fontWeight: "bold", color: "var(--primary)" }}>Pengiriman / Penerimaan</span> },
                                { key: "toko", title: "Toko Terkait", render: (row) => <span style={{ fontSize: "12px" }}>Dari: <strong>{row.from_store}</strong><br/>Ke: <strong>{row.to_store}</strong></span> },
                                { key: "produk", title: "Produk & Ukuran", render: (row) => <span><strong>{row.item_name}</strong> {row.item_size && row.item_size !== "-" ? `(${row.item_size})` : ""}</span> },
                                { key: "qty", title: "Qty", render: (row) => <strong style={{ color: "var(--success)" }}>{row.qty}</strong> }
                            ]}
                            rows={deliveriesHistory}
                        />
                    )}
            </Modal>

            <Modal open={canManage && categoryModalOpen} onClose={() => setCategoryModalOpen(false)} title={categoryForm.id ? "Edit Kategori" : "Tambah Kategori Baru"} size="sm">
                {categoryError && <p role="alert" className="global-stock-error">{categoryError}</p>}
                <form onSubmit={handleSubmitCategory}><div style={{ marginBottom: "24px" }}><Input labelPosition="top" name="name" type="text" label="Nama Kategori" placeholder="Contoh: ATEXCO..." value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} required /></div><div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}><Button type="button" variant="secondary" onClick={() => setCategoryModalOpen(false)}>Batal</Button><Button type="submit" variant="primary" disabled={isCategorySubmitting} icon={<Icon name={isCategorySubmitting ? "hourglass_empty" : "save"} />}>Simpan Kategori</Button></div></form>
            </Modal>

            <Modal open={canManage && productModalOpen} onClose={() => setProductModalOpen(false)} title={productForm.id ? "Edit Produk" : "Tambah Produk Baru"} size="md">
                {productError && <p role="alert" className="global-stock-error">{productError}</p>}
                <form onSubmit={handleSubmitProduct}><div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "24px" }}><Input labelPosition="top" name="name" type="text" label="Nama Produk" placeholder="Contoh: Protectpaper..." value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required /><div style={{ display: "flex", gap: "12px" }}><div style={{ flex: 1 }}><Input labelPosition="top" name="size" type="text" label="Ukuran (Size)" placeholder="Contoh: 1.2, roll, -" value={productForm.size} onChange={(e) => setProductForm({ ...productForm, size: e.target.value })} /></div><div style={{ flex: 1 }}><Input labelPosition="top" name="price" type="number" label="Harga (Opsional)" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} /></div></div></div><div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}><Button type="button" variant="secondary" onClick={() => setProductModalOpen(false)}>Batal</Button><Button type="submit" variant="primary" disabled={isProductSubmitting} icon={<Icon name={isProductSubmitting ? "hourglass_empty" : "save"} />}>Simpan Produk</Button></div></form>
            </Modal>

            <Modal open={updateModalOpen} onClose={() => setUpdateModalOpen(false)} title="Update Stok Harian" size="sm">
                <form onSubmit={handleUpdateDailyStock}>
                    <div style={{ marginBottom: "20px", padding: "12px", backgroundColor: "var(--bg-body)", border: "1px solid var(--border)", borderRadius: "8px" }}><div style={{ marginBottom: "8px" }}><span style={{ color: "var(--text-muted)", fontSize: "13px" }}>Produk:</span><br/><strong>{selectedCell?.productName}</strong></div><div><span style={{ color: "var(--text-muted)", fontSize: "13px" }}>Tanggal:</span><br/><strong>{selectedCell?.fullDate}</strong></div></div>
                    {dailyStockError && <p role="alert" className="global-stock-error">{dailyStockError}</p>}
                    {selectedCell?.stockMode === "manual" && <div className="global-stock-transfers">
                        <strong>Pengiriman antar cabang</strong>
                        <div><span>Diterima: <b>{selectedCell.transferIn}</b></span><span>Dikirim: <b>{selectedCell.transferOut}</b></span></div>
                        <small>Otomatis dari pengiriman, tidak diubah melalui form ini.</small>
                    </div>}
                    <div style={{ display: "flex", gap: "12px", marginBottom: "16px" }}>
                        <div style={{ flex: 1 }}><Input labelPosition="top" name="stock_in" type="number" min="0" step="any" label={selectedCell?.stockMode === "manual" ? "Masuk manual (M)" : "Total masuk (M)"} value={updateForm.stock_in} onChange={(e) => setUpdateForm({ ...updateForm, stock_in: e.target.value })} /></div>
                        <div style={{ flex: 1 }}><Input labelPosition="top" name="stock_out" type="number" min="0" step="any" label={selectedCell?.stockMode === "manual" ? "Keluar manual (K)" : "Total keluar (K)"} value={updateForm.stock_out} onChange={(e) => setUpdateForm({ ...updateForm, stock_out: e.target.value })} /></div>
                    </div>
                    {selectedCell?.stockMode === "manual" && <div className="global-stock-daily-total">
                        <span>Total masuk: <b>{rapihkanAngka(Number(updateForm.stock_in || 0) + selectedCell.transferIn)}</b></span>
                        <span>Total keluar: <b>{rapihkanAngka(Number(updateForm.stock_out || 0) + selectedCell.transferOut)}</b></span>
                    </div>}
                    <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}><Button type="button" variant="secondary" onClick={() => setUpdateModalOpen(false)}>Batal</Button><Button type="submit" variant="primary" disabled={isSubmitting} icon={<Icon name={isSubmitting ? "hourglass_empty" : "save"} />}>Simpan Stok</Button></div>
                </form>
            </Modal>
        </div>
    );
}
