import { ArrowLeft, ArrowRight, ChevronRight, House, ImageOff } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { art } from './art'
import { useSite } from './catalog'

export function Action({
  href,
  children,
  outline = false,
  click,
}: {
  href?: string
  children: ReactNode
  outline?: boolean
  click?: () => void
}) {
  const className = 'action' + (outline ? ' outline' : '')
  const body = (
    <>
      {children}
      <ArrowRight size={15} aria-hidden />
    </>
  )
  return href ? (
    <a className={className} href={href}>
      {body}
    </a>
  ) : (
    <button type="button" className={className} onClick={click}>
      {body}
    </button>
  )
}

export function More({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="more">
      {children}
      <ArrowRight size={18} aria-hidden />
    </a>
  )
}

export function Arrows({
  change,
  index,
  count,
}: {
  change: (by: number) => void
  index?: number
  count?: number
}) {
  return (
    <div className="arrows">
      <button
        type="button"
        className="circle"
        aria-label="Xem mục trước"
        onClick={() => change(-1)}
      >
        <ArrowLeft size={19} />
      </button>
      {index !== undefined && count && (
        <span>
          {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
        </span>
      )}
      <button
        type="button"
        className="circle"
        aria-label="Xem mục sau"
        onClick={() => change(1)}
      >
        <ArrowRight size={19} />
      </button>
    </div>
  )
}

export function Choices({
  labels,
  selected,
  choose,
  label,
}: {
  labels: string[]
  selected: number
  choose: (n: number) => void
  label: string
}) {
  const list = useRef<HTMLDivElement>(null)
  // Chỉ cuộn dải lựa chọn, tránh kéo cả trang trên màn hình nhỏ.
  useEffect(() => {
    const rail = list.current
    const target = rail?.children[selected] as HTMLElement | undefined
    if (!rail || !target) return
    const end = target.offsetLeft + target.offsetWidth
    if (target.offsetLeft < rail.scrollLeft || end > rail.scrollLeft + rail.clientWidth) {
      rail.scrollLeft = target.offsetLeft
    }
  }, [selected])
  return (
    <div className="choices" role="group" aria-label={label} ref={list}>
      {labels.map((name, i) => (
        <button
          key={name}
          type="button"
          onClick={() => choose(i)}
          aria-pressed={i === selected}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

export function PageHero({
  image,
  title,
  text,
  light = false,
  children,
}: {
  image?: string
  title: ReactNode
  text?: string
  light?: boolean
  children?: ReactNode
}) {
  return (
    <section className={'page-hero' + (light ? ' light' : '')}>
      {image && <Photo alt="" className="fill" src={image} priority />}
      <div className="wrap">
        <h1>{title}</h1>
        {text && <p>{text}</p>}
        {children}
      </div>
    </section>
  )
}

export function Breadcrumbs({
  title,
  href = '/san-pham',
  parent = 'Sản phẩm',
}: {
  title: string
  href?: string
  parent?: string
}) {
  return (
    <nav aria-label="Đường dẫn" className="crumbs wrap">
      <a href="/" aria-label="Trang chủ">
        <House size={17} />
      </a>
      <ChevronRight size={15} />
      <a href={href}>{parent}</a>
      <ChevronRight size={15} />
      <span>{title}</span>
    </nav>
  )
}

export function Callout({
  title = 'Tìm giải pháp phù hợp cho doanh nghiệp',
  topic,
}: {
  title?: string
  topic?: string
}) {
  const { contact } = useSite()
  return (
    <section className="callout">
      <img className="fill" src={art.contact} alt="" loading="lazy" />
      <div className="wrap">
        <h2>{title}</h2>
        <p>
          Chia sẻ nhu cầu sử dụng để được tư vấn về thiết bị và phần mềm phù hợp với công
          việc của bạn.
        </p>
        <Action click={() => contact({ topic })}>Liên hệ tư vấn</Action>
      </div>
    </section>
  )
}

export function Notice({ error, empty }: { error?: string; empty?: string }) {
  return (
    <div className="notice" role="status">
      <p>{error || empty || 'Đang tải dữ liệu…'}</p>
      {error && (
        <button className="more" onClick={() => location.reload()}>
          Thử lại
        </button>
      )}
      {empty && <More href="/san-pham">Xem tất cả sản phẩm</More>}
    </div>
  )
}

type PhotoProps = {
  src?: string
  alt: string
  className?: string
  priority?: boolean
  contain?: boolean
}

// Giữ nguyên cách trình duyệt tải ảnh. Khi có chú thích, ghép cả hình và chữ
// trong cùng một khung để chúng vẫn khớp khi giao diện cắt hoặc thu nhỏ ảnh.
export function Photo({ src, alt, className = '', priority, contain }: PhotoProps) {
  const [broken, setBroken] = useState('')
  const [translated, setTranslated] = useState('')
  const frame = className ? 'site-photo ' + className : 'site-photo'

  useEffect(() => {
    let current = true
    if (src) {
      loadTranslation()
        .then(() => {
          if (current && window.UrovoVI.lookup(src)?.layers?.length) setTranslated(src)
        })
        .catch(() => {
          // Giữ ảnh gốc khi dịch vụ cung cấp lớp chữ tạm thời gián đoạn.
        })
    }
    return () => {
      current = false
    }
  }, [src])

  if (!src || broken === src)
    return (
      <span className="missing">
        <ImageOff size={30} />
        Chưa có ảnh
      </span>
    )
  if (translated === src) {
    return (
      <span className={frame + (contain ? ' fit' : '')}>
        <LocalizedImage url={src} title={alt} />
      </span>
    )
  }

  return (
    <img
      className={frame}
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      onError={() => setBroken(src)}
    />
  )
}

// Dùng cùng bộ ghép chữ với thư viện ảnh của trang quản trị.
// Một lần tải dữ liệu dịch dùng chung cho toàn bộ ảnh trong trang.
let translationReady: Promise<void> | undefined
function loadTranslation() {
  return (translationReady ??= fetch('/urovo-vi.json')
    .then((response) => {
      if (!response.ok) throw new Error('Thiếu dữ liệu dịch')
      return response.json()
    })
    .then((data) => window.UrovoVI.setup(data)))
}

export function LocalizedImage({ url, title }: { url: string; title: string }) {
  const holder = useRef<HTMLSpanElement>(null)
  const [fallback, setFallback] = useState(false)
  useEffect(() => {
    let active = true
    const target = holder.current
    if (!target) return
    // Mỗi máy có thể có hàng chục ảnh. Chỉ dựng ảnh sắp vào vùng nhìn thấy.
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        loadTranslation()
          .then(() => {
            if (active) target.replaceChildren(window.UrovoVI.create(url, title))
          })
          .catch(() => {
            if (active) setFallback(true)
          })
      },
      { rootMargin: '800px 0px' },
    )
    observer.observe(target)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [url, title])
  return fallback ? (
    <img src={url} alt={title} />
  ) : (
    <span className="translated" ref={holder} />
  )
}
