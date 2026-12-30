import { useState } from 'react'
import { ChevronRight, Pencil, Plus } from 'lucide-react'
import {
  api,
  date,
  matches,
  notify,
  roles,
  useData,
  useJob,
  type Customer,
  type Page,
  type User,
} from './api'
import {
  Busy,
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

const states: Record<string, string> = {
  new: 'Mới',
  in_progress: 'Đang xử lý',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
}
const types = { quote: 'Báo giá', consultation: 'Tư vấn' }

export function Customers({ query }: { query: URLSearchParams }) {
  const [status, setStatus] = useState(query.get('status') || '')
  const [kind, setKind] = useState('')
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page), pageSize: '10' })
  if (kind) params.set('kind', kind)
  if (status) params.set('status', status)
  const list = useData<Page<Customer>>('requests?' + params)
  const [current, open] = useState<Customer>()
  const [dirty, setDirty] = useState(false)
  const job = useJob()
  const select = (c: Customer) => {
    setDirty(false)
    job.setError('')
    open(c)
  }
  return (
    <>
      <Title title="Tư vấn & báo giá" sub="Theo dõi yêu cầu khách hàng và ghi lại tiến độ xử lý." />
      <section className="panel">
        <div className="toolbar">
          <div className="row wrap">
            <select
              aria-label="Loại yêu cầu"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả yêu cầu</option>
              {Object.entries(types).map(([v, t]) => (
                <option value={v} key={v}>
                  {t}
                </option>
              ))}
            </select>
            <select
              aria-label="Trạng thái"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(states).map(([v, t]) => (
                <option value={v} key={v}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <button className="link" onClick={list.reload}>
            Làm mới
          </button>
        </div>
        {!list.data ? (
          <Busy {...list} />
        ) : list.data.items.length === 0 ? (
          <Empty text="Chưa có yêu cầu phù hợp">Các yêu cầu mới của khách sẽ xuất hiện tại đây.</Empty>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Khách hàng</th>
                  <th>Yêu cầu</th>
                  <th>Sản phẩm</th>
                  <th>Ngày nhận</th>
                  <th>Trạng thái</th>
                  <th>
                    <span className="sr">Chi tiết</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button className="text-button" onClick={() => select(row)}>
                        {row.customerName}
                      </button>
                      <small>{row.phone || row.email}</small>
                    </td>
                    <td>{types[row.kind]}</td>
                    <td>{row.productModel ?? '—'}</td>
                    <td>{date(row.createdAt)}</td>
                    <td>
                      <span className={'pill ' + row.status}>{states[row.status]}</span>
                    </td>
                    <td>
                      <IconButton title={'Xem yêu cầu ' + row.id} onClick={() => select(row)}>
                        <ChevronRight />
                      </IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} size={10} total={list.data?.total ?? 0} set={setPage} />
      </section>
      {current && (
        <Modal
          title={types[current.kind] + ' #' + current.id}
          close={() => open(undefined)}
          dirty={dirty}
          busy={job.busy}
          footer={<Submit form="request" busy={job.busy} />}
        >
          <form
            id="request"
            className="stack"
            onChange={() => setDirty(true)}
            onSubmit={(e) => {
              e.preventDefault()
              const payload = Object.fromEntries(new FormData(e.currentTarget))
              job.run(async () => {
                await api('requests/' + current.id, 'PUT', payload)
                open(undefined)
                list.reload()
                if (page > 1 && list.data?.items.length === 1 && status && payload.status !== status)
                  setPage(page - 1)
                notify('Đã cập nhật yêu cầu')
              })
            }}
          >
            <div className="info-box">
              <h3>{current.customerName}</h3>
              {current.phone && <a href={'tel:' + current.phone}>{current.phone}</a>}
              {current.email && <a href={'mailto:' + current.email}>{current.email}</a>}
              <small>Nhận lúc {new Date(current.createdAt).toLocaleString('vi-VN')}</small>
            </div>
            {current.productModel && (
              <strong>
                {current.productModel} {current.quantity && ' × ' + current.quantity}
              </strong>
            )}
            <p className="pre">{current.message || 'Khách không để lại lời nhắn.'}</p>
            <label className="field">
              Trạng thái
              <select name="status" defaultValue={current.status}>
                {Object.entries(states).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Ghi chú nội bộ
              <textarea
                name="staffNote"
                rows={4}
                maxLength={4000}
                defaultValue={current.staffNote ?? ''}
              />
            </label>
            {current.updatedBy && <small>Cập nhật gần nhất bởi {current.updatedBy}</small>}
            <ErrorMessage message={job.error} />
          </form>
        </Modal>
      )}
    </>
  )
}

export function Users({ self }: { self: User }) {
  const list = useData<User[]>('users')
  const [q, setQ] = useState('')
  const [target, edit] = useState<User>()
  const [dirty, setDirty] = useState(false)
  const job = useJob()
  function open(u: User) {
    job.setError('')
    edit(u)
    setDirty(false)
  }
  const rows = list.data?.filter((u) => matches(q, u.username, roles[u.role]))
  return (
    <>
      <Title title="Tài khoản" sub="Phân quyền truy cập cho nhân viên.">
        <button className="btn primary" onClick={() => open({ id: 0, username: '', role: 'editor' })}>
          <Plus />
          Thêm tài khoản
        </button>
      </Title>
      <section className="panel">
        <div className="toolbar">
          <SearchBox value={q} set={setQ} hint="Tìm tài khoản hoặc vai trò" />
        </div>
        {!rows ? (
          <Busy {...list} />
        ) : !rows.length ? (
          <Empty text="Không tìm thấy tài khoản" />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Tên đăng nhập</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  <th>Ngày tạo</th>
                  <th>
                    <span className="sr">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.username}</strong>
                      {u.id === self.id && ' (Bạn)'}
                    </td>
                    <td>{roles[u.role]}</td>
                    <td>
                      <span className={'pill ' + (u.enabled ? 'green' : 'gray')}>
                        {u.enabled ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td>{date(u.createdAt!)}</td>
                    <td>
                      {u.id !== self.id && (
                        <IconButton title={'Sửa ' + u.username} onClick={() => open(u)}>
                          <Pencil />
                        </IconButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {target && (
        <Modal
          title={target.id ? 'Sửa tài khoản' : 'Thêm tài khoản'}
          close={() => edit(undefined)}
          busy={job.busy}
          dirty={dirty}
          footer={
            <Submit form="user" busy={job.busy} label={target.id ? 'Lưu thay đổi' : 'Tạo tài khoản'} />
          }
        >
          <form
            className="stack"
            id="user"
            onChange={() => setDirty(true)}
            onSubmit={(e) => {
              e.preventDefault()
              const { username, password, role, enabled } = Object.fromEntries(
                new FormData(e.currentTarget),
              )
              job.run(async () => {
                if (target.id)
                  await api('users/' + target.id, 'PUT', {
                    role,
                    enabled: enabled === 'active',
                    newPassword: password || null,
                  })
                else await api('users', 'POST', { username, password, role })
                edit(undefined)
                list.reload()
                notify('Đã lưu tài khoản')
              })
            }}
          >
            <Field
              label="Tên đăng nhập"
              required
              name="username"
              autoComplete="off"
              minLength={3}
              maxLength={60}
              spellCheck={false}
              defaultValue={target.username}
              readOnly={!!target.id}
            />
            <label className="field">
              Vai trò
              <select name="role" defaultValue={target.role}>
                {Object.entries(roles).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {!!target.id && (
              <label className="field">
                Trạng thái
                <select name="enabled" defaultValue={target.enabled ? 'active' : 'locked'}>
                  <option value="active">Hoạt động</option>
                  <option value="locked">Khóa tài khoản</option>
                </select>
              </label>
            )}
            <Field
              type="password"
              minLength={12}
              maxLength={128}
              name="password"
              label={target.id ? 'Mật khẩu mới (bỏ trống để giữ lại)' : 'Mật khẩu (12–128 ký tự)'}
              required={!target.id}
              autoComplete="new-password"
            />
            {!!target.id && (
              <p className="note">Lưu thay đổi sẽ đăng xuất tài khoản này trên mọi thiết bị.</p>
            )}
            <ErrorMessage message={job.error} />
          </form>
        </Modal>
      )}
    </>
  )
}
