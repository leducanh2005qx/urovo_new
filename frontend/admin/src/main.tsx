import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Box,
  Boxes,
  ChevronRight,
  Eye,
  EyeOff,
  FolderTree,
  Images,
  KeyRound,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  MessagesSquare,
  ScanBarcode,
  Settings2,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/be-vietnam-pro/700.css'
import './style.css'
import { api, logo, roles, sessionKey, signOut, useJob, type User } from './api'
import { Busy, ErrorMessage, Field, IconButton, Modal, Submit, Toast } from './ui'
import { Overview, Products } from './products'
import { Definitions } from './definitions'
import { Media } from './media'
import { Customers, Users } from './people'

function Login({ done, expired }: { done: (user: User) => void; expired: boolean }) {
  const [show, setShow] = useState(false)
  const job = useJob()
  function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const input = Object.fromEntries(new FormData(e.currentTarget))
    job.run(async () => {
      const result = await api<{ accessToken: string; user: User; expiresAt: string }>(
        'login',
        'POST',
        input,
      )
      sessionStorage.setItem(sessionKey, result.accessToken)
      sessionStorage.setItem('urovo.until', result.expiresAt)
      done(result.user)
    })
  }
  return (
    <main className="login">
      <aside className="login-art">
        <img
          className="login-photo"
          src="/uploads/urovo/site/homepage/image-connect-frontline-mobile-computer-0-ac4585d69921.webp"
          alt=""
          width="1448"
          height="1086"
          fetchPriority="high"
        />
        <img className="login-logo" src={logo} width="148" height="34" alt="UROVO" />
        <div className="scan-frame" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <span />
        </div>
        <div className="art-caption">
          <ScanBarcode size={34} />
          <span>Thiết bị di động doanh nghiệp</span>
        </div>
      </aside>
      <section className="login-right">
        <form className="login-form" onSubmit={login}>
          <img className="brand mobile-logo" src={logo} width="128" height="29" alt="UROVO" />
          <div className="lock-mark">
            <LockKeyhole size={24} />
          </div>
          <h1>Đăng nhập quản trị</h1>
          <p>Dùng tài khoản nhân viên UROVO để tiếp tục.</p>
          <label className="field">
            Tên đăng nhập
            <div className="input-icon">
              <UserRound />
              <input
                name="username"
                autoComplete="username"
                required
                minLength={3}
                spellCheck={false}
                placeholder="Nhập tên đăng nhập…"
              />
            </div>
          </label>
          <div className="field">
            <label htmlFor="login-password">Mật khẩu</label>
            <div className="input-icon">
              <LockKeyhole />
              <input
                id="login-password"
                name="password"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                required
                placeholder="Nhập mật khẩu…"
              />
              <IconButton title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShow(!show)}>
                {show ? <EyeOff /> : <Eye />}
              </IconButton>
            </div>
          </div>
          <ErrorMessage
            message={job.error || (expired ? 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.' : '')}
          />
          <button type="submit" className="btn primary" disabled={job.busy}>
            {job.busy ? (
              <>
                <LoaderCircle className="spin" />
                Đang đăng nhập…
              </>
            ) : (
              <>
                Đăng nhập <ArrowRight />
              </>
            )}
          </button>
        </form>
        <small>© {new Date().getFullYear()} UROVO Việt Nam</small>
      </section>
    </main>
  )
}

function ChangePassword({ close }: { close: () => void }) {
  const job = useJob()
  return (
    <Modal
      title="Đổi mật khẩu"
      busy={job.busy}
      close={close}
      footer={<Submit form="change-password" busy={job.busy} label="Đổi mật khẩu" />}
    >
      <form
        className="stack"
        id="change-password"
        onSubmit={(e) => {
          e.preventDefault()
          const { currentPassword, newPassword, repeat } = Object.fromEntries(
            new FormData(e.currentTarget),
          )
          if (newPassword !== repeat) return job.setError('Mật khẩu nhập lại chưa khớp.')
          job.run(async () => {
            await api('password', 'PUT', { currentPassword, newPassword })
            signOut()
          })
        }}
      >
        <p>Sau khi đổi mật khẩu, hãy đăng nhập lại trên các thiết bị của bạn.</p>
        <Field
          label="Mật khẩu hiện tại"
          name="currentPassword"
          autoComplete="current-password"
          type="password"
          required
        />
        <Field
          label="Mật khẩu mới (12–128 ký tự)"
          name="newPassword"
          autoComplete="new-password"
          type="password"
          minLength={12}
          maxLength={128}
          required
        />
        <Field
          label="Nhập lại mật khẩu mới"
          name="repeat"
          autoComplete="new-password"
          type="password"
          required
        />
        <ErrorMessage message={job.error} />
      </form>
    </Modal>
  )
}

const nav = [
  ['overview', 'Tổng quan', LayoutDashboard, 'catalog'],
  ['products', 'Sản phẩm', Box, 'catalog'],
  ['categories', 'Danh mục', FolderTree, 'catalog'],
  ['specs', 'Thông số', Settings2, 'catalog'],
  ['accessories', 'Phụ kiện', Boxes, 'catalog'],
  ['media', 'Thư viện ảnh', Images, 'catalog'],
  ['requests', 'Tư vấn & báo giá', MessagesSquare, 'sales'],
  ['users', 'Tài khoản', UsersRound, 'users'],
] as const

