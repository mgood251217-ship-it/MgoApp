import { useEffect, useId, useMemo, useRef, useState } from "react";
import "./CalendarPicker.css";

const MONTHS = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];
const WEEK_DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const pad = value => String(value).padStart(2, "0");

const parseValue = (value, type) => {
    const match = type === "month"
        ? /^(\d{4})-(\d{2})$/.exec(value || "")
        : /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = type === "date" ? Number(match[3]) : 1;
    const date = new Date(year, month, day);
    if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;
    return date;
};

const formatDate = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const formatMonth = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

const displayValue = (value, type) => {
    const date = parseValue(value, type);
    if (!date) return "";
    return type === "month"
        ? `${MONTHS[date.getMonth()]} ${date.getFullYear()}`
        : `${pad(date.getDate())} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

export default function CalendarPicker({
    label,
    name,
    type = "date",
    value,
    onChange,
    required = false,
    disabled = false,
    className = ""
}) {
    const id = useId();
    const wrapperRef = useRef(null);
    const inputRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [viewDate, setViewDate] = useState(() => parseValue(value, type) || new Date());
    const selectedDate = parseValue(value, type);

    useEffect(() => {
        if (!open) return;

        const handlePointerDown = event => {
            if (!wrapperRef.current?.contains(event.target)) setOpen(false);
        };
        const handleKeyDown = event => {
            if (event.key !== "Escape") return;
            setOpen(false);
            inputRef.current?.focus();
        };

        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    const days = useMemo(() => {
        const firstDay = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
        const mondayOffset = (firstDay.getDay() + 6) % 7;
        const firstVisible = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1 - mondayOffset);
        return Array.from({ length: 42 }, (_, index) => {
            const date = new Date(firstVisible);
            date.setDate(firstVisible.getDate() + index);
            return date;
        });
    }, [viewDate]);

    const openPicker = () => {
        if (disabled) return;
        setViewDate(parseValue(value, type) || new Date());
        setOpen(previous => !previous);
    };

    const handleInputKeyDown = event => {
        if (!["Enter", " ", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        openPicker();
    };

    const selectMonth = month => {
        const date = new Date(viewDate.getFullYear(), month, 1);
        onChange(formatMonth(date));
        setOpen(false);
    };

    const selectDate = date => {
        onChange(formatDate(date));
        setOpen(false);
    };

    const moveView = delta => {
        setViewDate(previous => type === "month"
            ? new Date(previous.getFullYear() + delta, previous.getMonth(), 1)
            : new Date(previous.getFullYear(), previous.getMonth() + delta, 1));
    };

    const selectedMonth = selectedDate ? selectedDate.getMonth() : -1;
    const selectedYear = selectedDate ? selectedDate.getFullYear() : -1;
    const today = new Date();

    return (
        <div ref={wrapperRef} className={`calendar-picker ${className}`}>
            {label && <label htmlFor={id} className="calendar-picker-label">{label}{required && <span className="required">*</span>}</label>}
            <input
                ref={inputRef}
                id={id}
                name={name}
                type="text"
                value={displayValue(value, type)}
                readOnly
                required={required}
                disabled={disabled}
                className="calendar-picker-input"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={`${id}-popup`}
                onClick={openPicker}
                onKeyDown={handleInputKeyDown}
            />
            {open && (
                <div id={`${id}-popup`} role="dialog" aria-label={type === "month" ? "Pilih bulan dan tahun" : "Pilih tanggal"} className="calendar-picker-popup">
                    <div className="calendar-picker-header">
                        <button type="button" className="calendar-picker-nav" aria-label={type === "month" ? "Tahun sebelumnya" : "Bulan sebelumnya"} onClick={() => moveView(-1)}>&lt;</button>
                        <strong>{type === "month" ? viewDate.getFullYear() : `${MONTHS[viewDate.getMonth()]} ${viewDate.getFullYear()}`}</strong>
                        <button type="button" className="calendar-picker-nav" aria-label={type === "month" ? "Tahun berikutnya" : "Bulan berikutnya"} onClick={() => moveView(1)}>&gt;</button>
                    </div>

                    {type === "month" ? (
                        <div className="calendar-picker-months">
                            {MONTHS.map((month, index) => (
                                <button
                                    key={month}
                                    type="button"
                                    className={`calendar-picker-month${selectedMonth === index && selectedYear === viewDate.getFullYear() ? " calendar-picker-selected" : ""}`}
                                    onClick={() => selectMonth(index)}
                                >
                                    {month.slice(0, 3)}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <>
                            <div className="calendar-picker-week">
                                {WEEK_DAYS.map(day => <span key={day}>{day}</span>)}
                            </div>
                            <div className="calendar-picker-days">
                                {days.map(day => {
                                    const outside = day.getMonth() !== viewDate.getMonth();
                                    const selected = selectedDate && formatDate(day) === formatDate(selectedDate);
                                    const isToday = formatDate(day) === formatDate(today);
                                    return (
                                        <button
                                            key={formatDate(day)}
                                            type="button"
                                            className={`calendar-picker-day${outside ? " calendar-picker-outside" : ""}${selected ? " calendar-picker-selected" : ""}${isToday ? " calendar-picker-today" : ""}`}
                                            aria-label={displayValue(formatDate(day), "date")}
                                            aria-selected={selected}
                                            onClick={() => selectDate(day)}
                                        >
                                            {day.getDate()}
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
