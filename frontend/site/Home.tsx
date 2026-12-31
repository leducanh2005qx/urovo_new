import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, Minus, Mouse, Pause, Play, Plus } from 'lucide-react'
import { art } from './art'
import { banners, groups, industries } from './content'
import { articlePath, news, stories } from './articles'
import { categoryPath, useSite } from './catalog'
import { Action, Arrows, Callout, Choices, More, Notice, Photo } from './shared'

const milestones = [
  [art.orbit, 'Từ 2002', 'Tập trung vào công nghệ nhận dạng và thu thập dữ liệu'],
  [art.rays, '100+', 'Quốc gia và vùng lãnh thổ'],
  [art.layers, 'Tốp 3', 'Nhà cung cấp máy cầm tay bền bỉ hàng đầu thế giới'],
  [art.sun, '400+', 'Chuyên gia nghiên cứu và phát triển'],
]

const steps = [
  [
    art.capture,
    'Thu thập',
    'Quét mã vạch, đọc thẻ RFID và ghi nhận thông tin ngay khi hàng đến kho hoặc lên kệ.',
  ],
  [
    art.connect,
    'Kết nối',
    'Đồng bộ dữ liệu từ thiết bị di động về hệ thống quản lý để các bộ phận cùng theo dõi đơn hàng.',
  ],
  [
    art.analyze,
    'Phân tích',
    'Đối chiếu thông tin đã thu thập để phát hiện sai lệch và xác định các công đoạn cần xử lý.',
  ],
  [
    art.action,
    'Hành động',
    'Chuyển việc đến đúng nhân viên, in nhãn và xác nhận kết quả ngay tại vị trí làm việc.',
  ],
]

const partners = [
  [art.airwatch, 'AirWatch'],
  [art.android, 'Android Enterprise'],
  [art.recommended, 'Android Enterprise Recommended'],
  [art.soti, 'SOTI MobiControl'],
  [art.xsight, 'SOTI XSight'],
  [art.ivanti, 'Ivanti'],
  [art.teamViewer, 'TeamViewer'],
  [art.impinj, 'Impinj'],
]

function rotate(current: number, step: number, count: number) {
  return (current + step + count) % count
}

