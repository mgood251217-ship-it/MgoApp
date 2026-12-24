import { useEffect, useRef, useState } from "react";
import Modal from "../Modal/Modal";
import "./ImagePreview.css";

export default function ImagePreview({ open, src, alt = "Pratinjau gambar", title = "Pratinjau Gambar", onClose, size = "lg" }) {
    const frameRef = useRef(null);
    const dragRef = useRef(null);
    const [view, setView] = useState({ scale: 1, x: 0, y: 0 });

    useEffect(() => {
        setView({ scale: 1, x: 0, y: 0 });
        dragRef.current = null;
    }, [open, src]);

    const handleWheel = (event) => {
        event.preventDefault();
        if (!frameRef.current) return;

        const bounds = frameRef.current.getBoundingClientRect();
        const pointerX = event.clientX - bounds.left - bounds.width / 2;
        const pointerY = event.clientY - bounds.top - bounds.height / 2;
        const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;

        setView((current) => {
            const scale = Math.min(5, Math.max(1, current.scale * factor));
            if (scale === 1) return { scale: 1, x: 0, y: 0 };

            const ratio = scale / current.scale;
            return {
                scale,
                x: pointerX - (pointerX - current.x) * ratio,
                y: pointerY - (pointerY - current.y) * ratio,
            };
        });
    };

    const handlePointerDown = (event) => {
        if (view.scale <= 1) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    };

    const handlePointerMove = (event) => {
        if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
        const deltaX = event.clientX - dragRef.current.x;
        const deltaY = event.clientY - dragRef.current.y;
        dragRef.current = { ...dragRef.current, x: event.clientX, y: event.clientY };
        setView((current) => ({ ...current, x: current.x + deltaX, y: current.y + deltaY }));
    };

    const stopDragging = (event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        dragRef.current = null;
    };

    if (!src) return null;

    return (
        <Modal open={open} title={title} onClose={onClose} size={size}>
            <div ref={frameRef} className="image-preview-frame" onWheel={handleWheel}>
                <img
                    className="image-preview-image"
                    src={src}
                    alt={alt}
                    draggable={false}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={stopDragging}
                    onPointerCancel={stopDragging}
                    style={{
                        transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
                        cursor: view.scale > 1 ? "grab" : "default",
                    }}
                />
                <span className="image-preview-hint">Scroll untuk zoom · Geser gambar saat diperbesar</span>
            </div>
        </Modal>
    );
}
