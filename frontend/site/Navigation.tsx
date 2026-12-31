import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Search,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { art } from './art'
import { categoryPath, isDemo, productPath, useSite } from './catalog'
import { industries, software } from './content'
import { Action, Photo } from './shared'

type LinkItem = { name: string; url: string; image?: string; text?: string }
type MenuGroup = LinkItem & { items: LinkItem[] }

// Ba vị trí đầu trang, cuối trang và trình đơn di động dùng chung một cây liên kết.
function useNavigation(): MenuGroup[] {
  const { categories } = useSite()
  return [
    {
      name: 'Ngành nghề',
      url: '/nganh-nghe',
      items: industries.map((item) => ({ ...item, url: '/nganh-nghe/' + item.slug })),
    },
    {
      name: 'Sản phẩm',
      url: '/san-pham',
      items: categories.map((item) => ({
        name: item.name,
        url: categoryPath(item.slug),
      })),
    },
    { name: 'Phần mềm', url: '/phan-mem', items: software },
    {
      name: 'Đối tác',
      url: '/doi-tac',
      items: [
        { name: 'Hợp tác cùng UROVO', url: '/doi-tac' },
        { name: 'Đăng ký hợp tác', url: '/lien-he?chu-de=Hợp+tác' },
      ],
    },
    {
      name: 'Giới thiệu',
      url: '/gioi-thieu',
      items: [
        { name: 'Về UROVO', url: '/gioi-thieu' },
        { name: 'Phát triển bền vững', url: '/phat-trien-ben-vung' },
        { name: 'Tin tức và tài nguyên', url: '/tai-nguyen' },
        { name: 'Hỗ trợ', url: '/ho-tro' },
        { name: 'Liên hệ', url: '/lien-he' },
      ],
    },
  ]
}

function Logo() {
  return (
    <a className="brand" href="/" aria-label="UROVO, trang chủ">
      <span style={{ maskImage: 'url(' + art.logo + ')' }} />
    </a>
  )
}

export function SearchField({
  autoFocus = false,
  initial = '',
}: {
  autoFocus?: boolean
  initial?: string
}) {
  return (
    <form className="site-search" role="search" action="/tim-kiem">
      <input
        type="search"
        name="q"
        aria-label="Nội dung tìm kiếm"
        placeholder="Tìm sản phẩm, giải pháp…"
        defaultValue={initial}
        maxLength={120}
        autoFocus={autoFocus}
      />
      <button aria-label="Tìm kiếm" type="submit">
        <Search size={20} />
      </button>
    </form>
  )
}

function MegaMenu({ group, close }: { group: MenuGroup; close: () => void }) {
  const [selected, setSelected] = useState(0)
  const { products, categories, loading } = useSite()
  const item = group.items[selected]
  const isProducts = group.url === '/san-pham'
  const slug = categories[selected]?.slug
  return (
    <div className="mega">
      <div className="wrap mega-layout">
        <div className="mega-links">
          {group.items.map((entry, index) => (
            <a
              key={entry.url}
              className={index === selected ? 'current' : ''}
              href={entry.url}
              onMouseEnter={() => setSelected(index)}
              onFocus={() => setSelected(index)}
            >
              {entry.name}
              {index === selected && <ChevronRight size={15} />}
            </a>
          ))}
          <a className="all-link" href={group.url}>
            Xem tất cả
            <ChevronRight size={16} />
          </a>
        </div>
        {isProducts ? (
          <div className="mega-devices">
            {loading && <p>Đang tải sản phẩm…</p>}
            {products
              .filter((entry) => entry.categories.includes(slug))
              .map(({ card, menuImage }) => (
                <a href={productPath(card.slug)} key={card.slug}>
                  <Photo src={menuImage ?? card.cover?.url} alt="" contain />
                  <span>{card.model}</span>
                </a>
              ))}
          </div>
        ) : (
          item && (
            <div className="mega-info">
              <div>
                <h3>{item.name}</h3>
                <p>{item.text}</p>
                <Action href={item.url}>Tìm hiểu thêm</Action>
              </div>
              <Photo src={item.image} alt="" />
            </div>
          )
        )}
      </div>
      <button aria-label="Đóng danh sách" className="close-mega" onClick={close}>
        <X size={20} />
      </button>
    </div>
  )
}

function Drawer({ links, close }: { links: MenuGroup[]; close: () => void }) {
  // Lưu đường dẫn để danh mục vẫn cập nhật nếu người dùng mở trình đơn khi API đang tải.
  const [groupUrl, setGroupUrl] = useState<string>()
  const group = links.find((item) => item.url === groupUrl)
  const [child, setChild] = useState<LinkItem>()
  const { products, categories, loading, error } = useSite()
  const slug = categories.find((item) => categoryPath(item.slug) === child?.url)?.slug
  const devices = products
    .filter((item) => slug && item.categories.includes(slug))
    .map(({ card }) => ({ name: card.model, url: productPath(card.slug) }))
  const items = child ? devices : group ? group.items : links

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])
  return (
    <div className="drawer" onClick={close}>
      <div className="drawer-panel" onClick={(event) => event.stopPropagation()}>
        {group && (
          <div className="drawer-top">
            <button
              onClick={() => (child ? setChild(undefined) : setGroupUrl(undefined))}
            >
              <ChevronLeft size={19} /> Quay lại
            </button>
            <b>{child?.name ?? group.name}</b>
          </div>
        )}
        {group?.url === '/san-pham' && !items.length && (
          <p role="status">
            {error || (loading ? 'Đang tải sản phẩm…' : 'Chưa có sản phẩm.')}
          </p>
        )}
        {items.map((item) => (
          <div className="drawer-row" key={item.url}>
            <a href={item.url}>{item.name}</a>
            {(!group || (group.url === '/san-pham' && !child)) && (
              <button
                onClick={() => (!group ? setGroupUrl(item.url) : setChild(item))}
                aria-label={'Mở mục ' + item.name}
              >
                <ChevronRight size={20} />
              </button>
            )}
          </div>
        ))}
        {!group && <SearchField />}
      </div>
    </div>
  )
}

