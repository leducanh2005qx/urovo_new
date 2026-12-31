import { useEffect, useRef, useState } from 'react'
import { ImagePlus, LoaderCircle, Plus, RotateCcw, Trash2, Upload } from 'lucide-react'
import {
  api,
  notify,
  number,
  useData,
  useDelayed,
  useJob,
  type Page,
  type Photo,
  type Translation,
} from './api'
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

declare global {
  interface Window {
    UrovoVI: {
      setup: (data: Record<string, Translation>) => void
      lookup: (url: string) => Translation | undefined
      create: (url: string, title: string) => HTMLElement
    }
  }
}

type GalleryProps = { choose?: (url: string) => void; close?: () => void }
function photoGroup(p: Photo) {
  const group = p.url.split('/')[3]
  if (group === 'managed') return 'Ảnh tải lên'
  if (group === 'site') return 'Ảnh dùng chung'
  return group.replaceAll('-', ' ').toUpperCase()
}
export function Media({ choose, close }: GalleryProps) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selected, select] = useState<Photo>()
  const [newPhoto, setNewPhoto] = useState<Photo>()
  const job = useJob()
  const q = useDelayed(query)
  const size = choose ? 9 : 12
  const list = useData<Page<Photo>>(
    'media?pageSize=' + size + '&page=' + page + '&q=' + encodeURIComponent(q),
  )
  const upload = (
    <label className={'btn primary upload' + (job.busy ? ' disabled' : '')}>
      {job.busy ? (
        <>
          <LoaderCircle className="spin" />
          Đang tải…
        </>
      ) : (
        <>
          <Upload />
          Tải ảnh lên
        </>
      )}
      <input
        className="sr"
        type="file"
        disabled={job.busy}
        name="image"
        accept="image/png,image/webp,image/jpeg"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          if (file.size > 8 * 1024 * 1024)
            return job.setError('Ảnh vượt quá 8 MiB. Vui lòng chọn tệp nhỏ hơn.')
          job.run(async () => {
            const result = await api<Photo>('media', 'POST', file)
            list.reload()
            if (choose) choose(result.url)
            else {
              setNewPhoto(result)
              select(result)
            }
          })
        }}
      />
    </label>
  )
  const gallery = (
    <>
      <div className="toolbar">
        <SearchBox
          hint="Tìm theo tên ảnh hoặc mã máy"
          value={query}
          set={(v) => {
            setQuery(v)
            setPage(1)
          }}
        />
        {choose && upload}
        {!choose && <small>PNG, JPEG, WebP · Tối đa 8 MiB</small>}
      </div>
      <ErrorMessage message={job.error} />
      {!list.data ? (
        <Busy {...list} />
      ) : !list.data.items.length ? (
        <Empty text="Không tìm thấy ảnh">Thử tìm một tên khác hoặc tải ảnh lên.</Empty>
      ) : (
        <>
          <div className="gallery">
            {list.data.items.map((p) => (
              <button
                key={p.key}
                title={p.title}
                aria-label={photoGroup(p) + ' ' + p.title}
                onClick={() => (choose ? choose(p.url) : select(p))}
                type="button"
              >
                <span className="media-img">
                  <img src={p.url} alt="" width={220} height={132} loading="lazy" decoding="async" />
                </span>
                <strong>{p.title}</strong>
                <small>{photoGroup(p)}</small>
              </button>
            ))}
          </div>
          <Pager page={page} size={size} total={list.data.total} set={setPage} />
        </>
      )}
    </>
  )
  if (choose && close)
    return (
      <Modal wide title="Chọn ảnh từ thư viện" close={close} busy={job.busy}>
        {gallery}
      </Modal>
    )
  return (
    <>
      <Title
        title="Thư viện ảnh"
        sub={
          list.data
            ? number(list.data.total) + ' ảnh. Chọn một ảnh để chỉnh lớp chữ tiếng Việt.'
            : 'Quản lý ảnh và bản dịch tiếng Việt.'
        }
      >
        {upload}
      </Title>
      <div className="panel">{gallery}</div>
      {selected && (
        <TranslationEditor
          photo={selected}
          fresh={newPhoto?.key === selected.key}
          close={() => {
            select(undefined)
            setNewPhoto(undefined)
          }}
          refresh={list.reload}
        />
      )}
    </>
  )
}

export function PhotoField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (url: string) => void
}) {
  const [picking, setPicking] = useState(false)
  return (
    <>
      <div className="photo-field">
        <button type="button" className="thumb" onClick={() => setPicking(true)} aria-label={label}>
          {value ? <img width={94} height={84} src={value} alt="" /> : <ImagePlus />}
        </button>
        <div>
          <strong>{label}</strong>
          <div className="row">
            <button className="btn" type="button" onClick={() => setPicking(true)}>
              {value ? 'Đổi ảnh' : 'Chọn ảnh'}
            </button>
            {value && (
              <button type="button" className="link" onClick={() => onChange('')}>
                Bỏ chọn
              </button>
            )}
          </div>
        </div>
      </div>
      {picking && (
        <Media
          choose={(v) => {
            onChange(v)
            setPicking(false)
          }}
          close={() => setPicking(false)}
        />
      )}
    </>
  )
}

