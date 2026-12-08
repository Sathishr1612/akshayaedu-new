import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Native <dialog>: focus trap, Esc to close and inert background come from the browser. */
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal(); else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="w-[min(36rem,calc(100vw-1.5rem))] rounded-2xl p-0 shadow-card backdrop:bg-black/50">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2 className="font-head text-lg font-bold">{title}</h2>
        <button onClick={onClose} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-gold-soft" aria-label="Close"><X /></button>
      </div>
      <div className="max-h-[75vh] overflow-y-auto p-5">{open && children}</div>
    </dialog>
  );
}