function Workspace({ user }: { user: User }) {
  const [hash, setHash] = useState(location.hash)
  const [change, setChange] = useState(false)
  const [menu, setMenu] = useState(false)
  const [signingOff, setSigningOff] = useState(false)
  const entries = nav.filter(
    ([, , , access]) =>
      user.role === 'admin' || (user.role === 'editor' ? access === 'catalog' : access === 'sales'),
  )
  const [slug, query] = hash.slice(1).split('?')
  const [page, title] = entries.find(([id]) => id === slug) ?? entries[0]
  useEffect(() => {
    const update = () => {
      setHash(location.hash)
      setMenu(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    document.title = title + ' · Quản trị UROVO'
  }, [title])
  useEffect(() => {
    if (!menu) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
    }
    const desktop = window.matchMedia('(min-width:931px)')
    const collapse = () => setMenu(false)
    desktop.addEventListener('change', collapse)
    document.querySelector<HTMLButtonElement>('.rail-logo button')?.focus()
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('keydown', escape)
      desktop.removeEventListener('change', collapse)
    }
  }, [menu])
  return (
    <div className={'app' + (menu ? ' menu-open' : '')}>
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('content')?.focus()
        }}
      >
        Đến nội dung
      </a>
      {menu && <button className="scrim" aria-label="Đóng điều hướng" onClick={() => setMenu(false)} />}
      <aside className="rail" id="navigation">
        <div className="rail-logo">
          <img className="brand" src={logo} width="120" height="28" alt="UROVO" />
          <IconButton title="Đóng trình đơn" onClick={() => setMenu(false)}>
            <X />
          </IconButton>
        </div>
        <nav aria-label="Quản trị">
          {entries.map(([key, text, Icon], i) => (
            <div key={key}>
              {i > 0 &&
                (key === 'products' ||
                  key === 'requests' ||
                  (key === 'users' && user.role !== 'admin')) && <hr />}
              <a
                href={'#' + key}
                onClick={() => setMenu(false)}
                aria-current={key === page ? 'page' : undefined}
              >
                <Icon />
                <span>{text}</span>
              </a>
            </div>
          ))}
        </nav>
        <div className="rail-foot">
          <button
            onClick={() => {
              setChange(true)
              setMenu(false)
            }}
          >
            <KeyRound />
            Đổi mật khẩu
          </button>
          <button
            disabled={signingOff}
            onClick={async () => {
              setSigningOff(true)
              try {
                await api('logout', 'POST')
              } catch {
                /* Luôn xóa phiên trên thiết bị này. */
              } finally {
                signOut()
              }
            }}
          >
            <LogOut />
            Đăng xuất
          </button>
        </div>
      </aside>
      <div className="work" inert={menu}>
        <header className="bar">
          <IconButton title="Mở trình đơn" onClick={() => setMenu(true)}>
            <Menu />
          </IconButton>
          <div className="crumb">
            <span>Quản trị</span>
            <ChevronRight />
            {title}
          </div>
          <div className="identity">
            <div className="avatar">{user.username.slice(0, 2).toUpperCase()}</div>
            <div>
              <strong>{user.username}</strong>
              <small>{roles[user.role]}</small>
            </div>
          </div>
        </header>
        <main key={hash} id="content" tabIndex={-1}>
          {page === 'overview' && <Overview canReadRequests={user.role === 'admin'} />}
          {page === 'products' && <Products query={new URLSearchParams(query)} />}
          {(page === 'categories' || page === 'specs' || page === 'accessories') && (
            <Definitions kind={page} />
          )}
          {page === 'media' && <Media />}
          {page === 'requests' && <Customers query={new URLSearchParams(query)} />}
          {page === 'users' && <Users self={user} />}
        </main>
      </div>
      {change && <ChangePassword close={() => setChange(false)} />}
      <Toast />
    </div>
  )
}

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [expired, setExpired] = useState(false)
  const [loading, setLoading] = useState(!!sessionStorage.getItem(sessionKey))
  useEffect(() => {
    const clear = () => {
      setExpired(false)
      setUser(null)
      history.replaceState(null, '', location.pathname)
      document.title = 'Đăng nhập · Quản trị UROVO'
    }
    window.addEventListener('urovo:signout', clear)
    if (sessionStorage.getItem(sessionKey))
      api<User>('me')
        .then(setUser)
        .catch(() => {
          signOut()
          setExpired(true)
        })
        .finally(() => setLoading(false))
    return () => window.removeEventListener('urovo:signout', clear)
  }, [])
  useEffect(() => {
    if (!user) return
    const until = Date.parse(sessionStorage.getItem('urovo.until') || '')
    if (!Number.isFinite(until)) return
    const timer = setTimeout(
      () => {
        signOut()
        setExpired(true)
      },
      Math.max(0, until - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [user])
  return loading ? (
    <Busy />
  ) : user ? (
    <Workspace user={user} />
  ) : (
    <Login done={setUser} expired={expired} />
  )
}

createRoot(document.getElementById('root')!).render(<App />)
