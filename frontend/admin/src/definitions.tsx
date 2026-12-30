import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { api, matches, notify, slugify, useData, useJob } from './api'
import {
  Busy,
  Confirm,
  Empty,
  ErrorMessage,
  Field,
  IconButton,
  Modal,
  Pager,
  SearchBox,
  Submit,
  Title,
} from './ui'

type Definition = {
  name: string
  slug?: string
  code?: string
  parentSlug?: string | null
  productCount?: number
  group?: string | null
  unit?: string | null
  valueType?: string
  sortOrder?: number
  filterable?: boolean
}
const info = {
  categories: ['Danh mục', 'danh mục', 'Sắp xếp sản phẩm theo nhóm thiết bị.'],
  specs: ['Thông số', 'thông số', 'Quản lý thuộc tính, đơn vị đo và bộ lọc sản phẩm.'],
  accessories: ['Phụ kiện', 'phụ kiện', 'Gắn phụ kiện với từng mẫu máy trong mục Sản phẩm.'],
}
const types: Record<string, string> = {
  text: 'Văn bản',
  numeric: 'Số',
  boolean: 'Đúng / sai',
  json: 'Dữ liệu JSON',
}
export function Definitions({ kind }: { kind: keyof typeof info }) {
  const list = useData<Definition[]>(kind)
  const [title, label, sub] = info[kind]
  const spec = kind === 'specs',
    cat = kind === 'categories'
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [draft, edit] = useState<Definition>()
  const [old, setOld] = useState('')
  const [ownCode, setOwnCode] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [target, setTarget] = useState<Definition>()
  const job = useJob()
  const code = (v: Definition) => v.code ?? v.slug ?? ''
  const start = (row?: Definition) => {
    edit(
      row ??
        (spec
          ? { name: '', valueType: 'text', sortOrder: (list.data?.length ?? 0) + 1, filterable: false }
          : { name: '' }),
    )
    setOld(row ? code(row) : '')
    setOwnCode(!!row)
    setDirty(false)
    job.setError('')
  }
  function patch(values: Partial<Definition>) {
    edit({ ...draft!, ...values })
    setDirty(true)
  }
  if (!list.data) return <Busy {...list} />
  const filtered = list.data.filter((v) => matches(q, v.name, code(v), v.group, v.unit))
  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / 10)))
  return (
    <>
      <Title title={title} sub={sub}>
        <button className="btn primary" onClick={() => start()}>
          <Plus />
          Thêm {label}
        </button>
      </Title>
      <section className="panel">
        <div className="toolbar">
          <SearchBox
            hint={'Tìm ' + label}
            value={q}
            set={(v) => {
              setQ(v)
              setPage(1)
            }}
          />
          <small>
            {filtered.length} {label}
          </small>
        </div>
        {!filtered.length ? (
          <Empty text={'Không tìm thấy ' + label} />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Tên {label}</th>
                  <th>Mã</th>
                  {cat && (
                    <>
                      <th>Danh mục cha</th>
                      <th>Sản phẩm</th>
                    </>
                  )}
                  {spec && (
                    <>
                      <th>Nhóm</th>
                      <th>Kiểu dữ liệu</th>
                      <th>Dùng để lọc</th>
                    </>
                  )}
                  <th>
                    <span className="sr">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice((current - 1) * 10, current * 10).map((v) => (
                  <tr key={code(v)}>
                    <td>
                      <button className="text-button" onClick={() => start(v)}>
                        {v.name} {v.unit && '(' + v.unit + ')'}
                      </button>
                    </td>
                    <td translate="no">{code(v)}</td>
                    {cat && (
                      <>
                        <td>{list.data!.find((r) => r.slug === v.parentSlug)?.name || '—'}</td>
                        <td>
                          <a className="link" href={'#products?category=' + v.slug}>
                            {v.productCount} sản phẩm
                          </a>
                        </td>
                      </>
                    )}
                    {spec && (
                      <>
                        <td>{v.group || '—'}</td>
                        <td>{types[v.valueType!]}</td>
                        <td>{v.filterable ? <span className="pill green">Có</span> : 'Không'}</td>
                      </>
                    )}
                    <td>
                      <div className="row actions">
                        <IconButton title={'Sửa ' + v.name} onClick={() => start(v)}>
                          <Pencil />
                        </IconButton>
                        <IconButton
                          title={'Xóa ' + v.name}
                          danger
                          onClick={() => {
                            job.setError('')
                            setTarget(v)
                          }}
                        >
                          <Trash2 />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={current} size={10} total={filtered.length} set={setPage} />
      </section>
      {target && (
        <Confirm
          title={'Xóa ' + label + '?'}
          text={'“' + target.name + '” sẽ bị xóa vĩnh viễn nếu không còn được sử dụng.'}
          label={'Xóa ' + label}
          error={job.error}
          close={() => setTarget(undefined)}
          busy={job.busy}
          action={() =>
            job.run(async () => {
              await api(kind + '/' + code(target), 'DELETE')
              setTarget(undefined)
              list.reload()
              notify('Đã xóa ' + label)
            })
          }
        />
      )}
      {draft && (
        <Modal
          title={(old ? 'Sửa ' : 'Thêm ') + label}
          close={() => edit(undefined)}
          dirty={dirty}
          busy={job.busy}
          footer={
            <Submit form="definition" busy={job.busy} label={old ? 'Lưu thay đổi' : 'Thêm ' + label} />
          }
        >
          <form
            id="definition"
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              job.run(async () => {
                await api(kind + (old ? '/' + old : ''), old ? 'PUT' : 'POST', draft)
                edit(undefined)
                list.reload()
                notify('Đã lưu ' + label)
              })
            }}
          >
            <Field
              label={'Tên ' + label}
              value={draft.name}
              required
              maxLength={150}
              onChange={(e) => {
                const name = e.target.value
                patch({ name, ...(!ownCode ? { [spec ? 'code' : 'slug']: slugify(name) } : {}) })
              }}
            />
            <Field
              label={'Mã ' + label}
              value={code(draft)}
              readOnly={!!old}
              spellCheck={false}
              required
              maxLength={80}
              title="Chữ thường không dấu, số, gạch ngang hoặc gạch dưới"
              pattern="[a-z0-9][a-z0-9_\-]{0,79}"
              onChange={(e) => {
                setOwnCode(true)
                patch({ [spec ? 'code' : 'slug']: e.target.value })
              }}
            />
            {cat && (
              <label className="field">
                Danh mục cha
                <select
                  value={draft.parentSlug ?? ''}
                  onChange={(e) => patch({ parentSlug: e.target.value || null })}
                >
                  <option value="">Không có</option>
                  {list.data
                    .filter((v) => v.slug !== old)
                    .map((v) => (
                      <option value={v.slug} key={v.slug}>
                        {v.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {spec && (
              <>
                <div className="pairs">
                  <Field
                    label="Nhóm"
                    value={draft.group ?? ''}
                    onChange={(e) => patch({ group: e.target.value })}
                  />
                  <Field
                    label="Đơn vị"
                    value={draft.unit ?? ''}
                    onChange={(e) => patch({ unit: e.target.value })}
                  />
                  <label className="field">
                    Kiểu dữ liệu
                    <select
                      value={draft.valueType}
                      disabled={!!old}
                      onChange={(e) => patch({ valueType: e.target.value })}
                    >
                      {Object.entries(types).map(([key, text]) => (
                        <option key={key} value={key}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field
                    type="number"
                    label="Thứ tự"
                    required
                    value={draft.sortOrder}
                    onChange={(e) => patch({ sortOrder: +e.target.value })}
                  />
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={draft.filterable}
                    onChange={(e) => patch({ filterable: e.target.checked })}
                  />
                  Dùng để lọc sản phẩm
                </label>
              </>
            )}
            <ErrorMessage message={job.error} />
          </form>
        </Modal>
      )}
    </>
  )
}
