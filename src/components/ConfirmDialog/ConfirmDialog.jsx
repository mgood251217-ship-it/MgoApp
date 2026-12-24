import { useCallback, useRef, useState } from "react";
import Button from "../Button/Button";
import Icon from "../Icon/Icon";
import Modal from "../Modal/Modal";

export default function useConfirmDialog() {
    const [options, setOptions] = useState(null);
    const resolveRef = useRef(null);

    const confirm = useCallback((config) => {
        resolveRef.current?.(false);
        setOptions({
            title: "Konfirmasi",
            confirmText: "Lanjutkan",
            cancelText: "Batal",
            variant: "danger",
            ...config,
        });

        return new Promise((resolve) => {
            resolveRef.current = resolve;
        });
    }, []);

    const finish = useCallback((accepted) => {
        resolveRef.current?.(accepted);
        resolveRef.current = null;
        setOptions(null);
    }, []);

    const dialog = options ? (
        <Modal open title={options.title} onClose={() => finish(false)} size="sm">
            <div style={{ display: "grid", gap: 20 }}>
                <p style={{ margin: 0, color: "var(--text-secondary)", whiteSpace: "pre-line", lineHeight: 1.5 }}>
                    {options.message}
                </p>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                    <Button type="button" variant="secondary" onClick={() => finish(false)}>
                        {options.cancelText}
                    </Button>
                    <Button
                        type="button"
                        variant={options.variant}
                        icon={<Icon name={options.icon || "warning"} />}
                        onClick={() => finish(true)}
                    >
                        {options.confirmText}
                    </Button>
                </div>
            </div>
        </Modal>
    ) : null;

    return { confirm, confirmDialog: dialog };
}
