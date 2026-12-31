import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/be-vietnam-pro/700.css'

import {
  SiteContext,
  showcaseUrl,
  sortCategories,
  useResource,
  type Inquiry,
  type Showcase,
} from './catalog'
import { Header, Footer } from './Navigation'
import { Home } from './Home'
import { Products, CategoryPage, SearchPage } from './Listing'
import { DevicePage } from './Device'
import { ContactDialog, ContactPage } from './Contact'
import { Industries, IndustryPage, SoftwarePage } from './Solutions'
import { About, CompanyPage } from './Company'
import { ResourceCenter, ArticlePage, Support, Information, Missing } from './Resources'
import { articles } from './articles'
import { industries } from './content'
import './base.css'
import './navigation.css'
import './home.css'
import './contact.css'
import './products.css'
import './pages.css'

// Mỗi trang có một địa chỉ thật, có thể tải lại hoặc gửi riêng đường dẫn cho khách.
const path = location.pathname.replace(/\/+$/, '') || '/'

function CurrentPage() {
  const segments = path.slice(1).split('/')
  if (segments.length > 2) return <Missing />
  const [section, slug] = segments

  if (path === '/') return <Home />
  if (path === '/lien-he') return <ContactPage />

  // Dùng cùng mã đường dẫn với danh mục và sản phẩm của API.
  if (path === '/san-pham') return <Products />
  if (path === '/tim-kiem') return <SearchPage />
  if (slug && section === 'danh-muc') return <CategoryPage slug={slug} />
  if (slug && section === 'san-pham') return <DevicePage slug={slug} />

  if (path === '/gioi-thieu') return <About />
  if (path === '/nganh-nghe') return <Industries />
  if (section === 'nganh-nghe') {
    const industry = industries.find((item) => item.slug === slug)
    if (industry) return <IndustryPage industry={industry} />
  }
  if (path === '/phan-mem' || path === '/phan-mem/tri-tue-nhan-tao')
    return <SoftwarePage ai={!!slug} />
  if (path === '/doi-tac' || path === '/phat-trien-ben-vung')
    return <CompanyPage partners={path === '/doi-tac'} />

  if (path === '/tai-nguyen') return <ResourceCenter />
  if (section === 'bai-viet') {
    const item = articles.find((article) => article.slug === slug)
    if (item) return <ArticlePage item={item} />
  }
  if (path === '/ho-tro') return <Support />
  if (path === '/chinh-sach' || path === '/dieu-khoan')
    return <Information privacy={path === '/chinh-sach'} />
  return <Missing />
}

function App() {
  const [inquiry, setInquiry] = useState<Inquiry | null>(null)
  const { data, error, loading } = useResource<Showcase>(showcaseUrl)

  // Khi mở liên kết trực tiếp, tìm điểm đến sau khi React đã dựng trang.
  useEffect(() => {
    const id = location.hash.slice(1)
    if (id && !window.scrollY) {
      document.getElementById(id)?.scrollIntoView({ behavior: 'instant' })
    }
  }, [])

  // Dùng tiêu đề thực của trang kể cả khi danh mục được tải sau giao diện.
  useEffect(() => {
    if (path === '/' || path.startsWith('/san-pham/')) return
    const title = document.querySelector('main h1')?.textContent
    if (title) document.title = title + ' | UROVO Việt Nam'
  }, [data])

  const context = {
    products: data?.products ?? [],
    categories: sortCategories(data?.categories ?? []),
    error,
    loading,
    contact: (input: Inquiry = {}) => setInquiry(input),
  }

  return (
    <SiteContext.Provider value={context}>
      <Header home={path === '/'} />
      <main id="noi-dung">
        <CurrentPage />
      </main>
      <Footer />
      {inquiry && <ContactDialog initial={inquiry} close={() => setInquiry(null)} />}
    </SiteContext.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
