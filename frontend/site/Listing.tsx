import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { art } from './art'
import { groups, industries } from './content'
import { articles, articlePath } from './articles'
import {
  categoryPath,
  productPath,
  clean,
  formatSpec,
  useSite,
  type Attribute,
  type Entry,
} from './catalog'
import { Action, Callout, More, Notice, PageHero, Photo } from './shared'
import { SearchField } from './Navigation'
import { IndustrySlider } from './Home'

export function Products() {
  const { categories, loading, error, products } = useSite()
  return (
    <>
      <PageHero
        image={art.portfolio}
        title="Thiết bị cho từng công việc"
        text="Khám phá các dòng máy thu thập dữ liệu, in ấn và thanh toán di động của UROVO."
      />
      <section className="section wrap">
        <div className="section-heading">
          <h2>Chọn thiết bị phù hợp</h2>
          <p>Tìm sản phẩm theo nhu cầu sử dụng của bạn.</p>
        </div>
        {loading || error ? (
          <Notice error={error} />
        ) : (
          <div className="three cards">
            {categories.map((category) => {
              const group = groups[category.slug]
              const fallback = products.find((item) =>
                item.categories.includes(category.slug),
              )
              return (
                <a
                  href={categoryPath(category.slug)}
                  className={group?.card === art.rfidCard ? 'tile wide-photo' : 'tile'}
                  key={category.slug}
                >
                  <Photo src={group?.card ?? fallback?.card.cover?.url} alt="" />
                  <div>
                    <h3>{category.name}</h3>
                    <p>{group?.text ?? category.productCount + ' sản phẩm'}</p>
                    <span className="more">
                      Xem chi tiết <ArrowRight size={18} />
                    </span>
                  </div>
                </a>
              )
            })}
          </div>
        )}
      </section>
      <section className="section mist">
        <div className="wrap platform">
          <div className="section-heading">
            <h2>Phần mềm quản lý thiết bị</h2>
            <p>
              Cấu hình ứng dụng, đồng bộ dữ liệu và theo dõi hoạt động của các thiết bị từ
              xa.
            </p>
          </div>
          <Photo src={art.uee} alt="Các công cụ của nền tảng UEE" contain />
          <Action href="/phan-mem">Khám phá nền tảng UEE</Action>
        </div>
      </section>
    </>
  )
}

export function ProductGrid({ items }: { items: Entry[] }) {
  const { categories } = useSite()
  return (
    <div className="device-grid">
      {items.map(({ card, attributes }) => (
        <a key={card.slug} className="device" href={productPath(card.slug)}>
          {card.label && <span className="device-label">{card.label}</span>}
          <div className="device-photo">
            <Photo src={card.cover?.url} alt="" contain />
          </div>
          <small>{categories.find((c) => c.slug === card.primaryCategory)?.name}</small>
          <h3>{card.model}</h3>
          <div className="device-tags">
            {card.deviceType && <span>{card.deviceType}</span>}
            {attributes
              .filter((spec) => spec.value.length < 32)
              .slice(0, 3)
              .map((spec) => (
                <span key={spec.code}>
                  {spec.value === 'Có' ? spec.name : formatSpec(spec)}
                </span>
              ))}
          </div>
          <span className="more">
            Tìm hiểu thêm <ArrowRight size={18} />
          </span>
        </a>
      ))}
    </div>
  )
}

type Facet = { name: string; values: Map<string, string> }
function attributesOf(entry: Entry): Attribute[] {
  const type = entry.card.deviceType
  return type
    ? [
        { name: 'Kiểu thiết bị', code: 'kieu', value: type, unit: null },
        ...entry.attributes,
      ]
    : entry.attributes
}

