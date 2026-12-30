import { useEffect, useState } from 'react'

export type Role = 'admin' | 'editor' | 'sales'
export type User = { id: number; username: string; role: Role; enabled?: boolean; createdAt?: string }
export type Category = { slug: string; name: string; parentSlug: string | null; productCount: number }
export type Spec = {
  code: string
  name: string
  group: string | null
  unit: string | null
  valueType: string
  sortOrder: number
  filterable: boolean
}
export type Accessory = { slug: string; name: string }
export type Product = {
  slug: string
  model: string
  label: string | null
  deviceType: string | null
  archived: boolean
  coverUrl: string
  updatedAt: string
  categories: string[]
}
export type ProductForm = {
  slug: string
  model: string
  label: string | null
  deviceType: string | null
  description: string | null
  coverUrl: string
  coverTitle: string | null
  primaryCategory: string
  additionalCategories: string[]
  specifications: Record<string, string>
}
export type Photo = { key: string; title: string; url: string }
export type Customer = {
  id: number
  kind: 'consultation' | 'quote'
  customerName: string
  productModel: string | null
  status: string
  phone: string | null
  email: string | null
  quantity: number | null
  message: string | null
  staffNote: string | null
  createdAt: string
  updatedBy: string | null
}
export type Page<T> = { page: number; pageSize: number; total: number; items: T[] }
export type Layer = [number, number, number, number, string, string?]
export type Translation = { title: string; layers?: Layer[] }

export const roles = { admin: 'Quản trị viên', editor: 'Biên tập viên', sales: 'Kinh doanh' }
export const number = (n: number) => n.toLocaleString('vi-VN')
export const date = (s: string) =>
  new Date(s).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
export const slugify = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
export const matches = (q: string, ...values: (string | null | undefined)[]) =>
  fold(values.join(' ')).includes(fold(q.trim()))
export const sessionKey = 'urovo.session'
export const logo = '/uploads/urovo/site/products/image-logo-df3a6b44491a.svg'
export function signOut() {
  sessionStorage.removeItem(sessionKey)
  sessionStorage.removeItem('urovo.until')
  window.dispatchEvent(new Event('urovo:signout'))
}

export async function api<T = void>(
  path: string,
  method = 'GET',
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const token = sessionStorage.getItem(sessionKey)
  const headers = new Headers()
  if (token && path !== 'login') headers.set('Authorization', 'Bearer ' + token)
  let body: BodyInit | undefined
  if (data instanceof File) {
    headers.set('Content-Type', data.type)
    body = data
  } else if (data !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(data)
  }
  const response = await fetch('/api/admin/' + path, {
    headers,
    method,
    body,
    signal,
    cache: 'no-store',
  })
  if (!response.ok) {
    if (response.status === 401 && path !== 'login' && token === sessionStorage.getItem(sessionKey))
      signOut()
    const issue = await response.json().catch(() => null)
    throw new Error(issue?.title || 'Không thể xử lý yêu cầu. Vui lòng thử lại.')
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

export function errorText(e: unknown) {
  return e instanceof Error && !(e instanceof TypeError)
    ? e.message
    : 'Không thể kết nối. Hãy kiểm tra mạng rồi thử lại.'
}

export function useData<T>(path: string | null) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>()
  const [key, bump] = useState(0)
  const reload = () => bump((k) => k + 1)
  useEffect(() => {
    if (!path) return
    const abort = new AbortController()
    setState((s) => (s?.path === path && s.data ? s : undefined))
    api<T>(path, 'GET', undefined, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setState({ path, data })
      })
      .catch((e) => {
        if (!abort.signal.aborted) setState({ path, error: errorText(e) })
      })
    return () => abort.abort()
  }, [key, path])
  return {
    data: state?.path === path ? state?.data : undefined,
    error: state?.path === path ? state?.error : undefined,
    reload,
  }
}

export function useJob() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

export function notify(text: string) {
  window.dispatchEvent(new CustomEvent('urovo:notice', { detail: text }))
}
export function useDelayed(value: string, delay = 250) {
  const [term, setTerm] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setTerm(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return term
}
