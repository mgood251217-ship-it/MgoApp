import { useEffect, useMemo, useRef, useState } from "react";
import Button from "../Button/Button";
import Icon from "../Icon/Icon";
import "./ImageUpload.css";

const DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function ImageUpload({
    label = "Gambar",
    value = null,
    onChange,
    multiple = false,
    maxFiles = multiple ? 10 : 1,
    maxFileSize = DEFAULT_MAX_FILE_SIZE,
    accept = "image/*",
    disabled = false,
    buttonLabel,
    helperText,
    required = false,
    showPreview = true,
    renderPicker,
    progress = null,
    imagesOnly = true,
}) {
    const inputRef = useRef(null);
    const [error, setError] = useState("");
    const [dragging, setDragging] = useState(false);
    const files = useMemo(() => {
        if (Array.isArray(value)) return value;
        return value ? [value] : [];
    }, [value]);
    const previews = useMemo(() => showPreview ? files.map((file) => ({
        file,
        url: URL.createObjectURL(file),
    })) : [], [files, showPreview]);

    useEffect(() => () => {
        previews.forEach(({ url }) => URL.revokeObjectURL(url));
    }, [previews]);

    const selectFiles = (fileList) => {
        const selected = Array.from(fileList || []);
        if (!selected.length) return;
        const nextFiles = multiple ? [...files, ...selected] : selected;

        if (nextFiles.length > maxFiles) {
            setError(`Pilih maksimal ${maxFiles} ${imagesOnly ? "gambar" : "file"}.`);
            return;
        }

        if (nextFiles.some((file) => file.size < 1)) {
            setError("File tidak boleh kosong.");
            return;
        }

        const invalidFile = imagesOnly && nextFiles.find((file) => !file.type.startsWith("image/"));
        if (invalidFile) {
            setError("File yang dipilih harus berupa gambar.");
            return;
        }

        const oversizedFile = nextFiles.find((file) => file.size > maxFileSize);
        if (oversizedFile) {
            setError(`Ukuran setiap ${imagesOnly ? "gambar" : "file"} maksimal ${Math.ceil(maxFileSize / (1024 * 1024))} MB.`);
            return;
        }

        setError("");
        onChange?.(multiple ? nextFiles : selected[0]);
    };

    const handleSelect = (event) => {
        selectFiles(event.target.files);
        event.target.value = "";
    };

    const removeFile = (index) => {
        if (disabled) return;
        setError("");
        onChange?.(multiple ? files.filter((_, fileIndex) => fileIndex !== index) : null);
    };

    const openPicker = () => inputRef.current?.click();

    return (
        <div className="image-upload">
            {label && (
                <div className="image-upload-label">
                    {label}
                    {required && <span className="required">*</span>}
                </div>
            )}

            <input
                ref={inputRef}
                className="image-upload-input"
                type="file"
                accept={accept}
                multiple={multiple}
                disabled={disabled}
                onChange={handleSelect}
            />

            {renderPicker ? (
                renderPicker({ openPicker, selectFiles, disabled })
            ) : (
                <div
                    className="image-upload-dropzone"
                    data-dragging={dragging}
                    data-disabled={disabled}
                    onDragOver={(event) => {
                        if (!event.dataTransfer.types.includes("Files")) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = disabled ? "none" : "copy";
                        setDragging(!disabled);
                    }}
                    onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
                    }}
                    onDrop={(event) => {
                        event.preventDefault();
                        setDragging(false);
                        if (!disabled) selectFiles(event.dataTransfer.files);
                    }}
                >
                    <div className="image-upload-dropzone-info">
                        <span className="image-upload-dropzone-icon"><Icon name="cloud_upload" size={26} /></span>
                        <div>
                            <strong>{imagesOnly ? "Tarik gambar ke sini" : "Tarik file ke sini"}</strong>
                            {helperText && <small>{helperText}</small>}
                        </div>
                    </div>
                    <Button
                        type="button"
                        size="lg"
                        variant="secondary"
                        icon={<Icon name="folder" size={16} />}
                        disabled={disabled}
                        onClick={openPicker}
                    >
                        {buttonLabel || (files.length ? "Ganti pilihan" : imagesOnly ? "Pilih gambar" : "Pilih file")}
                    </Button>
                </div>
            )}

            {error && <small className="image-upload-error" role="alert">{error}</small>}

            {progress && (
                <div className="image-upload-progress" role="status">
                    <div className="image-upload-progress-label">
                        <span className={progress.failed ? "image-upload-error" : ""}>{progress.label}</span>
                        {!progress.failed && <strong>{progress.percent}%</strong>}
                    </div>
                    {!progress.failed && (
                        <div
                            className="image-upload-progress-track"
                            role="progressbar"
                            aria-label="Progres upload gambar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={progress.percent}
                        >
                            <div className="image-upload-progress-fill" style={{ width: `${progress.percent}%` }} />
                        </div>
                    )}
                </div>
            )}

            {showPreview && previews.length > 0 && (
                <div className="image-upload-previews">
                    {previews.map(({ file, url }, index) => (
                        <div className="image-upload-preview" key={`${file.name}-${file.lastModified}-${index}`}>
                            <img src={url} alt={file.name || `Gambar ${index + 1}`} />
                            <div className="image-upload-file-info">
                                <span title={file.name}>{file.name}</span>
                                <small>{Math.max(1, Math.ceil(file.size / 1024))} KB</small>
                            </div>
                            {!disabled && (
                                <button
                                    type="button"
                                    className="image-upload-remove"
                                    onClick={() => removeFile(index)}
                                    aria-label={`Hapus ${file.name || `gambar ${index + 1}`}`}
                                    title="Hapus gambar"
                                >
                                    ×
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