export function Header({ home }: { home: boolean }) {
  const links = useNavigation()
  const [active, setActive] = useState<number>()
  const [drawer, setDrawer] = useState(false)
  const [search, setSearch] = useState(false)
  const [scrolled, setScrolled] = useState(window.scrollY > 40)
  const [hidden, setHidden] = useState(false)
  const header = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setActive(undefined)
    setDrawer(false)
    setSearch(false)
  }

  useEffect(() => {
    // Chỉ ẩn thanh đầu khi người đọc cuộn xuống có chủ đích.
    let previous = window.scrollY
    function scroll() {
      const y = window.scrollY
      setScrolled(y > 40)
      if (Math.abs(y - previous) > 6 || y < 40) {
        if (Math.abs(y - previous) > 6) setActive(undefined)
        setHidden(y > previous && y > 140)
        previous = y
      }
    }
    function outside(event: PointerEvent) {
      if (!header.current?.contains(event.target as Node)) close()
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (drawer) trigger.current?.focus()
        close()
      }
    }
    window.addEventListener('scroll', scroll, { passive: true })
    document.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('scroll', scroll)
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', key)
    }
  }, [drawer])

  const expanded = active !== undefined || drawer || search
  const transparent = home && !scrolled && !expanded
  return (
    <>
      <a href="#noi-dung" className="skip">
        Đến nội dung chính
      </a>
      <header
        ref={header}
        className={[
          'top',
          transparent ? 'transparent' : '',
          scrolled ? 'compact' : '',
          hidden && !expanded ? 'hidden' : '',
        ].join(' ')}
        onMouseLeave={() => setActive(undefined)}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
            setActive(undefined)
        }}
      >
        <div className="wrap top-inner">
          <Logo />
          <nav className="primary-nav" aria-label="Điều hướng chính">
            {links.map((group, i) => {
              const show = () => {
                if (!drawer) {
                  setSearch(false)
                  setActive(i)
                }
              }
              return (
                <div className="nav-part" key={group.url} onMouseEnter={show}>
                  <a
                    className={'nav-link' + (i === active ? ' active' : '')}
                    href={group.url}
                    aria-expanded={i === active}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowDown') {
                        event.preventDefault()
                        show()
                      }
                    }}
                  >
                    {group.name}
                  </a>
                  {i === active &&
                    (i < 3 ? (
                      <MegaMenu group={group} close={close} />
                    ) : (
                      <div className="small-menu">
                        {group.items.map((item) => (
                          <a href={item.url} key={item.url}>
                            {item.name}
                          </a>
                        ))}
                      </div>
                    ))}
                </div>
              )
            })}
          </nav>
          <div className="header-actions" onMouseEnter={() => setActive(undefined)}>
            <button
              className="search-trigger"
              aria-label="Mở tìm kiếm"
              aria-expanded={search}
              onClick={() => {
                close()
                setSearch(!search)
              }}
            >
              {search ? <X /> : <Search />}
            </button>
            <a className="contact-link" href="/lien-he">
              Liên hệ
            </a>
            <button
              className="menu-trigger"
              aria-label={drawer ? 'Đóng trình đơn' : 'Mở trình đơn'}
              ref={trigger}
              aria-expanded={drawer}
              onClick={() => {
                close()
                setDrawer(!drawer)
              }}
            >
              {drawer ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {search && (
          <div className="search-panel">
            <SearchField autoFocus />
          </div>
        )}
        {drawer && <Drawer links={links} close={close} />}
      </header>
      {!home && <div className="top-spacer" />}
    </>
  )
}

export function Footer() {
  const menu = useNavigation()
  const { contact } = useSite()
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-main">
          <div className="footer-brand">
            <Logo />
            <p>Thiết bị và giải pháp cho doanh nghiệp</p>
            <button className="footer-contact" onClick={() => contact()}>
              Nhận tư vấn <ArrowRight size={18} />
            </button>
          </div>
          {[menu[0], menu[1], menu[2], menu[4]].map((group) => (
            <div key={group.url} className="footer-column">
              <h3>
                <a href={group.url}>
                  {group.name}
                  <ChevronDown size={14} />
                </a>
              </h3>
              {group.items.map((item) => (
                <a key={item.url} href={item.url}>
                  {item.name}
                </a>
              ))}
              {group.url === '/gioi-thieu' && <a href="/doi-tac">Đối tác</a>}
            </div>
          ))}
        </div>
        <div className="footer-legal">
          <span>
            {isDemo ? 'Bản xem thử sản phẩm' : '© ' + new Date().getFullYear()} · UROVO
            Việt Nam
          </span>
          <a href="/chinh-sach">Quyền riêng tư</a>
          <a href="/dieu-khoan">Điều khoản sử dụng</a>
        </div>
      </div>
    </footer>
  )
}
