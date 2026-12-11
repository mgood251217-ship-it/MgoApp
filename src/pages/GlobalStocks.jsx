import { useEffect, useState, useMemo, useRef, useCallback, memo } from "react";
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
import { formatRupiah, rapihkanAngka, getTodayDate, getDaysInMonth, getGlobalStockVariant, getGlobalStockUnit, getGlobalStockLabel } from "../services/helpers";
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

const StockRow = memo(({ productDetails, categoryId, index, groupName, groupRowSpan, groupFirst, groupActive, daysInMonth, hoveredCell, onHover, onCellClick }) => {
    const variant = getGlobalStockVariant(productDetails);
    const unit = getGlobalStockUnit(productDetails);
    const itemActive = String(hoveredCell?.stockId) === String(productDetails.id);
    const activeClass = itemActive ? " global-stock-item-active" : "";
    const groupClass = groupActive ? " global-stock-item-active" : "";
    const rowBg = index % 2 === 0 ? "rgba(0,0,0,0.02)" : "var(--bg-content)";

    const renderMovement = (type) => {
        const isIn = type === "M";
        const rowActive = itemActive && hoveredCell?.type === type;
        return (
            <tr key={type} data-stock-id={productDetails.id} data-stock-type={type}
                className={`global-stock-movement-row global-stock-row-${isIn ? "in" : "out"}${rowActive ? " global-stock-row-active" : ""}`}
                style={{ backgroundColor: rowBg }}
                onMouseEnter={() => onHover(categoryId, productDetails.id, null, type)}>
                {isIn && <>
                    {groupFirst && <>
                        <td rowSpan={groupRowSpan} className={`global-stock-sticky global-stock-sticky-no${groupClass}`} style={{ padding: "8px", textAlign: "center", verticalAlign: "top", borderRight: "1px solid var(--border)" }}>{index}</td>
                        <th rowSpan={groupRowSpan} scope="rowgroup" className={`global-stock-sticky global-stock-sticky-item global-stock-product-name${groupClass}`}>{groupName}</th>
                    </>}
                    <td rowSpan={2} className={`global-stock-variant${activeClass}`}>{variant !== "" ? variant : "-"}</td>
                    <td rowSpan={2} className={`global-stock-unit${activeClass}`}>{unit}</td>
                    <td rowSpan={2} className={activeClass} style={{ padding: "8px", textAlign: "right", borderRight: "1px solid var(--border)", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", color: "var(--text-muted)", backgroundColor: "rgba(0,0,0,0.05)", padding: "2px 6px", borderRadius: "4px" }}>{formatRupiah(productDetails.price || 0)}</span>
                    </td>
                    <td rowSpan={2} className={`global-stock-opening${activeClass}`} style={{ padding: "8px", textAlign: "center", fontWeight: "bold", borderRight: "1px solid var(--border)" }}>{productDetails.sa_awal || 0}</td>
                </>}
                <th scope="row" className={`global-stock-kind global-stock-${isIn ? "in" : "out"}`} title={isIn ? "Masuk" : "Keluar"}>{type}</th>
                {daysInMonth.map(day => {
                    const dailyData = productDetails.daily?.[day];
                    const stockIn = dailyData?.sm || 0;
                    const stockOut = dailyData?.sk || 0;
                    const value = isIn ? stockIn : stockOut;
                    const columnActive = hoveredCell?.day === day && hoveredCell?.type === type;
                    const tooltip = `${getGlobalStockLabel(productDetails)} - Tanggal ${String(day).padStart(2, "0")}: ${type} (${isIn ? "Masuk" : "Keluar"})`;
                    return <td key={day} className={`global-stock-day-cell${columnActive ? " global-stock-column-active" : ""}`}>
                        <button type="button" className={`global-stock-value global-stock-${isIn ? "in" : "out"}${Number(value) !== 0 ? " global-stock-has-value" : ""}`}
                            aria-label={tooltip} data-tooltip={tooltip}
                            onMouseEnter={() => onHover(categoryId, productDetails.id, day, type)}
                            onFocus={() => onHover(categoryId, productDetails.id, day, type)}
                            onClick={() => onCellClick(productDetails, day, stockIn, stockOut, isIn ? "in" : "out")}>
                            {Number(value) !== 0 ? value : ""}
                        </button>
                    </td>;
                })}
                {isIn && <td rowSpan={2} className={`global-stock-closing${activeClass}`} style={{ padding: "8px", textAlign: "center", fontWeight: "bold", borderLeft: "1px solid var(--border)" }}>{productDetails.sa_akhir || 0}</td>}
            </tr>
        );
    };
    return <>{renderMovement("M")}{renderMovement("K")}</>;
});

export default function GlobalStocks() {
    const session = useSession();
    const canExport = ["ADMIN", "MANAGER"].includes(String(session?.user?.role || "").toUpperCase());
    const [monthFilter, setMonthFilter] = useState(() => getTodayDate("Asia/Jakarta").slice(0, 7));
    const [loading, setLoading] = useState(false);
    const [groupedStocks, setGroupedStocks] = useState({});
    const [stockCategories, setStockCategories] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState("");
    const stockRequest = useRef(0);
    const [hoveredCell, setHoveredCell] = useState(null);
    const handleHover = useCallback((categoryId, stockId, day, type) => {
        setHoveredCell(previous => previous?.categoryId === categoryId && previous?.stockId === stockId && previous?.day === day && previous?.type === type
            ? previous : { categoryId, stockId, day, type });
    }, []);
    const clearHover = useCallback(categoryId => {
        setHoveredCell(previous => String(previous?.categoryId) === String(categoryId) ? null : previous);
    }, []);

    const [alertConfig, setAlertConfig] = useState({ show: false, type: "error", message: "" });
    const [stores, setStores] = useState([]);

    const [isExporting, setIsExporting] = useState(false);
    const [sendError, setSendError] = useState("");
    const [historyError, setHistoryError] = useState("");

    const handleExportExcel = async () => {
        if (!canExport || isExporting) return;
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
        event.currentTarget.blur();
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
    const [destinationStore, setDestinationStore] = useState("");
    const [loadingDestProducts, setLoadingDestProducts] = useState(false);
    const [sendForm, setSendForm] = useState(() => ({
        to_store_id: "", global_stock_id: "", date: getTodayDate("Asia/Jakarta"), qty: ""
    }));

    const handleOpenSendStock = () => {
        setSendError("");
        setSendForm({ to_store_id: "", global_stock_id: "", date: getTodayDate("Asia/Jakarta"), qty: "" });
        setDestinationProducts([]);
        setDestinationStore("");
        setSendModalOpen(true);
    };

    useEffect(() => {
        let active = true;
        const fetchDestinationProducts = async () => {
            setDestinationProducts([]);
            setDestinationStore("");
            if (!sendModalOpen || !sendForm.to_store_id) { setLoadingDestProducts(false); return; }
            setLoadingDestProducts(true);
            setSendError("");
            try {
                const res = await api.get("", { params: { action: "global_stocks_by_store", store_id: sendForm.to_store_id } });
                const result = stockResult(res, "Gagal memuat barang cabang tujuan.");
                if (!Array.isArray(result.data)) throw new Error("Data barang tujuan tidak valid.");
                if (active) { setDestinationProducts(result.data); setDestinationStore(String(sendForm.to_store_id)); }
            } catch (error) {
                const message = await stockError(error, "Gagal memuat barang cabang tujuan.");
                if (active) setSendError(message);
            } finally { if (active) setLoadingDestProducts(false); }
        };
        fetchDestinationProducts();
        return () => { active = false; };
    }, [sendForm.to_store_id, sendModalOpen]);

    const handleSubmitSendStock = async (e) => {
        e.preventDefault();
        if (sendPending.current) return;
        if (!automaticDestination) { setSendError(destinationMessage); return; }
        sendPending.current = true;
        setIsSending(true); setSendError("");
        try {
            const payload = new FormData();
            payload.append("global_stock_id", sendForm.global_stock_id); payload.append("to_store_id", sendForm.to_store_id); payload.append("stock_destination_mode", "global"); payload.append("qty", sendForm.qty); payload.append("date", sendForm.date);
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
                    const p = variations[id]; options.push({ value: p.id, label: getGlobalStockLabel(p), unit_type: getGlobalStockUnit(p), master_id: Number(p.global_stock_master_id) || 0 });
                });
            });
        });
        return options;
    }, [groupedStocks]);

    const sourceProduct = localProductsOptions.find(item => String(item.value) === String(sendForm.global_stock_id));
    const destinationMatches = sourceProduct?.master_id
        ? destinationProducts.filter(item => Number(item.global_stock_master_id) === sourceProduct.master_id) : [];
    const automaticDestination = String(sendForm.to_store_id) === destinationStore && !loadingDestProducts && destinationMatches.length === 1
        && getGlobalStockUnit(destinationMatches[0]) === sourceProduct?.unit_type ? destinationMatches[0] : null;
    const destinationMessage = !sourceProduct ? "Pilih barang yang akan dikirim."
        : !sourceProduct.master_id ? "Barang pengirim belum terhubung ke Master Stok Opname. Hubungkan melalui Center."
        : !sendForm.to_store_id ? "Pilih toko tujuan."
        : loadingDestProducts ? "Memeriksa barang tujuan..."
        : automaticDestination ? `${automaticDestination.category_name} - ${getGlobalStockLabel(automaticDestination)}`
        : "Master stok opname belum terhubung dengan tepat pada toko tujuan. Atur melalui Center > Master Stok Opname.";

    const [updateModalOpen, setUpdateModalOpen] = useState(false);
    const [dailyStockError, setDailyStockError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedCell, setSelectedCell] = useState(null);
    const [updateForm, setUpdateForm] = useState({ stock_in: 0, stock_out: 0 });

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

    const handleCellClick = useCallback((details, day, sm, sk, type) => {
        if (day < 1 || day > getDaysInMonth(monthFilter)) return;
        const fullDate = `${monthFilter}-${String(day).padStart(2, "0")}`;
        const daily = details.daily?.[day];
        const hasTransferData = ["transfer_in", "transfer_out"].every(key => daily?.[key] !== undefined && Number.isFinite(Number(daily[key])));
        const transferIn = hasTransferData ? Number(daily.transfer_in) : 0;
        const transferOut = hasTransferData ? Number(daily.transfer_out) : 0;
        setSelectedCell({
            global_stock_id: details.id, productName: getGlobalStockLabel(details), unitType: getGlobalStockUnit(details),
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
    }, [monthFilter]);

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

    const categoryList = useMemo(() => {
        const categories = new Map(stockCategories.map(category => [String(category.id), { id: category.id, name: category.name }]));
        // Tetap tampilkan barang ketika cache atau backend lama belum menyertakan daftar kategori.
        Object.entries(groupedStocks).forEach(([name, products]) => {
            Object.values(products).forEach(variations => Object.values(variations).forEach(item => {
                const id = item.global_stock_category_id;
                if (id && !categories.has(String(id))) categories.set(String(id), { id, name });
            }));
        });
        const collator = new Intl.Collator("id-ID", { numeric: true, sensitivity: "base" });
        const nameCounts = new Map();
        for (const category of categories.values()) nameCounts.set(category.name, (nameCounts.get(category.name) || 0) + 1);
        return [...categories.values()].map(category => {
            const products = new Map();
            const items = Object.values(groupedStocks[category.name] || {}).flatMap(variations => Object.values(variations));
            for (const item of items) {
                if (String(item.global_stock_category_id) !== String(category.id)) continue;
                const key = String(item.name ?? "").trim().replace(/\s+/g, " ").toUpperCase();
                if (!products.has(key)) products.set(key, { key, name: item.name, variants: [] });
                products.get(key).variants.push(item);
            }
            for (const product of products.values()) product.variants.sort((a, b) => collator.compare(getGlobalStockVariant(a), getGlobalStockVariant(b))
                || collator.compare(getGlobalStockUnit(a), getGlobalStockUnit(b)) || Number(a.id) - Number(b.id));
            return { ...category, label: nameCounts.get(category.name) > 1 ? `${category.name} (#${category.id})` : category.name,
                count: [...products.values()].reduce((total, product) => total + product.variants.length, 0),
                products: [...products.values()].sort((a, b) => collator.compare(a.name, b.name)) };
        });
    }, [stockCategories, groupedStocks]);

    const activeCategory = categoryList.find(category => String(category.id) === selectedCategory) || categoryList[0];
    const selectCategory = (id) => { setSelectedCategory(String(id)); setHoveredCell(null); };

    const daysInMonth = useMemo(() => Array.from({ length: getDaysInMonth(monthFilter) }, (_, i) => i + 1), [monthFilter]);
    const renderTableHeaders = (categoryId) => (
        <thead>
            <tr>
                <th className="global-stock-sticky global-stock-sticky-no" style={{ padding: "12px", border: "1px solid var(--border)", width: "40px" }}>No</th>
                <th className="global-stock-sticky global-stock-sticky-item" style={{ padding: "12px", border: "1px solid var(--border)", minWidth: "160px" }}>Nama</th>
                <th className="global-stock-variant">Varian</th>
                <th className="global-stock-unit">Satuan</th>
                <th style={{ padding: "12px", border: "1px solid var(--border)", width: "110px" }}>Harga</th>
                <th style={{ padding: "12px 6px", border: "1px solid var(--border)", width: "60px", lineHeight: "1.2" }}>Stok<br/>Awal</th>
                <th className="global-stock-kind-header" title="Masuk / Keluar">M/K</th>
                {daysInMonth.map(day => (
                    <th key={day} className={`global-stock-date-header ${String(hoveredCell?.categoryId) === String(categoryId) && hoveredCell?.day === day ? "global-stock-day-active" : ""}`}>{day}</th>
                ))}
                <th style={{ padding: "12px 6px", border: "1px solid var(--border)", width: "60px", lineHeight: "1.2" }}>Stok<br/>Akhir</th>
            </tr>
        </thead>
    );

    return (
        <div style={{ display: "flex", flexDirection: "column", width: "100%", maxWidth: "100vw", boxSizing: "border-box", paddingBottom: "40px" }}>
            <Header
                title="Stok Opname"
                subtitle="Pantau pergerakan masuk dan keluar stok opname (Bulanan)."
                actions={
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <Button variant="secondary" icon={<Icon name="refresh" />} onClick={() => fetchGlobalStocks(true)} disabled={loading || isSubmitting || isSending}>
                            Refresh
                        </Button>
                        {canExport && <Button variant="success" icon={<Icon name="excel" />} onClick={handleExportExcel} disabled={isExporting}>
                            Export Excel
                        </Button>}
                        <Button variant="secondary" icon={<Icon name="history" />} onClick={handleOpenHistory}>
                            Riwayat
                        </Button>
                        <Button variant="info" icon={<Icon name="send" />} onClick={handleOpenSendStock}>
                            Kirim Stok
                        </Button>

                    </div>
                }
            />

            {alertConfig.show && (
                <div style={{ padding: "0 24px" }}>
                    <Alert type={alertConfig.type} message={alertConfig.message} onClose={() => setAlertConfig({ ...alertConfig, show: false, message: "" })} />
                </div>
            )}

            <div style={{ display: "flex", gap: "16px", alignItems: "flex-end" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <label style={{ fontSize: "14px", fontWeight: "600", color: "var(--text)" }}>Bulan & Tahun</label>
                    <input key={monthFilter} type="month" required min="1000-01" max="9999-12" defaultValue={monthFilter} onChange={handleMonthChange} style={{ padding: "10px 16px", borderRadius: "var(--radius)", border: "1px solid var(--border)", backgroundColor: "var(--bg-content)", color: "var(--text)", outline: "none", fontSize: "14px" }} />
                </div>
                {loading && <span style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "10px" }}><Icon name="sync" /> Memuat data...</span>}
            </div>

            <div style={{ padding: "24px 0" }}>
                {categoryList.length === 0 && !loading ? (
                    <div style={{ textAlign: "center", color: "var(--text-muted)", background: "var(--bg-content)", border: "1px solid var(--border)", borderRadius: "var(--radius)" }}>
                        Belum ada kategori stok.
                    </div>
                ) : <>
                    <div role="tablist" aria-label="Kategori stok opname" className="global-stock-category-tabs">
                        {categoryList.map((category, index) => {
                            const active = String(category.id) === String(activeCategory?.id);
                            return <button key={category.id} id={`stock-category-tab-${category.id}`} type="button" role="tab"
                                aria-selected={active} aria-controls={`stock-category-panel-${category.id}`} tabIndex={active ? 0 : -1}
                                className={`btn btn-lg btn-${active ? "primary" : "secondary"}`}
                                onClick={() => selectCategory(category.id)}
                                onKeyDown={event => {
                                    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                                    event.preventDefault();
                                    const next = event.key === "Home" ? 0 : event.key === "End" ? categoryList.length - 1
                                        : (index + (event.key === "ArrowRight" ? 1 : -1) + categoryList.length) % categoryList.length;
                                    selectCategory(categoryList[next].id);
                                    document.getElementById(`stock-category-tab-${categoryList[next].id}`)?.focus();
                                }}>{category.label} ({category.count})</button>;
                        })}
                    </div>
                    {categoryList.map(({ id: categoryId, label: categoryName, products }) => {
                        const active = String(categoryId) === String(activeCategory?.id);
                        return (
                            <div key={categoryId} id={`stock-category-panel-${categoryId}`} role="tabpanel" aria-labelledby={`stock-category-tab-${categoryId}`} hidden={!active} className="global-stock-category" style={{ background: "var(--bg-content)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "16px" }}>
                                {active && <>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: "16px" }}>
                                    <h3 style={{ margin: 0, color: "var(--text)", fontWeight: "700" }}>
                                        Kategori: <span style={{ color: "var(--primary)" }}>{categoryName.toUpperCase()}</span>
                                    </h3>

                                </div>
                                {products.length === 0 ? <p style={{ padding: "12px 0", fontSize: 13, color: "var(--text-secondary)" }}>Belum ada barang di kategori ini.</p> : <div className="global-stocks-table-scroll">
                                    <table className="global-stocks-table" data-category-id={categoryId}
                                        onMouseLeave={() => clearHover(categoryId)}
                                        onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) clearHover(categoryId); }}>
                                        {renderTableHeaders(categoryId)}
                                        {products.map((product, index) => {
                                            const hover = String(hoveredCell?.categoryId) === String(categoryId) ? hoveredCell : null;
                                            const groupActive = product.variants.some(item => String(item.id) === String(hover?.stockId));
                                            return <tbody key={product.key} className="global-stock-product-group" data-product-name={product.name}>
                                                {product.variants.map((details, variantIndex) => <StockRow
                                                    key={details.id}
                                                    productDetails={details}
                                                    categoryId={categoryId}
                                                    index={index + 1}
                                                    groupName={product.name}
                                                    groupRowSpan={product.variants.length * 2}
                                                    groupFirst={variantIndex === 0}
                                                    groupActive={groupActive}
                                                    daysInMonth={daysInMonth}
                                                    hoveredCell={hover}
                                                    onHover={handleHover}
                                                    onCellClick={handleCellClick}
                                                />)}
                                            </tbody>;
                                        })}
                                    </table>
                                </div>}
                                </>}
                            </div>
                        );
                    })}
                </>}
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
                            onChange={(e) => { setSendError(""); setSendForm({ ...sendForm, global_stock_id: e.target.value }); }}
                            options={localProductsOptions}
                            placeholder="-- Pilih Barang Asal --"
                            required
                        />

                        <Select
                            labelPosition="top"
                            name="to_store_id"
                            label="Toko Tujuan"
                            value={sendForm.to_store_id}
                            onChange={(e) => { setSendError(""); setSendForm({ ...sendForm, to_store_id: e.target.value }); }}
                            options={stores.filter(s => String(s.store_id) !== String(session?.store?.store_id || session?.user?.store_id)).map(s => ({ value: s.store_id, label: s.name }))}
                            placeholder="-- Pilih Toko Tujuan --"
                            required
                        />

                        {sendForm.global_stock_id && <div aria-live="polite" style={{ fontSize: 13, color: automaticDestination ? "var(--text)" : "var(--text-secondary)" }}>
                            <strong>Barang penerima otomatis</strong><p style={{ margin: "4px 0 0" }}>{destinationMessage}</p>
                        </div>}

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
                                    label={`Jumlah (${(localProductsOptions.find(item => String(item.value) === String(sendForm.global_stock_id))?.unit_type || "PCS")})`}
                                    value={sendForm.qty}
                                    onChange={(e) => setSendForm({ ...sendForm, qty: e.target.value })}
                                    required
                                />
                            </div>
                        </div>

                    </div>

                    <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                        <Button type="button" variant="secondary" onClick={() => setSendModalOpen(false)}>Batal</Button>
                        <Button type="submit" variant="info" disabled={isSending || !automaticDestination} icon={<Icon name={isSending ? "hourglass_empty" : "send"} />}>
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
                                { key: "produk", title: "Barang / Varian", render: (row) => <span>{getGlobalStockLabel(row)}</span> },
                                { key: "qty", title: "Qty", render: (row) => <strong style={{ color: "var(--success)" }}>{row.qty}</strong> }
                            ]}
                            rows={deliveriesHistory}
                        />
                    )}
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
                        <div style={{ flex: 1 }}><Input labelPosition="top" name="stock_in" type="number" min="0" step="any" label={`${selectedCell?.stockMode === "manual" ? "Masuk manual" : "Total masuk"} (${selectedCell?.unitType || "PCS"})`} value={updateForm.stock_in} onChange={(e) => setUpdateForm({ ...updateForm, stock_in: e.target.value })} /></div>
                        <div style={{ flex: 1 }}><Input labelPosition="top" name="stock_out" type="number" min="0" step="any" label={`${selectedCell?.stockMode === "manual" ? "Keluar manual" : "Total keluar"} (${selectedCell?.unitType || "PCS"})`} value={updateForm.stock_out} onChange={(e) => setUpdateForm({ ...updateForm, stock_out: e.target.value })} /></div>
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
