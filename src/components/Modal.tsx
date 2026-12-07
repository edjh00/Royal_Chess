import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Modal({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    const previousFocus = document.activeElement as HTMLElement | null
    dialog.showModal()
    return () => { dialog.close(); previousFocus?.focus() }
  }, [])
  return <dialog ref={ref} className={`modal ${className}`} aria-labelledby="modal-title" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="flex items-center justify-between gap-4 mb-6">
      <h2 id="modal-title">{title}</h2>
      <button className="icon-button" aria-label="Cerrar" onClick={onClose}><X size={20}/></button>
    </div>
    {children}
  </dialog>
}
