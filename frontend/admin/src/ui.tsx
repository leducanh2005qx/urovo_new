import { useEffect, useId, useRef, useState, type ReactNode, type InputHTMLAttributes } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  LoaderCircle,
  Search,
  X,
} from 'lucide-react'
import { number } from './api'

export function Title({
  title,
  children,
  sub,
}: {
  title: string
  children?: ReactNode
  sub?: ReactNode
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  )
}
export function IconButton({
  title,
  children,
  onClick,
  disabled,
  danger,
}: {
  title: string
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}) {
  return (
    <button
      type="button"
      className={'icon-btn' + (danger ? ' danger' : '')}
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
export function SearchBox({
  value,
  set,
  hint,
}: {
  value: string
  set: (v: string) => void
  hint: string
}) {
  return (
    <label className="search">
      <Search size={18} />
      <input
        name="search"
        aria-label={hint}
        type="search"
        placeholder={hint + '…'}
        autoComplete="off"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  )
}
export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field">
      <span>
        {label}
        {props.required && <b> *</b>}
      </span>
      <input autoComplete="off" name={props.name ?? label} {...props} />
    </label>
  )
}
export function Busy({ error, reload }: { error?: string; reload?: () => void }) {
  if (error)
    return (
      <div className="empty" role="alert">
        <AlertCircle />
        {error}
        <button className="btn" onClick={reload}>
          Thử lại
        </button>
      </div>
    )
  return (
    <div className="empty" role="status">
      <LoaderCircle className="spin" />
      Đang tải…
    </div>
  )
}
export function Empty({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={30} />
      <strong>{text}</strong>
      {children}
    </div>
  )
}
export function ErrorMessage({ message }: { message?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (message) ref.current?.focus()
  }, [message])
  return message ? (
    <div ref={ref} tabIndex={-1} role="alert" className="error">
      <AlertCircle />
      {message}
    </div>
  ) : null
}
export function Pager({
  page,
  size,
  total,
  set,
}: {
  page: number
  size: number
  total: number
  set: (v: number) => void
}) {
  const last = Math.ceil(total / size)
  if (!total) return null
  const start = Math.max(1, Math.min(page - 2, last - 4))
  return (
    <div className="pager">
      <span>
        {number((page - 1) * size + 1)}–{number(Math.min(page * size, total))} trên {number(total)}
      </span>
      {last > 1 && (
        <div className="row">
          <IconButton title="Trang trước" disabled={page <= 1} onClick={() => set(page - 1)}>
            <ChevronLeft />
          </IconButton>
          {Array.from({ length: Math.min(last, 5) }, (_, i) => start + i).map((n) => (
            <button
              key={n}
              type="button"
              className="icon-btn"
              aria-current={page === n ? 'page' : undefined}
              onClick={() => set(n)}
            >
              {n}
            </button>
          ))}
          <IconButton title="Trang sau" disabled={page >= last} onClick={() => set(page + 1)}>
            <ChevronRight />
          </IconButton>
        </div>
      )}
    </div>
  )
}
type ModalProps = {
  title: string
  close: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  drawer?: boolean
  dirty?: boolean
  busy?: boolean
}
export function Modal({ title, close, children, footer, wide, drawer, dirty, busy }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [discard, setDiscard] = useState(false)
  const dismiss = () => {
    if (!busy) dirty ? setDiscard(true) : close()
  }
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  return (
    <dialog
      ref={ref}
      className={(wide ? 'wide ' : '') + (drawer ? 'drawer' : '')}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        dismiss()
      }}
    >
      <div className="dialog-layout">
        <div className="dialog-head">
          <h2 id={id}>{title}</h2>
          <IconButton title="Đóng" disabled={busy} onClick={dismiss}>
            <X />
          </IconButton>
        </div>
        <div className="dialog-content">{children}</div>
        <div className="dialog-actions">
          <button type="button" className="btn" disabled={busy} onClick={dismiss}>
            {footer ? 'Hủy' : 'Đóng'}
          </button>
          {footer}
        </div>
      </div>
      {discard && (
        <Confirm
          title="Bỏ thay đổi?"
          text="Nội dung chưa lưu sẽ bị mất."
          label="Bỏ thay đổi"
          close={() => setDiscard(false)}
          action={close}
        />
      )}
    </dialog>
  )
}
export function Confirm({
  title,
  text,
  label,
  close,
  action,
  busy,
  error,
}: {
  title: string
  text: string
  label: string
  close: () => void
  action: () => void
  busy?: boolean
  error?: string
}) {
  return (
    <Modal
      title={title}
      close={close}
      busy={busy}
      footer={
        <button type="button" className="btn destructive" disabled={busy} onClick={action}>
          {label}
        </button>
      }
    >
      <p>{text}</p>
      <ErrorMessage message={error} />
    </Modal>
  )
}
export function Submit({
  form,
  busy,
  label = 'Lưu thay đổi',
}: {
  form: string
  busy: boolean
  label?: string
}) {
  return (
    <button type="submit" form={form} className="btn primary" disabled={busy}>
      {busy && <LoaderCircle className="spin" />}
      {busy ? 'Đang lưu…' : label}
    </button>
  )
}
export function Toast() {
  const [message, setMessage] = useState('')
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>
    const show = (e: Event) => {
      setMessage((e as CustomEvent<string>).detail)
      clearTimeout(timeout)
      timeout = setTimeout(() => setMessage(''), 3300)
    }
    window.addEventListener('urovo:notice', show)
    return () => {
      window.removeEventListener('urovo:notice', show)
      clearTimeout(timeout)
    }
  }, [])
  return (
    <div role="status" aria-live="polite" className="toast">
      {message && (
        <>
          <CheckCircle2 />
          {message}
        </>
      )}
    </div>
  )
}
