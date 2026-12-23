import { useId } from "react";
import "../Input/Input.css";

export default function Textarea({
    name,
    label,
    value,
    onChange,
    placeholder,
    rows = 3,
    required = false,
    disabled = false,
    error,
    className = "",
    style,
    ...rest
}) {
    const id = useId();

    return (
        <div className={`input-wrapper ${className}`} style={style}>
            {label && (
                <label htmlFor={id} className="input-label">
                    {label}
                    {required && <span className="required">*</span>}
                </label>
            )}
            <div className="input-control">
                <textarea
                    id={id}
                    name={name}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    rows={rows}
                    required={required}
                    disabled={disabled}
                    className={`input ${error ? "input-error" : ""}`}
                    {...rest}
                />
                {error && <div className="input-error-text">{error}</div>}
            </div>
        </div>
    );
}
