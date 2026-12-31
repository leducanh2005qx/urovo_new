import { useRef, useState } from 'react'
import { productPath, useSite, type Inquiry } from './catalog'

// Khách có thể tự gửi nội dung qua kênh đang trao đổi, không cần nhập thông tin cá nhân.
export function DemoContact({ initial }: { initial: Inquiry }) {
  const { products } = useSite()
  const [slug, setSlug] = useState(initial.product ?? '')
  const [quantity, setQuantity] = useState('1')
  const [status, setStatus] = useState('')
  const text = useRef<HTMLTextAreaElement>(null)
  const product = products.find(({ card }) => card.slug === slug)?.card
  const quote = initial.kind === 'quote'
  const valid = !quote || (!!product && /^[1-9]\d{0,5}$|^1000000$/.test(quantity))
  const message = [
    initial.topic?.trim() ||
      (quote ? 'Tôi muốn nhận báo giá.' : 'Tôi cần tư vấn lựa chọn thiết bị.'),
    product && 'Sản phẩm UROVO ' + product.model,
    quote && valid && 'Số lượng ' + quantity,
    product && location.origin + productPath(product.slug),
  ]
    .filter(Boolean)
    .join('\n')

  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      setStatus('Đã sao chép. Bạn có thể dán nội dung vào tin nhắn gửi người tư vấn.')
    } catch {
      // Một số trình duyệt trên điện thoại giới hạn truy cập bảng nhớ tạm.
      text.current?.focus()
      text.current?.select()
      setStatus('Hãy sao chép nội dung đã chọn và gửi cho người tư vấn.')
    }
  }

  return (
    <div className="request-form">
      <p className="wide">
        Bản xem thử không tự gửi yêu cầu. Hãy sao chép nội dung bên dưới để gửi cho người
        tư vấn.
      </p>
      <label className={quote ? '' : 'wide'}>
        Sản phẩm quan tâm
        <select
          value={slug}
          onChange={(event) => {
            setSlug(event.target.value)
            setStatus('')
          }}
        >
          <option value="">Chọn sản phẩm</option>
          {products.map(({ card }) => (
            <option key={card.slug} value={card.slug}>
              {card.model}
            </option>
          ))}
        </select>
      </label>
      {quote && (
        <label>
          Số lượng
          <input
            type="number"
            min={1}
            max={1000000}
            value={quantity}
            onChange={(event) => {
              setQuantity(event.target.value)
              setStatus('')
            }}
          />
        </label>
      )}
      <label className="wide">
        Nội dung yêu cầu
        <textarea readOnly ref={text} rows={5} value={message} />
      </label>
      <button className="action" type="button" disabled={!valid} onClick={copy}>
        Sao chép yêu cầu
      </button>
      <p role="status" className="wide hint">
        {valid ? status : 'Hãy chọn sản phẩm và nhập số lượng từ 1 đến 1.000.000.'}
      </p>
    </div>
  )
}
