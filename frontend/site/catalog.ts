import { createContext, useContext, useEffect, useState } from 'react'
import { groups } from './content'

// Bản xem thử chỉ đọc các tệp đã xuất, không cần kết nối đến máy chủ nội bộ.
export const isDemo = import.meta.env.MODE === 'demo'
export const showcaseUrl = isDemo ? '/du-lieu/danh-muc.json' : '/api/showcase'
export function detailUrl(slug: string) {
  const key = encodeURIComponent(slug)
  return isDemo ? '/du-lieu/may/' + key + '.json' : '/api/products/' + key
}

export type Category = { slug: string; name: string; productCount: number }
type Photo = { type: string; url: string; title: string }
export type Attribute = { code: string; name: string; value: string; unit: string | null }
export type Card = {
  slug: string
  model: string
  primaryCategory: string
  label: string | null
  deviceType: string | null
  description: string | null
  cover: Photo | null
}
export type Entry = {
  card: Card
  menuImage?: string
  categories: string[]
  attributes: Attribute[]
}
export type Details = Card & {
  categories: { slug: string; name: string; isPrimary: boolean }[]
  specifications: (Attribute & { group: string | null })[]
  images: Photo[]
  accessories: {
    name: string
    slug: string
    imageUrl: string | null
    relation: 'included' | 'optional' | 'unknown'
  }[]
}
export type Showcase = { categories: Category[]; products: Entry[] }
export type Inquiry = {
  kind?: 'consultation' | 'quote'
  product?: string
  topic?: string
}
type SiteData = Showcase & {
  loading: boolean
  error: string
  contact: (input?: Inquiry) => void
}
export const SiteContext = createContext<SiteData | null>(null)
export function useSite() {
  const value = useContext(SiteContext)
  if (!value) throw new Error('Chưa khởi tạo danh mục.')
  return value
}

// Bỏ qua kết quả cũ khi người dùng đổi thiết bị so sánh liên tục.
export function useResource<T>(url: string) {
  const [result, setResult] = useState<{ url: string; data?: T; error?: string }>({
    url: '',
  })
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    async function read() {
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? 'Không tìm thấy sản phẩm.'
              : 'Không tải được dữ liệu. Vui lòng thử lại.',
          )
        }
        const data: T = await response.json()
        if (!controller.signal.aborted) setResult({ url, data })
      } catch (reason) {
        if (!controller.signal.aborted) {
          setResult({
            url,
            error:
              reason instanceof Error && !(reason instanceof TypeError)
                ? reason.message
                : 'Kết nối bị gián đoạn. Vui lòng thử lại.',
          })
        }
      }
    }
    void read()
    return () => controller.abort()
  }, [url])
  const current = url === result.url ? result : undefined
  return { data: current?.data, error: current?.error ?? '', loading: !!url && !current }
}

export function sortCategories(categories: Category[]) {
  const order = Object.keys(groups)
  const rank = (slug: string) =>
    order.includes(slug) ? order.indexOf(slug) : order.length
  return categories
    .filter((item) => item.productCount > 0)
    .sort((a, b) => rank(a.slug) - rank(b.slug))
    .map((item) => ({
      ...item,
      name:
        item.slug === 'smart-pos'
          ? 'Máy POS thông minh'
          : item.slug === 'softpos'
            ? 'Thanh toán SoftPOS'
            : item.name,
    }))
}

export function clean(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .trim()
}

// Chỉ Việt hóa khi hiển thị để giữ nguyên giá trị dùng cho bộ lọc và đối chiếu dữ liệu.
export function formatSpec(item: Attribute) {
  const value = /^\d+\.\d+$/.test(item.value)
    ? item.value.replace('.', ',')
    : item.value.replace(/(Wi-Fi 6|802\.11ax) ready/gi, 'Sẵn sàng cho $1')
  if (!item.unit || value.toLowerCase().endsWith(item.unit.toLowerCase())) return value
  return value + ' ' + item.unit
}
export const categoryPath = (slug: string) => '/danh-muc/' + encodeURIComponent(slug)
export const productPath = (slug: string) => '/san-pham/' + encodeURIComponent(slug)
