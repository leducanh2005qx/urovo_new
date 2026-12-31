import { useEffect, useRef, useState } from 'react'
import { Check, X, ZoomIn } from 'lucide-react'
import {
  type Details,
  type Entry,
  formatSpec,
  categoryPath,
  useResource,
  useSite,
} from './catalog'
import { Action, LocalizedImage, More, Notice, Photo } from './shared'

function SpecificationTable({
  product,
  comparison,
  differences = false,
}: {
  product: Details
  comparison?: Details
  differences?: boolean
}) {
  // Ghép bằng mã thuộc tính. Hai mẫu có thể thiếu thông số hoặc sắp theo thứ tự khác nhau.
  const left = new Map(product.specifications.map((spec) => [spec.code, spec]))
  const right = new Map(comparison?.specifications.map((spec) => [spec.code, spec]))
  const codes = new Set([...left.keys(), ...right.keys()])
  const groups = new Map<
    string,
    { code: string; name: string; first: string; second: string }[]
  >()
  for (const code of codes) {
    const a = left.get(code)
    const b = right.get(code)
    const spec = a ?? b!
    const first = a ? formatSpec(a) : '—'
    const second = b ? formatSpec(b) : '—'
    if (differences && first === second) continue
    const group = spec.group || 'Thông số khác'
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push({ code, name: spec.name, first, second })
  }
  if (!groups.size)
    return (
      <p>
        {differences
          ? 'Không có khác biệt trong các thông số đã công bố.'
          : 'Chưa có thông số.'}
      </p>
    )
  return (
    <div className="spec-table">
      <table className={comparison ? 'with-comparison' : ''}>
        <caption className="sr-only">
          Thông số {product.model}
          {comparison ? ' và ' + comparison.model : ''}
        </caption>
        {comparison && (
          <thead>
            <tr>
              <th scope="col">Thông số</th>
              <th scope="col">{product.model}</th>
              <th scope="col">{comparison.model}</th>
            </tr>
          </thead>
        )}
        {Array.from(groups, ([group, rows]) => (
          <tbody key={group}>
            <tr>
              <th className="spec-group" colSpan={comparison ? 3 : 2} scope="rowgroup">
                {group}
              </th>
            </tr>
            {rows.map((row) => (
              <tr key={row.code}>
                <th scope="row">{row.name}</th>
                <td>{row.first}</td>
                {comparison && (
                  <td className={row.first === row.second ? '' : 'different'}>
                    {row.second}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

function Comparison({ product, options }: { product: Details; options: Entry[] }) {
  const [slug, setSlug] = useState(options[0].card.slug)
  const [differences, setDifferences] = useState(false)
  const { data, error } = useResource<Details>(
    '/api/products/' + encodeURIComponent(slug),
  )
  return (
    <section id="so-sanh" className="section wrap tech">
      <div className="compare-heading">
        <h2>So sánh sản phẩm</h2>
        <label>
          So sánh với
          <select value={slug} onChange={(event) => setSlug(event.target.value)}>
            {options.map(({ card }) => (
              <option key={card.slug} value={card.slug}>
                {card.model}
              </option>
            ))}
          </select>
        </label>
        <button aria-pressed={differences} onClick={() => setDifferences(!differences)}>
          {differences && <Check size={16} />}Chỉ xem khác biệt
        </button>
      </div>
      {data ? (
        <SpecificationTable
          product={product}
          comparison={data}
          differences={differences}
        />
      ) : (
        <Notice error={error} />
      )}
    </section>
  )
}

function ProductNavigation({ parts }: { parts: string[][] }) {
  const [active, setActive] = useState(parts[0][0])
  const list = useRef<HTMLElement>(null)
  const ids = parts.map((part) => part[0]).join(',')
  useEffect(() => {
    // Đọc lại vị trí sau khi ảnh tính năng tải xong để tô đúng mục đang xem.
    const sections = ids
      .split(',')
      .map((id) => document.getElementById(id))
      .filter(Boolean)
    function update() {
      const visible = sections.filter(
        (section) => section!.getBoundingClientRect().top <= 190,
      )
      setActive((visible.at(-1) ?? sections[0])?.id ?? 'tong-quan')
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [ids])
  useEffect(() => {
    const rail = list.current
    const link = rail?.querySelector<HTMLAnchorElement>('[aria-current]')
    if (rail && link)
      rail.scrollLeft = link.offsetLeft - (rail.clientWidth - link.offsetWidth) / 2
  }, [active])
  return (
    <div className="section-links">
      <nav aria-label="Nội dung sản phẩm" ref={list}>
        {parts.map(([id, name]) => (
          <a
            key={id}
            href={'#' + id}
            aria-current={active === id ? 'location' : undefined}
          >
            {name}
          </a>
        ))}
      </nav>
    </div>
  )
}

function PictureDialog({
  url,
  title,
  close,
}: {
  url: string
  title: string
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="picture"
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(event) => {
        if (event.target === dialog.current) close()
      }}
    >
      <button className="dismiss" aria-label="Đóng ảnh" onClick={close}>
        <X />
      </button>
      <LocalizedImage url={url} title={title} />
    </dialog>
  )
}

function DeviceContent({ product }: { product: Details }) {
  const { products, categories, contact } = useSite()
  // Một máy có thể thuộc nhiều nhóm. Chỉ cần chung một nhóm để so sánh.
  const peers = products.filter(
    (item) =>
      item.card.slug !== product.slug &&
      item.categories.some((slug) => product.categories.some((c) => c.slug === slug)),
  )
  const group = categories.find((c) => c.slug === product.primaryCategory)
  const cover = product.images.find((image) => image.type === 'Ảnh bìa')
  const photos = product.images.filter((image) => image.type === 'Tính năng')
  // Một số mẫu mới có ảnh minh họa. Chỉ dùng nhãn đi kèm cho quan hệ đã xác nhận.
  const knownImages = new Set(product.accessories.map((item) => item.imageUrl))
  const illustrated = product.images
    .filter((image) => image.type === 'Phụ kiện' && !knownImages.has(image.url))
    .map((image) => ({
      slug: image.url,
      name: image.title.split(' · ').at(-1) ?? image.title,
      imageUrl: image.url,
      relation: 'unknown' as const,
    }))
  const accessories = [...product.accessories, ...illustrated]
  const [zoom, setZoom] = useState<{ url: string; title: string }>()
  const parts = [['tong-quan', 'Tổng quan']]
  if (product.specifications.length) parts.push(['thong-so', 'Thông số kỹ thuật'])
  if (accessories.length) parts.push(['phu-kien', 'Phụ kiện'])
  if (peers.length) parts.push(['so-sanh', 'So sánh'])
  useEffect(() => {
    document.title = 'UROVO ' + product.model + ' | Thông số và phụ kiện'
    const id = location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' })
  }, [product.model, peers.length > 0])
  const request = () => contact({ kind: 'quote', product: product.slug })
  return (
    <article>
      <section className={'device-hero' + (cover ? '' : ' no-cover')}>
        <div className="cover-art">
          {cover ? (
            <LocalizedImage url={cover.url} title={product.model} />
          ) : (
            <Photo src={product.cover?.url} alt={product.model} contain />
          )}
        </div>
        <div className="wrap">
          <h1>
            UROVO {product.model}
            <span>{group?.name}</span>
          </h1>
          <p>{product.description}</p>
          <Action click={request}>Yêu cầu báo giá</Action>
        </div>
      </section>
      <ProductNavigation parts={parts} />
      <section className="wrap overview" id="tong-quan">
        {photos.map((photo, i) => {
          const title = photo.title.split(' · ').at(-1) ?? photo.title
          return (
            <section className="feature" key={photo.url}>
              <h2>{title}</h2>
              <button
                type="button"
                className="feature-image"
                onClick={() => setZoom({ url: photo.url, title })}
                aria-label={'Phóng to ảnh ' + title}
              >
                <LocalizedImage url={photo.url} title={title} />
                <span className="zoom-icon">
                  <ZoomIn size={18} />
                </span>
              </button>
              {i === 0 && (
                <div className="key-specs">
                  {product.specifications.slice(0, 4).map((spec) => (
                    <div key={spec.code}>
                      <small>{spec.name}</small>
                      <strong>{formatSpec(spec)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )
        })}
        {!photos.length && (
          <div className="feature">
            <h2>Giới thiệu {product.model}</h2>
            <p>{product.description}</p>
          </div>
        )}
      </section>
      <div className="mist">
        {product.specifications.length > 0 && (
          <section id="thong-so" className="section wrap tech">
            <h2>Thông số kỹ thuật</h2>
            <SpecificationTable product={product} />
          </section>
        )}
        {accessories.length > 0 && (
          <section id="phu-kien" className="section wrap tech">
            <h2>
              {product.accessories.length ? 'Đóng gói và phụ kiện' : 'Phụ kiện tham khảo'}
            </h2>
            <div className="accessories">
              {accessories.map((item) => (
                <div key={item.slug}>
                  <div className="accessory-photo">
                    <Photo src={item.imageUrl ?? undefined} alt={item.name} contain />
                  </div>
                  <h3>{item.name}</h3>
                  <p>
                    {
                      {
                        included: 'Đi kèm máy',
                        optional: 'Tùy chọn',
                        unknown: 'Liên hệ để xác nhận',
                      }[item.relation]
                    }
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
        {!!peers.length && <Comparison product={product} options={peers} />}
      </div>
      <div className="wrap quote-strip">
        <div>
          <h2>Bạn quan tâm đến {product.model}?</h2>
          <More href={categoryPath(product.primaryCategory)}>Xem thiết bị cùng nhóm</More>
        </div>
        <Action click={request}>Yêu cầu báo giá</Action>
      </div>
      {zoom && <PictureDialog {...zoom} close={() => setZoom(undefined)} />}
    </article>
  )
}

export function DevicePage({ slug }: { slug: string }) {
  const { data, error } = useResource<Details>(
    '/api/products/' + encodeURIComponent(slug),
  )
  return data ? <DeviceContent product={data} /> : <Notice error={error} />
}