// Cùng nhóm là lựa chọn thay thế. Khác nhóm phải đồng thời thỏa mãn.
function facetList(items: Entry[]) {
  const facets = new Map<string, Facet>()
  for (const entry of items) {
    for (const attr of attributesOf(entry)) {
      if (!facets.has(attr.code))
        facets.set(attr.code, { name: attr.name, values: new Map() })
      facets.get(attr.code)!.values.set(attr.value, formatSpec(attr))
    }
  }
  return facets
}
const selectionKey = (code: string, value: string) => code + ':' + value
function readFilters() {
  return new URLSearchParams(location.search).getAll('loc')
}

function FilteredList({ items }: { items: Entry[] }) {
  const [selected, setSelected] = useState(readFilters)
  const [open, setOpen] = useState(false)
  const facets = facetList(items)
  const choices = Array.from(facets).flatMap(([code, facet]) =>
    Array.from(facet.values, ([value, label]) => ({
      code,
      label,
      key: selectionKey(code, value),
    })),
  )
  const active = choices.filter((choice) => selected.includes(choice.key))
  const matches = items.filter((entry) =>
    Array.from(facets.keys()).every((code) => {
      const current = active.filter((choice) => choice.code === code)
      return (
        !current.length ||
        attributesOf(entry).some(
          (attr) =>
            attr.code === code && selected.includes(selectionKey(code, attr.value)),
        )
      )
    }),
  )

  useEffect(() => {
    const pop = () => setSelected(readFilters())
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])

  function change(next: string[]) {
    const url = new URL(location.href)
    url.searchParams.delete('loc')
    next.forEach((key) => url.searchParams.append('loc', key))
    history.pushState(null, '', url)
    setSelected(next)
  }
  function toggle(key: string) {
    change(
      selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key],
    )
  }

  return (
    <div className={'filtered' + (facets.size ? '' : ' no-facets')}>
      {facets.size > 0 && (
        <aside className={'filters' + (open ? ' open' : '')}>
          <button
            className="mobile-filter"
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <SlidersHorizontal size={18} />
            Bộ lọc ({active.length})<ChevronDown size={17} />
          </button>
          <h3>Bộ lọc</h3>
          {Array.from(facets, ([code, facet]) => (
            <details key={code} open>
              <summary>{facet.name}</summary>
              {choices
                .filter((item) => item.code === code)
                .map(({ key, label }) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={selected.includes(key)}
                      onChange={() => toggle(key)}
                    />
                    {label}
                  </label>
                ))}
            </details>
          ))}
        </aside>
      )}
      <div>
        <div className="result-line" aria-live="polite">
          <strong>{matches.length} sản phẩm</strong>
          {active.map(({ key, label }) => (
            <button key={key} onClick={() => toggle(key)}>
              {label}
              <X size={14} />
            </button>
          ))}
          {!!active.length && <button onClick={() => change([])}>Xóa tất cả</button>}
        </div>
        {matches.length ? (
          <ProductGrid items={matches} />
        ) : (
          <div className="notice">
            <p>Không có thiết bị phù hợp với các lựa chọn này.</p>
            <button className="more" onClick={() => change([])}>
              Bỏ các bộ lọc
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function CategoryPage({ slug }: { slug: string }) {
  const { products, categories, loading, error } = useSite()
  const category = categories.find((item) => item.slug === slug)
  // Đường dẫn chia sẻ có thể trỏ thẳng đến bộ lọc trước khi danh mục tải xong.
  useEffect(() => {
    if (category && location.hash === '#chon-may') {
      document.getElementById('chon-may')?.scrollIntoView({ behavior: 'instant' })
    }
  }, [category?.slug])
  if (error || loading) return <Notice error={error} />
  if (!category) return <Notice empty="Không tìm thấy danh mục." />
  const group = groups[slug]
  const items = products.filter((entry) => entry.categories.includes(slug))
  const facets = Array.from(facetList(items).values())
  return (
    <>
      <PageHero
        title={category.name}
        image={group?.cover ?? art.portfolio}
        text={group?.text}
      >
        <Action href="#chon-may">Chọn thiết bị</Action>
      </PageHero>
      {!!facets.length && (
        <section className="section wrap">
          <div className="section-heading">
            <h2>Đặc điểm của dòng sản phẩm</h2>
          </div>
          <div className="highlights">
            {facets.slice(0, 6).map((facet) => (
              <div key={facet.name}>
                <h3>{facet.name}</h3>
                <p>{Array.from(facet.values.values()).slice(0, 3).join(' · ')}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="section mist" id="chon-may">
        <div className="wrap">
          <div className="section-heading">
            <h2>Tìm thiết bị cho đội ngũ của bạn</h2>
            <p>Chọn các đặc điểm cần thiết để thu hẹp danh sách sản phẩm.</p>
          </div>
          <FilteredList items={items} />
        </div>
      </section>
      <IndustrySlider />
      <section className="section wrap faq">
        <h2>Câu hỏi thường gặp</h2>
        <details open>
          <summary>Nên chọn thiết bị theo tiêu chí nào?</summary>
          <p>
            Hãy bắt đầu từ công việc cần thực hiện và môi trường sử dụng. Sau đó đối chiếu
            thông số của từng mẫu với phần mềm, kết nối và thời lượng ca làm việc.
          </p>
        </details>
        <details>
          <summary>Làm thế nào để so sánh hai máy?</summary>
          <p>
            Mở một sản phẩm và chọn mục So sánh. Nếu có nhiều máy cùng nhóm, hãy chọn máy
            thứ hai và bật Chỉ xem khác biệt.
          </p>
        </details>
        <details>
          <summary>Phụ kiện nào được bán kèm?</summary>
          <p>
            Xem mục Phụ kiện trên trang của từng mẫu máy. Các lựa chọn mua riêng được đánh
            dấu để bạn dễ phân biệt khi yêu cầu báo giá.
          </p>
        </details>
      </section>
      <Callout topic={'Tôi muốn tìm hiểu về ' + category.name + '.'} />
    </>
  )
}

export function SearchPage() {
  const { products, categories, loading, error } = useSite()
  const query = new URLSearchParams(location.search).get('q')?.trim().slice(0, 120) ?? ''
  const term = clean(query)
  const contains = (...parts: (string | null | undefined)[]) =>
    clean(parts.join(' ')).includes(term)
  const results = products
    .filter(({ card, categories: slugs }) =>
      contains(
        card.model,
        card.slug,
        card.deviceType,
        card.description,
        ...categories.filter((c) => slugs.includes(c.slug)).map((c) => c.name),
      ),
    )
    .sort(
      (a, b) =>
        Number(clean(b.card.model) === term) - Number(clean(a.card.model) === term),
    )
  const posts = articles.filter((item) =>
    contains(item.title, item.intro, item.body, item.detail),
  )
  const sectors = industries.filter((item) => contains(item.name, item.text))
  return (
    <section className="wrap section results">
      <h1>{query ? 'Kết quả tìm kiếm' : 'Tìm kiếm'}</h1>
      <SearchField initial={query} />
      {loading || error ? (
        <Notice error={error} />
      ) : !(results.length + posts.length + sectors.length) ? (
        <Notice empty={'Không tìm thấy kết quả cho “' + query + '”.'} />
      ) : (
        <>
          {!!results.length && (
            <>
              <h2>Sản phẩm ({results.length})</h2>
              <ProductGrid items={results} />
            </>
          )}
          {!!sectors.length && (
            <>
              <h2>Ngành nghề ({sectors.length})</h2>
              {sectors.map((item) => (
                <More key={item.slug} href={'/nganh-nghe/' + item.slug}>
                  {item.name}
                </More>
              ))}
            </>
          )}
          {!!posts.length && (
            <>
              <h2>Bài viết ({posts.length})</h2>
              {posts.map((post) => (
                <More key={post.slug} href={articlePath(post.slug)}>
                  {post.title}
                </More>
              ))}
            </>
          )}
        </>
      )}
    </section>
  )
}
