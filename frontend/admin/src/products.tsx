import { useState } from 'react'
import {
  ArrowUpRight,
  Box,
  ChevronRight,
  Eye,
  EyeOff,
  FolderTree,
  Images,
  MessagesSquare,
  Pencil,
  Plus,
} from 'lucide-react'
import {
  api,
  date,
  matches,
  notify,
  number,
  useData,
  useJob,
  type Category,
  type Product,
  type Page,
  type Photo,
  type Customer,
} from './api'
import { Busy, Confirm, Empty, IconButton, Pager, SearchBox, Title } from './ui'
import { ProductEditor } from './editor'

function ProductTable({
  rows,
  cats,
  edit,
  toggle,
}: {
  rows: Product[]
  cats: Category[]
  edit: (slug: string) => void
  toggle?: (item: Product) => void
}) {
  if (!rows.length) return <Empty text="Không có sản phẩm phù hợp">Thử đổi từ khóa hoặc bộ lọc.</Empty>
  return (
    <div className="table-scroll">
      <table className="products">
        <thead>
          <tr>
            <th>Sản phẩm</th>
            <th>Danh mục</th>
            <th>Trạng thái</th>
            {toggle && <th>Cập nhật</th>}
            <th>
              <span className="sr">Thao tác</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const category = cats.find((c) => c.slug === p.categories[0])?.name
            return (
              <tr key={p.slug}>
                <td>
                  <button className="product-btn" onClick={() => edit(p.slug)}>
                    <img height={48} width={48} src={p.coverUrl} alt="" />
                    <div>
                      <strong translate="no">{p.model}</strong>
                      <small>{p.deviceType || category}</small>
                    </div>
                  </button>
                </td>
                <td>
                  {category} {p.categories.length > 1 && <small> +{p.categories.length - 1}</small>}
                </td>
                <td>
                  <span className={'pill ' + (p.archived ? 'gray' : 'green')}>
                    {p.archived ? 'Đã ẩn' : 'Hiển thị'}
                  </span>
                </td>
                {toggle && <td>{date(p.updatedAt)}</td>}
                <td>
                  <div className="row actions">
                    <IconButton title={'Sửa ' + p.model} onClick={() => edit(p.slug)}>
                      {toggle ? <Pencil /> : <ChevronRight />}
                    </IconButton>
                    {toggle && (
                      <IconButton
                        title={(p.archived ? 'Khôi phục ' : 'Ẩn ') + p.model}
                        onClick={() => toggle(p)}
                      >
                        {p.archived ? <Eye /> : <EyeOff />}
                      </IconButton>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Overview({ canReadRequests }: { canReadRequests: boolean }) {
  const products = useData<Product[]>('products')
  const categories = useData<Category[]>('categories')
  const media = useData<Page<Photo>>('media?pageSize=1')
  const leads = useData<Page<Customer>>(canReadRequests ? 'requests?status=new&pageSize=1' : null)
  const [edit, setEdit] = useState<string | null>(null)
  const data = products.data
  const cats = categories.data
  if (!data || !cats)
    return (
      <Busy
        error={products.error || categories.error}
        reload={() => {
          products.reload()
          categories.reload()
        }}
      />
    )
  const sorted = [...cats].sort((a, b) => b.productCount - a.productCount)
  const counts = [
    { name: 'Sản phẩm', icon: Box, count: data.length, to: 'products', color: 'blue' },
    { name: 'Danh mục', icon: FolderTree, count: cats.length, to: 'categories', color: 'purple' },
    { name: 'Ảnh thư viện', icon: Images, count: media.data?.total, to: 'media', color: 'teal' },
    ...(canReadRequests
      ? [
          {
            name: 'Yêu cầu mới',
            icon: MessagesSquare,
            count: leads.data?.total,
            to: 'requests?status=new',
            color: 'orange',
          },
        ]
      : []),
  ]
  return (
    <>
      <Title
        title="Tổng quan"
        sub={new Date().toLocaleDateString('vi-VN', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })}
      >
        <button className="btn primary" onClick={() => setEdit('')}>
          <Plus />
          Thêm sản phẩm
        </button>
      </Title>
      <div className="metrics panel">
        {counts.map(({ name, icon: Icon, count, to, color }) => (
          <a key={to} href={'#' + to}>
            <span className={'metric-icon ' + color}>
              <Icon size={23} />
            </span>
            <div>
              <small>{name}</small>
              <strong>{count == null ? '—' : number(count)}</strong>
            </div>
          </a>
        ))}
      </div>
      <div className="overview-grid">
        <section className="panel">
          <div className="panel-title">
            <h2>Sản phẩm vừa cập nhật</h2>
            <a href="#products">
              Xem tất cả <ArrowUpRight />
            </a>
          </div>
          <ProductTable rows={data.slice(0, 6)} cats={cats} edit={setEdit} />
        </section>
        <section className="panel distribution">
          <div className="panel-title">
            <h2>Sản phẩm theo danh mục</h2>
          </div>
          <div className="chart">
            {sorted.slice(0, 8).map((c) => (
              <a href={'#products?category=' + encodeURIComponent(c.slug)} key={c.slug}>
                <span>{c.name}</span>
                <b>{number(c.productCount)}</b>
                <div>
                  <i
                    style={{ width: (c.productCount / Math.max(1, sorted[0].productCount)) * 100 + '%' }}
                  />
                </div>
              </a>
            ))}
          </div>
          <small>Một sản phẩm có thể thuộc nhiều danh mục.</small>
        </section>
      </div>
      {edit !== null && (
        <ProductEditor
          slug={edit}
          close={() => setEdit(null)}
          refresh={() => {
            products.reload()
            categories.reload()
            media.reload()
          }}
        />
      )}
    </>
  )
}

export function Products({ query }: { query: URLSearchParams }) {
  const products = useData<Product[]>('products')
  const categories = useData<Category[]>('categories')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState(query.get('category') || '')
  const [state, setState] = useState('all')
  const [page, setPage] = useState(1)
  const [edit, setEdit] = useState<string | null>(null)
  const [target, setTarget] = useState<Product | null>(null)
  const job = useJob()
  const data = products.data
  const cats = categories.data
  if (!data || !cats)
    return (
      <Busy
        error={products.error || categories.error}
        reload={() => {
          products.reload()
          categories.reload()
        }}
      />
    )
  const hidden = data.filter((p) => p.archived).length
  const filtered = data.filter(
    (p) =>
      matches(q, p.model, p.slug, p.deviceType, p.label) &&
      (!filter || p.categories.includes(filter)) &&
      (state === 'all' || (state === 'hidden') === p.archived),
  )
  const size = 8
  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / size)))
  const refresh = () => {
    products.reload()
    categories.reload()
  }
  return (
    <>
      <Title title="Sản phẩm" sub="Quản lý thông tin, hình ảnh và phụ kiện của từng mẫu máy.">
        <button className="btn primary" onClick={() => setEdit('')}>
          <Plus />
          Thêm sản phẩm
        </button>
      </Title>
      <div className="panel">
        <div className="tabs">
          {[
            ['all', 'Tất cả', data.length],
            ['active', 'Đang hiển thị', data.length - hidden],
            ['hidden', 'Đã ẩn', hidden],
          ].map(([value, text, n]) => (
            <button
              key={value}
              aria-pressed={state === value}
              onClick={() => {
                setState(String(value))
                setPage(1)
              }}
            >
              {text}
              <span>{n}</span>
            </button>
          ))}
        </div>
        <div className="toolbar">
          <SearchBox
            value={q}
            hint="Tìm sản phẩm, mã máy"
            set={(v) => {
              setQ(v)
              setPage(1)
            }}
          />
          <select
            aria-label="Danh mục sản phẩm"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Tất cả danh mục</option>
            {cats.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <ProductTable
          rows={filtered.slice((current - 1) * size, current * size)}
          cats={cats}
          edit={setEdit}
          toggle={(item) => {
            job.setError('')
            setTarget(item)
          }}
        />
        <Pager page={current} size={size} total={filtered.length} set={setPage} />
      </div>
      {edit !== null && <ProductEditor slug={edit} close={() => setEdit(null)} refresh={refresh} />}
      {target && (
        <Confirm
          title={(target.archived ? 'Khôi phục ' : 'Ẩn ') + target.model + '?'}
          text={
            target.archived
              ? 'Sản phẩm sẽ xuất hiện trong danh mục công khai.'
              : 'Khách sẽ không tìm thấy sản phẩm này. Bạn có thể khôi phục trong mục Đã ẩn.'
          }
          label={target.archived ? 'Khôi phục' : 'Ẩn sản phẩm'}
          close={() => setTarget(null)}
          busy={job.busy}
          error={job.error}
          action={() =>
            job.run(async () => {
              await api(
                'products/' + target.slug + (target.archived ? '/restore' : ''),
                target.archived ? 'POST' : 'DELETE',
              )
              notify(target.archived ? 'Đã khôi phục sản phẩm' : 'Đã ẩn sản phẩm')
              setTarget(null)
              refresh()
            })
          }
        />
      )}
    </>
  )
}