function Opening() {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const banner = banners[index]

  // Đặt lại thời gian đọc mỗi khi người xem tự chọn một ảnh.
  useEffect(() => {
    if (paused) return
    const timer = window.setTimeout(
      () => setIndex(rotate(index, 1, banners.length)),
      9000,
    )
    return () => window.clearTimeout(timer)
  }, [index, paused])

  return (
    <section className="opening" aria-label="Giải pháp nổi bật">
      <div className="hero">
        {banners.map((item, n) => (
          <img
            key={item.image}
            className={'fill scene' + (index === n ? ' visible' : '')}
            alt=""
            fetchPriority={n === 0 ? 'high' : 'low'}
            src={item.image}
          />
        ))}
        <div className="wrap hero-layout">
          <div className="hero-copy" key={index}>
            <h1>{banner.title}</h1>
            <p>{banner.text}</p>
            <Action href={banner.url}>{banner.label}</Action>
          </div>
          <div className="slide-controls">
            {banners.map((item, n) => (
              <button
                key={item.url}
                onClick={() => setIndex(n)}
                aria-label={'Ảnh ' + (n + 1) + ', ' + item.title}
                aria-pressed={index === n}
              >
                <span>0{n + 1}</span>
              </button>
            ))}
            <button
              className="pause"
              aria-label={paused ? 'Tự động chuyển ảnh' : 'Tạm dừng chuyển ảnh'}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
          <a href="#thiet-bi" className="explore">
            <Mouse size={25} strokeWidth={1.3} />
            <span>Cuộn để khám phá</span>
            <ChevronDown />
          </a>
        </div>
      </div>
      <div className="wrap figures">
        {milestones.map(([url, number, caption]) => (
          <div className="figure" key={number}>
            <img src={url} alt="" />
            <div>
              <strong>{number}</strong>
              <p>{caption}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function Equipment() {
  const { categories, products, loading, error } = useSite()
  const [index, setIndex] = useState(0)
  const selected = categories[index]
  const group = selected && groups[selected.slug]
  // Với danh mục mới thêm trong quản trị, dùng ảnh sản phẩm đến khi có ảnh đại diện.
  const imageUrl =
    group?.image ??
    products
      .filter((item) => item.categories.includes(selected?.slug))
      .map((item) => item.menuImage ?? item.card.cover?.url)
      .find(Boolean)
  return (
    <section id="thiet-bi" className="section mist">
      <div className="wrap">
        <div className="section-heading">
          <h2>Thiết bị UROVO cho mọi công việc</h2>
          <p>
            Khám phá thiết bị di động, máy quét mã, máy in và giải pháp thanh toán cho
            doanh nghiệp.
          </p>
        </div>
        {!selected ? (
          <Notice error={error} empty={loading ? '' : 'Chưa có sản phẩm.'} />
        ) : (
          <>
            <Choices
              label="Danh mục thiết bị"
              labels={categories.map((c) => c.name)}
              selected={index}
              choose={setIndex}
            />
            <div className="equipment">
              <div className="equipment-info">
                <h3>{selected.name}</h3>
                <p>
                  {group?.text ?? 'Tìm hiểu các mẫu máy và thông số trong danh mục này.'}
                </p>
                <More href={categoryPath(selected.slug)}>
                  Khám phá {selected.name.toLocaleLowerCase('vi')}
                </More>
                <Arrows change={(by) => setIndex(rotate(index, by, categories.length))} />
              </div>
              <div className="equipment-art">
                <img src={art.mark} alt="" loading="lazy" />
                {imageUrl && (
                  <Photo key={imageUrl} src={imageUrl} alt={selected.name} contain />
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function Workflow() {
  const [active, setActive] = useState(0)
  return (
    <>
      <section className="workflow section">
        <div className="wrap">
          <div className="section-heading">
            <h2>Từ thu thập dữ liệu đến hành động</h2>
            <p>
              Thiết bị, phần mềm và dịch vụ đám mây cùng hỗ trợ từng bước trong quy trình
              vận hành.
            </p>
          </div>
          <div className="workflow-grid">
            <Photo key={active} src={steps[active][0]} alt={steps[active][1]} />
            <div className="step-list">
              {steps.map(([, name, text], i) => (
                <div className={active === i ? 'step chosen' : 'step'} key={name}>
                  <button onClick={() => setActive(i)} aria-expanded={active === i}>
                    {name}
                    {active === i ? <Minus /> : <Plus />}
                  </button>
                  {active === i && <p>{text}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="ecosystem mist">
        <div className="wrap">
          <h2>Hệ sinh thái công nghệ UROVO</h2>
          <div className="partner-strip">
            {partners.map(([src, name]) => (
              <img key={name} src={src} loading="lazy" alt={name} />
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

export function IndustrySlider() {
  const [index, setIndex] = useState(0)
  const item = industries[index]
  return (
    <section className="section mist">
      <div className="wrap">
        <div className="section-heading start">
          <h2>Giải pháp theo ngành</h2>
          <p>
            Chọn lĩnh vực để tìm hiểu cách ứng dụng thiết bị và phần mềm vào từng công
            việc.
          </p>
        </div>
        <Choices
          label="Ngành nghề"
          labels={industries.map((v) => v.name)}
          selected={index}
          choose={setIndex}
        />
        <div className="sector-card" key={item.slug}>
          <div>
            <h3>{item.name}</h3>
            <p>{item.text}</p>
            <Action outline href={'/nganh-nghe/' + item.slug}>
              Khám phá
            </Action>
          </div>
          <Photo src={item.image} alt={item.name} />
        </div>
        <div className="sector-nav">
          <Arrows change={(by) => setIndex(rotate(index, by, industries.length))} />
        </div>
      </div>
    </section>
  )
}

export function Stories() {
  return (
    <section className="section wrap">
      <div className="section-heading">
        <h2>Câu chuyện khách hàng</h2>
      </div>
      <div className="three stories">
        {stories.map((story) => (
          <a className="story" href={articlePath(story.slug)} key={story.slug}>
            <Photo className="fill" src={story.image} alt="" />
            <strong>{story.type}</strong>
            <h3>{story.title}</h3>
            <span>
              Đọc câu chuyện <ArrowRight size={14} />
            </span>
          </a>
        ))}
      </div>
    </section>
  )
}

function News() {
  const [index, setIndex] = useState(0)
  // Ba bài đầu luân phiên ở khung lớn, các bài còn lại nằm bên dưới.
  const lead = news.slice(0, 3)
  const current = lead[index]
  if (!current) return null
  return (
    <section className="section wrap">
      <div className="news-heading">
        <h2>Tin tức và góc nhìn</h2>
        <More href="/tai-nguyen">Xem tất cả</More>
      </div>
      <div className="featured">
        <a href={articlePath(current.slug)}>
          <Photo src={current.image} alt={current.title} />
        </a>
        <div>
          <strong>{current.type}</strong>
          <h3>
            <a href={articlePath(current.slug)}>{current.title}</a>
          </h3>
          <p>{current.intro}</p>
          {lead.length > 1 && (
            <Arrows
              index={index}
              count={lead.length}
              change={(by) => setIndex(rotate(index, by, lead.length))}
            />
          )}
        </div>
      </div>
      <div className="short-news">
        {news.slice(3).map((item) => (
          <a key={item.slug} href={articlePath(item.slug)}>
            <Photo src={item.image} alt="" />
            <div>
              <strong>{item.type}</strong>
              <h3>{item.title}</h3>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}

export function Home() {
  return (
    <>
      <Opening />
      <Equipment />
      <Workflow />
      <IndustrySlider />
      <Stories />
      <Callout />
      <News />
    </>
  )
}
