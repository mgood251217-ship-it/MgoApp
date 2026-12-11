import React, { useEffect, useRef } from "react";
import Icon from "../Icon/Icon";
import Button from "../Button/Button";
import Input from "../Input/Input";

export default function DateFilter({
    startDate,
    endDate,
    onStartDateChange,
    onEndDateChange,
    search,
    onSearchChange,
    searchPlaceholder = "Cari data...",
    onFilter,
    onExport,
    loading
}) {
    const searchInputRef = useRef(null);

    useEffect(() => {
        if (!onSearchChange) return;

        function handleKeyDown(e) {
            if (e.ctrlKey && e.key.toLowerCase() === "k") {
                e.preventDefault();
                searchInputRef.current?.focus();
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [onSearchChange]);

    const handleSearchKeyDown = (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            onFilter?.();
        }
    };

    const handleDateChange = (e, onDateChange) => {
        onDateChange(e.target.value);
        e.currentTarget.blur();
    };

    return (
        <div style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "16px",
            alignItems: "flex-end",
            marginBottom: "24px",
            padding: "16px",
            background: "var(--background)",
            borderRadius: "var(--radius)",
            border: "1px solid var(--border)",
            boxShadow: "0 2px 4px rgba(0,0,0,0.02)"
        }}>
            {onSearchChange && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", flex: "1 1 200px", maxWidth: "300px" }}>
                    <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-muted)" }}>
                        Pencarian
                    </label>
                    <Input
                        ref={searchInputRef}
                        type="text"
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                        onKeyDown={handleSearchKeyDown}
                        placeholder={searchPlaceholder}
                        margin="0"
                    />
                </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-muted)" }}>
                    Tanggal Mulai
                </label>
                <Input
                    key={startDate}
                    type="date"
                    defaultValue={startDate}
                    onChange={(e) => handleDateChange(e, onStartDateChange)}
                    margin="0"
                />
            </div>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-muted)" }}>
                    Tanggal Akhir
                </label>
                <Input
                    key={endDate}
                    type="date"
                    defaultValue={endDate}
                    onChange={(e) => handleDateChange(e, onEndDateChange)}
                    margin="0"
                />
            </div>

            <div style={{ display: "flex", gap: "12px", marginLeft: "auto" }}>
                <Button
                    onClick={onFilter}
                    disabled={loading}
                    icon={<Icon name="filter" />}
                    size="lg"
                >
                    {loading ? "Memuat..." : "Filter"}
                </Button>

                {onExport && (
                    <Button
                        variant="success"
                        onClick={onExport}
                        disabled={loading}
                        icon={<Icon name="excel" />} 
                        size="lg"
                    >
                        Export Excel
                    </Button>
                )}
            </div>
        </div>
    );
}