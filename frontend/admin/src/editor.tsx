import { useState, type FormEvent } from 'react'
import { ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  api,
  notify,
  slugify,
  useData,
  useJob,
  type Accessory,
  type Category,
  type ProductForm,
  type Spec,
} from './api'
import { Busy, Confirm, Empty, ErrorMessage, Field, IconButton, Modal, Submit } from './ui'
import { PhotoField } from './media'

const blank: ProductForm = {
  slug: '',
  model: '',
  description: '',
  primaryCategory: '',
  additionalCategories: [],
  specifications: {},
  deviceType: '',
  label: '',
  coverUrl: '',
  coverTitle: '',
}

export function ProductEditor({
  slug,
  close,
  refresh,
}: {
  slug: string
  close: () => void
  refresh: () => void
}) {
  const [id, setId] = useState(slug)
  const [tab, setTab] = useState(0)
  const product = useData<ProductForm>(id ? 'products/' + id : null)
  const categories = useData<Category[]>('categories')
  const specs = useData<Spec[]>('specs')
  const job = useJob()
  const [draft, setDraft] = useState<ProductForm>()
  const [ownCode, setOwnCode] = useState(!!slug)
  const values = draft ?? (id ? product.data : blank)
  function change(patch: Partial<ProductForm>) {
    setDraft({ ...values!, ...patch })
  }
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!values) return
    const filled = Object.fromEntries(Object.entries(values.specifications).filter(([, v]) => v.trim()))
    if (!values.coverUrl) return job.setError('Chọn ảnh đại diện cho sản phẩm.')
    if (!Object.keys(filled).length) return job.setError('Nhập ít nhất một thông số cho sản phẩm.')
    job.run(async () => {
      await api('products' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', {
        ...values,
        specifications: filled,
      })
      refresh()
      if (id) {
        close()
        notify('Đã cập nhật ' + values.model)
      } else {
        setId(values.slug)
        setDraft(undefined)
        setOwnCode(true)
        setTab(1)
      }
    })
  }
  const visible = !!values && categories.data && specs.data
  return (
    <Modal
      drawer
      wide
      title={id ? values?.model || 'Sửa sản phẩm' : 'Thêm sản phẩm'}
      close={close}
      dirty={!!draft}
      busy={job.busy}
      footer={
        tab === 0 && (
          <Submit
            form="product"
            busy={job.busy || !visible}
            label={id ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
          />
        )
      }
    >
      {!values || !categories.data || !specs.data ? (
        <Busy
          error={product.error || categories.error || specs.error}
          reload={() => {
            product.reload()
            categories.reload()
            specs.reload()
          }}
        />
      ) : (
        <>
          {id && (
            <div className="tabs">
              {['Thông tin & thông số', 'Ảnh sản phẩm', 'Phụ kiện'].map((name, i) => (
                <button type="button" key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>
                  {name}
                </button>
              ))}
            </div>
          )}
          {tab === 0 ? (
            <form id="product" className="stack" onSubmit={save}>
              <PhotoField
                label="Ảnh đại diện *"
                value={values.coverUrl}
                onChange={(coverUrl) => change({ coverUrl })}
              />
              <div className="pairs">
                <Field
                  required
                  label="Tên mẫu máy"
                  maxLength={150}
                  value={values.model}
                  onChange={(e) =>
                    change({
                      model: e.target.value,
                      ...(!ownCode ? { slug: slugify(e.target.value) } : {}),
                    })
                  }
                />
                <Field
                  label="Mã đường dẫn"
                  title="Chữ thường không dấu, số, gạch ngang hoặc gạch dưới"
                  pattern="[a-z0-9][a-z0-9_\-]{0,79}"
                  required
                  readOnly={!!id}
                  value={values.slug}
                  onChange={(e) => {
                    setOwnCode(true)
                    change({ slug: e.target.value })
                  }}
                />
                <Field
                  label="Kiểu thiết bị"
                  value={values.deviceType ?? ''}
                  maxLength={150}
                  onChange={(e) => change({ deviceType: e.target.value })}
                />
                <Field
                  label="Nhãn"
                  value={values.label ?? ''}
                  placeholder="Ví dụ Mới…"
                  maxLength={80}
                  onChange={(e) => change({ label: e.target.value })}
                />
                <Field
                  label="Tên ảnh đại diện"
                  maxLength={250}
                  value={values.coverTitle ?? ''}
                  onChange={(e) => change({ coverTitle: e.target.value })}
                />
                <label className="field">
                  <span>
                    Danh mục chính <b>*</b>
                  </span>
                  <select
                    required
                    value={values.primaryCategory}
                    onChange={(e) =>
                      change({
                        primaryCategory: e.target.value,
                        additionalCategories: values.additionalCategories.filter(
                          (v) => v !== e.target.value,
                        ),
                      })
                    }
                  >
                    <option value="">Chọn danh mục…</option>
                    {categories.data.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <details open={values.additionalCategories.length > 0}>
                <summary>
                  Danh mục bổ sung ({values.additionalCategories.length}) <ChevronDown />
                </summary>
                <div className="pairs">
                  {categories.data
                    .filter((c) => c.slug !== values.primaryCategory)
                    .map((c) => (
                      <label key={c.slug} className="check">
                        <input
                          type="checkbox"
                          checked={values.additionalCategories.includes(c.slug)}
                          onChange={(e) =>
                            change({
                              additionalCategories: e.target.checked
                                ? [...values.additionalCategories, c.slug]
                                : values.additionalCategories.filter((v) => v !== c.slug),
                            })
                          }
                        />
                        {c.name}
                      </label>
                    ))}
                </div>
              </details>
              <label className="field">
                Mô tả ngắn
                <textarea
                  maxLength={3000}
                  rows={3}
                  value={values.description ?? ''}
                  onChange={(e) => change({ description: e.target.value })}
                />
              </label>
              <div>
                <h3>Thông số kỹ thuật</h3>
                <p className="note">Chỉ nhập thông số phù hợp. Xóa nội dung để bỏ thông số.</p>
              </div>
              {Array.from(new Set(specs.data.map((s) => s.group))).map((group) => (
                <details key={group || 'other'} open>
                  <summary>
                    {group || 'Thông số khác'}
                    <ChevronDown />
                  </summary>
                  <div className="pairs">
                    {specs
                      .data!.filter((s) => s.group === group)
                      .map((s) => (
                        <Field
                          key={s.code}
                          name={s.code}
                          label={s.name + (s.unit ? ' (' + s.unit + ')' : '')}
                          maxLength={2000}
                          placeholder={
                            s.valueType === 'numeric'
                              ? 'Nhập số…'
                              : s.valueType === 'boolean'
                                ? 'true hoặc false…'
                                : s.valueType === 'json'
                                  ? 'Dữ liệu JSON…'
                                  : ''
                          }
                          value={values.specifications[s.code] ?? ''}
                          onChange={(e) =>
                            change({
                              specifications: { ...values.specifications, [s.code]: e.target.value },
                            })
                          }
                        />
                      ))}
                  </div>
                </details>
              ))}
              {!id && <p className="note">Sau khi tạo, bạn có thể thêm ảnh và gắn phụ kiện.</p>}
              <ErrorMessage message={job.error} />
            </form>
          ) : (
            <Relations key={tab} id={id} pictures={tab === 1} />
          )}
        </>
      )}
    </Modal>
  )
}

type Link = {
  id?: number
  slug?: string
  name?: string
  type?: string
  title?: string
  url?: string
  imageUrl?: string
  sortOrder: number
  relation?: string
}
const types = ['Ảnh danh mục', 'Ảnh bìa', 'Tính năng', 'Ứng dụng', 'Phụ kiện']
const relations: Record<string, string> = {
  included: 'Kèm máy',
  optional: 'Tùy chọn',
  unknown: 'Chưa xác định',
}

function Relations({ id, pictures }: { id: string; pictures: boolean }) {
  const path = 'products/' + id + (pictures ? '/images' : '/accessories')
  const list = useData<Link[]>(path)
  const acc = useData<Accessory[]>(pictures ? null : 'accessories')
  const [initial, setInitial] = useState<Link>()
  const [draft, setDraft] = useState<Link>()
  const [target, setTarget] = useState<Link>()
  const job = useJob()
  const current = initial ? (draft ?? initial) : undefined
  const open = (v: Link) => {
    setInitial(v)
    setDraft(undefined)
    job.setError('')
  }
  const update = (v: Partial<Link>) => setDraft({ ...current!, ...v })
  const title = pictures ? 'Ảnh sản phẩm' : 'Phụ kiện'
  const uri = (v: Link) => path + '/' + (pictures ? v.id : v.slug)
  if (!list.data || (!pictures && !acc.data))
    return (
      <Busy
        error={list.error || acc.error}
        reload={() => {
          list.reload()
          acc.reload()
        }}
      />
    )
  return (
    <>
      <div className="toolbar">
        <span>
          {title} ({list.data.length})
        </span>
        <button
          type="button"
          className="btn primary"
          onClick={() =>
            open({ sortOrder: list.data!.length + 1, type: types[2], relation: 'optional' })
          }
        >
          <Plus />
          {pictures ? 'Thêm ảnh' : 'Gắn phụ kiện'}
        </button>
      </div>
      {list.data.length === 0 && <Empty text={pictures ? 'Chưa có ảnh' : 'Chưa gắn phụ kiện'} />}
      {list.data.map((row) => (
        <div className="relation" key={row.id ?? row.slug}>
          {(row.url || row.imageUrl) && (
            <img width={58} height={52} src={row.url || row.imageUrl} alt="" loading="lazy" />
          )}
          <div>
            <strong>{row.name || row.title}</strong>
            <small>{row.type || relations[row.relation!]}</small>
          </div>
          {row.type !== 'Ảnh đại diện' && (
            <>
              <IconButton title={'Sửa ' + (row.title || row.name)} onClick={() => open(row)}>
                <Pencil />
              </IconButton>
              <IconButton
                title={'Gỡ ' + (row.title || row.name)}
                danger
                onClick={() => {
                  job.setError('')
                  setTarget(row)
                }}
              >
                <Trash2 />
              </IconButton>
            </>
          )}
        </div>
      ))}
      {target && (
        <Confirm
          title={'Gỡ ' + (pictures ? 'ảnh' : 'phụ kiện') + '?'}
          text="Chỉ gỡ liên kết với mẫu máy này."
          label="Gỡ liên kết"
          close={() => setTarget(undefined)}
          busy={job.busy}
          error={job.error}
          action={() =>
            job.run(async () => {
              await api(uri(target), 'DELETE')
              setTarget(undefined)
              list.reload()
            })
          }
        />
      )}
      {current && (
        <Modal
          title={title}
          close={() => setInitial(undefined)}
          dirty={!!draft}
          busy={job.busy}
          footer={<Submit form="link" busy={job.busy} />}
        >
          <form
            className="stack"
            id="link"
            onSubmit={(e) => {
              e.preventDefault()
              if (pictures && !current.url) return job.setError('Chọn ảnh trong thư viện.')
              job.run(async () => {
                const post = pictures && !current.id
                await api(post ? path : uri(current), post ? 'POST' : 'PUT', {
                  ...current,
                  imageUrl: current.imageUrl || null,
                })
                list.reload()
                setInitial(undefined)
                setDraft(undefined)
              })
            }}
          >
            <PhotoField
              label={pictures ? 'Ảnh *' : 'Ảnh phụ kiện'}
              value={current.url || current.imageUrl || ''}
              onChange={(url) => update(pictures ? { url } : { imageUrl: url })}
            />
            {pictures ? (
              <>
                <Field
                  label="Tên ảnh"
                  value={current.title ?? ''}
                  required
                  onChange={(e) => update({ title: e.target.value })}
                />
                <label className="field">
                  Loại ảnh
                  <select value={current.type} onChange={(e) => update({ type: e.target.value })}>
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  Phụ kiện
                  <select
                    required
                    disabled={!!initial?.slug}
                    value={current.slug ?? ''}
                    onChange={(e) => update({ slug: e.target.value })}
                  >
                    <option value="">Chọn phụ kiện…</option>
                    {acc.data!.map((a) => (
                      <option
                        key={a.slug}
                        value={a.slug}
                        disabled={list.data!.some((l) => l.slug === a.slug)}
                      >
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Hình thức
                  <select
                    value={current.relation}
                    onChange={(e) => update({ relation: e.target.value })}
                  >
                    {Object.entries(relations).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <Field
              label="Thứ tự"
              type="number"
              required
              value={current.sortOrder}
              onChange={(e) => update({ sortOrder: +e.target.value })}
            />
            <ErrorMessage message={job.error} />
          </form>
        </Modal>
      )}
    </>
  )
}
