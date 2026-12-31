import { useEffect, useState, useMemo } from "react";
import api from "../../api/axios";
import Header from "../../components/Header/Header";
import ReportNav from "../../components/ReportNav/ReportNav";
import DateFilter from "../../components/DateFilter/DateFilter";
import Table from "../../components/Table/Table";
import { getTodayDate } from "../../services/helpers";
import { exportPemakaianBahanExcel } from "../../services/excelService";
import usePageAlert from "../../hooks/usePageAlert";
import { getCachedProductUsed } from "../../services/apiCache";

export default function PemakaianBahan() {
    const { showAlert, alertElement } = usePageAlert();
    const [startDate, setStartDate] = useState(getTodayDate());
    const [endDate, setEndDate] = useState(getTodayDate());
    const [loading, setLoading] = useState(false);
    
    const [pemakaianBahanData, setPemakaianBahanData] = useState([]);

    const fetchPemakaianBahan = async () => {
        setLoading(true);
        try {
            const res = await getCachedProductUsed(startDate, endDate, (fresh) => {
                if (fresh) setPemakaianBahanData(fresh);
            });

            if (res) {
                setPemakaianBahanData(res);
            }
        } catch (error) {
            console.error(error);
            showAlert(error.response?.data?.message || error.message || "Gagal memuat pemakaian bahan.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPemakaianBahan();
    }, []);

    const handleExportExcel = async () => {
        if (pemakaianBahanData.length === 0) {
            showAlert("Tidak ada data pemakaian bahan untuk diexport.");
            return;
        }
        
        try {
            await exportPemakaianBahanExcel({
                pemakaianBahanData,
                startDate,
                endDate
            });
        } catch (error) {
            console.error("Gagal export excel:", error);
            showAlert("Terjadi kesalahan saat melakukan export.");
        }
    };

    const columns = useMemo(() => [
        { 
            key: "nama_barang", 
            title: "Nama Barang",
            render: (row) => <span style={{ fontWeight: "600", color: "var(--text)" }}>{row.nama_barang}</span>
        },
        { 
            key: "satuan", 
            title: "Satuan",
            render: (row) => <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{row.satuan}</span>
        },
        { 
            key: "total_pemakaian", 
            title: "Total Pemakaian",
            render: (row) => (
                <span style={{ fontWeight: "bold", color: "var(--primary)" }}>
                    {Number(row.total_pemakaian).toLocaleString('id-ID', { maximumFractionDigits: 4 })}
                </span>
            )
        }
    ], []);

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
            <Header title="Pemakaian Bahan" subtitle="Ringkasan total pemakaian bahan atau produk." />
            <ReportNav />
            
                <DateFilter 
                    startDate={startDate}
                    endDate={endDate}
                    onStartDateChange={setStartDate}
                    onEndDateChange={setEndDate}
                    onFilter={fetchPemakaianBahan}
                    onExport={handleExportExcel}
                    loading={loading}
                />

            <div style={{ marginTop: "24px", display: "flex", flexDirection: "column", gap: "32px" }}>
                <Table 
                    id="table-pemakaian-bahan"
                    columns={columns}
                    rows={pemakaianBahanData}
                    rowKey="nama_barang"
                    size="md"
                    showNumber={true}
                />

                {pemakaianBahanData.length === 0 && !loading && (
                    <div style={{ textAlign: "center", padding: "40px", color: "var(--text-muted)", background: "var(--surface)", borderRadius: "var(--radius)", border: "1px dashed var(--border)" }}>
                        Tidak ada data pemakaian bahan pada rentang tanggal ini.
                    </div>
                )}
            </div>
        </div>
    );
}
