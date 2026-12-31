import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { isDemo, useSite, type Inquiry } from './catalog'
import { DemoContact } from './DemoContact'
import { art } from './art'
import { Action, PageHero } from './shared'

const messages: Record<string, string> = {
  productSlug: 'Vui lòng chọn sản phẩm cần báo giá.',
  quantity: 'Nhập số lượng nguyên từ 1 đến 1.000.000.',
  customerName: 'Vui lòng nhập họ tên.',
  email: 'Vui lòng kiểm tra lại địa chỉ thư điện tử.',
}

// Khi đóng gói bản xem thử, Vite loại bỏ biểu mẫu gửi dữ liệu thật.
const ContactForm = isDemo ? DemoContact : LiveContact

function LiveContact({ initial, close }: { initial: Inquiry; close?: () => void }) {
  const { products } = useSite()
  const [kind, setKind] = useState(initial.kind ?? 'consultation')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ticket, setTicket] = useState<number>()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return

    // Tận dụng các ràng buộc HTML, dùng thông báo tiếng Việt dù trình duyệt dùng ngôn ngữ khác.
    const invalid = event.currentTarget.querySelector<
      HTMLInputElement | HTMLSelectElement
    >('input:invalid, select:invalid')
    if (invalid) {
      invalid.focus()
      return setError(messages[invalid.name] ?? 'Vui lòng kiểm tra lại thông tin.')
    }

    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim()
    if (!field('customerName')) return setError('Vui lòng nhập họ tên.')
    if (!field('phone') && !field('email'))
      return setError('Hãy nhập số điện thoại hoặc thư điện tử để chúng tôi liên hệ lại.')
    setBusy(true)
    setError('')
    // Chỉ báo thành công khi máy chủ đã lưu và trả về mã yêu cầu.
    try {
      const response = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          customerName: field('customerName'),
          productSlug: field('productSlug') || null,
          phone: field('phone') || null,
          email: field('email') || null,
          message: field('message'),
          quantity: kind === 'quote' ? Number(field('quantity')) : null,
        }),
      })
      const result = await response.json()
      if (!response.ok || !result.id) {
        setError(result.title ?? 'Không gửi được yêu cầu. Vui lòng kiểm tra thông tin.')
        return
      }
      setTicket(result.id)
    } catch {
      setError('Chưa kết nối được máy chủ. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  if (ticket)
    return (
      <div role="status" className="submitted">
        <CheckCircle2 size={48} />
        <h2>Đã nhận yêu cầu #{ticket}</h2>
        <p>Cảm ơn bạn. Bộ phận tư vấn sẽ liên hệ theo thông tin bạn đã cung cấp.</p>
        {close ? (
          <Action click={close}>Đóng</Action>
        ) : (
          <Action href="/">Về trang chủ</Action>
        )}
      </div>
    )

  return (
    <form noValidate onSubmit={submit} className="request-form">
      <div className="request-kind">
        <button
          type="button"
          onClick={() => setKind('consultation')}
          aria-pressed={kind === 'consultation'}
        >
          Tư vấn
        </button>
        <button
          type="button"
          onClick={() => setKind('quote')}
          aria-pressed={kind === 'quote'}
        >
          Báo giá
        </button>
      </div>
      <label className={kind === 'quote' ? '' : 'wide'}>
        Sản phẩm quan tâm{kind === 'quote' ? ' *' : ''}
        <select
          name="productSlug"
          key={products.length}
          defaultValue={initial.product ?? ''}
          required={kind === 'quote'}
        >
          <option value="">
            {kind === 'quote' ? 'Chọn sản phẩm' : 'Tôi cần tư vấn lựa chọn'}
          </option>
          {products.map(({ card }) => (
            <option value={card.slug} key={card.slug}>
              {card.model}
            </option>
          ))}
        </select>
      </label>
      {kind === 'quote' && (
        <label>
          Số lượng *
          <input
            type="number"
            name="quantity"
            min={1}
            max={1000000}
            defaultValue={1}
            required
          />
        </label>
      )}
      <label className="wide">
        Họ và tên *
        <input required autoComplete="name" name="customerName" maxLength={120} />
      </label>
      <label>
        Số điện thoại
        <input type="tel" autoComplete="tel" name="phone" maxLength={25} />
      </label>
      <label>
        Thư điện tử
        <input type="email" autoComplete="email" name="email" maxLength={254} />
      </label>
      <p className="wide hint">
        Vui lòng cung cấp số điện thoại hoặc địa chỉ thư điện tử.
      </p>
      <label className="wide">
        Nội dung cần trao đổi
        <textarea
          name="message"
          defaultValue={initial.topic || ''}
          maxLength={3000}
          rows={3}
        />
      </label>
      <p className="wide hint">
        Thông tin được dùng để trả lời yêu cầu của bạn.{' '}
        <a href="/chinh-sach" target="_blank" rel="noreferrer">
          Quyền riêng tư
        </a>
      </p>
      {error && (
        <p role="alert" className="form-error wide">
          {error}
        </p>
      )}
      <button className="action" type="submit" disabled={busy}>
        {busy ? 'Đang gửi…' : 'Gửi yêu cầu'}
      </button>
    </form>
  )
}

export function ContactDialog({
  initial,
  close,
}: {
  initial: Inquiry
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = overflow
    }
  }, [])
  return (
    <dialog
      className="inquiry"
      aria-labelledby="contact-heading"
      ref={dialog}
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="dialog-body">
        <button className="dismiss" onClick={close} aria-label="Đóng">
          <X />
        </button>
        <h2 id="contact-heading">Liên hệ UROVO</h2>
        <ContactForm initial={initial} close={close} />
      </div>
    </dialog>
  )
}

export function ContactPage() {
  const topic = new URLSearchParams(location.search).get('chu-de')?.slice(0, 200)
  return (
    <>
      <PageHero title="Liên hệ UROVO" image={art.phone} />
      <section className="wrap section contact-page">
        <div>
          <h2>Bạn cần hỗ trợ gì?</h2>
          <p>
            Cho chúng tôi biết công việc cần thực hiện, môi trường sử dụng và số lượng
            thiết bị dự kiến.
          </p>
          <p>
            Nếu cần hỗ trợ kỹ thuật, hãy ghi rõ mã máy và tình trạng bạn đang gặp phải.
          </p>
          <Action href="/ho-tro" outline>
            Xem hướng dẫn
          </Action>
        </div>
        <ContactForm initial={{ topic: topic ?? '' }} />
      </section>
    </>
  )
}