function TranslationEditor({
  photo,
  close,
  refresh,
  fresh,
}: {
  photo: Photo
  close: () => void
  refresh: () => void
  fresh: boolean
}) {
  const path = 'media/' + photo.key
  const item = useData<{ translation: Translation }>(path)
  const [draft, setDraft] = useState<Translation>()
  const [reset, setReset] = useState(false)
  const [original, setOriginal] = useState(false)
  const [active, activate] = useState(0)
  const values = draft ?? item.data?.translation
  const layers = values?.layers ?? []
  const layer = layers[active]
  const ref = useRef<HTMLDivElement>(null)
  const job = useJob()
  useEffect(() => {
    if (!ref.current || !values || !window.UrovoVI) return
    window.UrovoVI.setup({ [photo.key]: values })
    const frame = window.UrovoVI.create(photo.url, values.title)
    frame.classList.toggle('goc', original)
    ref.current.replaceChildren(frame)
  }, [photo, values, original])
  function update(index: number, value: number | string) {
    const rows = structuredClone(layers)
    const row = rows[active]
    if (index === 4) row[4] = String(value)
    else if (index === 5) row[5] = String(value)
    else row[index] = Number(value)
    setDraft({ ...values!, layers: rows })
  }
  return (
    <Modal
      title={fresh ? 'Ảnh đã có trong thư viện' : 'Chỉnh bản dịch ảnh'}
      close={close}
      dirty={!!draft}
      busy={job.busy}
      wide
      footer={<Submit form="translate" busy={job.busy || !values} label="Lưu bản dịch" />}
    >
      {!values ? (
        <Busy {...item} />
      ) : (
        <form
          id="translate"
          className="translation"
          onSubmit={(e) => {
            e.preventDefault()
            job.run(async () => {
              await api(path + '/translation', 'PUT', values)
              refresh()
              close()
              notify('Đã cập nhật bản dịch ảnh')
            })
          }}
        >
          <div>
            <div className="preview" ref={ref} />
            <div className="toolbar">
              <label className="check">
                <input
                  type="checkbox"
                  checked={original}
                  onChange={(e) => setOriginal(e.target.checked)}
                />
                Xem ảnh gốc
              </label>
              <button type="button" onClick={() => setReset(true)} className="link">
                <RotateCcw />
                Khôi phục bản gốc
              </button>
            </div>
            <p className="note">
              Bản dịch áp dụng cho mọi sản phẩm dùng ảnh này. Tệp gốc được giữ nguyên.
            </p>
          </div>
          <div className="stack">
            <Field
              label="Tên ảnh tiếng Việt"
              required
              value={values.title}
              maxLength={250}
              onChange={(e) => setDraft({ ...values, title: e.target.value })}
            />
            <div className="row between">
              <strong>Vùng chữ ({layers.length})</strong>
              <button
                className="link"
                type="button"
                disabled={layers.length >= 60}
                onClick={() => {
                  setDraft({ ...values, layers: [...layers, [10, 10, 50, 12, '', 'sang']] })
                  activate(layers.length)
                  setOriginal(false)
                }}
              >
                <Plus />
                Thêm vùng
              </button>
            </div>
            {layer && (
              <>
                <div className="row">
                  <select
                    aria-label="Vùng đang sửa"
                    value={active}
                    onChange={(e) => activate(+e.target.value)}
                  >
                    {layers.map((l, i) => (
                      <option key={i} value={i}>
                        {i + 1}. {l[4].slice(0, 32) || 'Vùng mới'}
                      </option>
                    ))}
                  </select>
                  <IconButton
                    title="Bỏ vùng chữ"
                    danger
                    onClick={() => {
                      setDraft({ ...values, layers: layers.filter((_, i) => i !== active) })
                      activate(Math.max(0, active - 1))
                    }}
                  >
                    <Trash2 />
                  </IconButton>
                </div>
                <label className="field">
                  Nội dung
                  <textarea
                    rows={3}
                    value={layer[4]}
                    maxLength={800}
                    required
                    onChange={(e) => update(4, e.target.value)}
                  />
                </label>
                <div className="pairs">
                  {['Trái', 'Trên', 'Rộng', 'Cao'].map((label, i) => (
                    <Field
                      key={i}
                      type="number"
                      min={i < 2 ? 0 : 0.01}
                      step="any"
                      max={100}
                      value={layer[i]}
                      label={label + ' (%)'}
                      onChange={(e) => update(i, +e.target.value)}
                    />
                  ))}
                </div>
                <label className="field">
                  Nền chữ
                  <select value={layer[5] ?? 'sang'} onChange={(e) => update(5, e.target.value)}>
                    <option value="sang">Sáng</option>
                    <option value="trang">Trắng</option>
                    <option value="dam">Xanh đậm</option>
                    <option value="xanh">Xanh dương</option>
                  </select>
                </label>
              </>
            )}
            <ErrorMessage message={job.error} />
          </div>
        </form>
      )}
      {reset && (
        <Confirm
          title="Khôi phục bản gốc?"
          label="Khôi phục"
          close={() => setReset(false)}
          text="Bản dịch đã chỉnh trong hệ thống sẽ được thay bằng bản ban đầu."
          busy={job.busy}
          error={job.error}
          action={() =>
            job.run(async () => {
              await api(path + '/translation', 'DELETE')
              refresh()
              close()
              notify('Đã khôi phục bản gốc')
            })
          }
        />
      )}
    </Modal>
  )
}
