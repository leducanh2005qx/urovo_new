import { useState } from 'react'
import { ArrowRight, BookOpen, Headphones, ScanLine } from 'lucide-react'
import { articles, articlePath, stories } from './articles'
import { industries } from './content'
import { art } from './art'
import { isDemo, useSite } from './catalog'
import { Action, Breadcrumbs, Callout, Choices, More, PageHero, Photo } from './shared'

export function ResourceCenter() {
  const [index, setIndex] = useState(0)
  const filters = ['Tất cả', 'Câu chuyện khách hàng', 'Hướng dẫn', 'Công nghệ và kho vận']
  const list = articles.filter((item) => {
    if (index === 1) return stories.includes(item)
    if (index === 2) return item.type === 'Hướng dẫn'
    if (index === 3) return item.type === 'Công nghệ' || item.type === 'Kho vận'
    return true
  })
  return (
    <>
      <PageHero
        title="Tin tức và tài nguyên"
        image={art.inbound}
        text="Tìm hiểu công nghệ thu thập dữ liệu qua hướng dẫn và ví dụ theo ngành."
      />
      <section className="section mist">
        <div className="wrap">
          <Choices
            label="Loại bài viết"
            selected={index}
            labels={filters}
            choose={setIndex}
          />
          <div className="three cards editorial" aria-live="polite">
            {list.map((item) => (
              <a className="tile" key={item.slug} href={articlePath(item.slug)}>
                <Photo src={item.image} alt="" />
                <div>
                  <strong>{item.type}</strong>
                  <h3>{item.title}</h3>
                  <p>{item.intro}</p>
                  <span className="more">
                    Đọc bài viết <ArrowRight size={18} />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

export function ArticlePage({ item }: { item: (typeof articles)[number] }) {
  // Bài viết dùng mã ngành để điều hướng về đúng nhóm giải pháp liên quan.
  const industry = industries.find((entry) => entry.slug === item.sector)
  return (
    <>
      <Breadcrumbs title={item.type} parent="Tài nguyên" href="/tai-nguyen" />
      <article className="wrap story-detail">
        <h1>{item.title}</h1>
        <Photo src={item.image} alt={item.title} priority />
        <p>
          <strong>{item.intro}</strong>
        </p>
        <p>{item.body}</p>
        <p>{item.detail}</p>
        {industry && (
          <More href={'/nganh-nghe/' + industry.slug}>
            Giải pháp cho ngành {industry.name.toLocaleLowerCase('vi')}
          </More>
        )}
      </article>
      <Callout topic={'Tôi cần tư vấn về ' + item.title + '.'} />
    </>
  )
}

export function Support() {
  const { contact } = useSite()
  return (
    <>
      <PageHero
        image={art.support}
        title="Hỗ trợ sử dụng thiết bị"
        text="Tra cứu thông số, kiểm tra phụ kiện và gửi yêu cầu cho bộ phận tư vấn."
      />
      <section className="wrap section">
        <div className="section-heading">
          <h2>Bạn cần hỗ trợ gì?</h2>
        </div>
        <div className="software-features">
          <a href="/tim-kiem">
            <ScanLine />
            <h3>Tra cứu máy</h3>
            <p>Tìm máy theo tên hoặc mã để xem cấu hình và phụ kiện.</p>
          </a>
          <a href="/tai-nguyen">
            <BookOpen />
            <h3>Hướng dẫn sử dụng</h3>
            <p>Xem các tình huống sử dụng thiết bị theo công việc.</p>
          </a>
          <button
            onClick={() => contact({ topic: 'Tôi cần hỗ trợ kỹ thuật cho thiết bị ' })}
          >
            <Headphones />
            <h3>Hỗ trợ kỹ thuật</h3>
            <p>Gửi thông tin thiết bị và mô tả hiện tượng bạn gặp phải.</p>
          </button>
        </div>
      </section>
      <section className="wrap section faq">
        <h2>Câu hỏi thường gặp</h2>
        <details open>
          <summary>Tìm mã máy ở đâu?</summary>
          <p>
            Đối chiếu tên trên nhãn thân máy hoặc hộp đựng với tên trong danh mục. Nếu có
            nhiều phiên bản, hãy chọn đúng tên đầy đủ của thiết bị.
          </p>
        </details>
        <details>
          <summary>Làm thế nào để biết phụ kiện có phù hợp?</summary>
          <p>
            Kiểm tra mục Phụ kiện tại trang thiết bị. Với phụ kiện chưa rõ phiên bản, hãy
            gửi yêu cầu kèm mã máy và tên phụ kiện cần dùng.
          </p>
        </details>
        <details>
          <summary>Tôi cần cung cấp thông tin gì khi máy gặp sự cố?</summary>
          <p>
            Hãy gửi mã máy, thao tác trước khi xảy ra sự cố và thông báo trên màn hình.
            Vui lòng giữ kín mật khẩu và mã xác thực.
          </p>
        </details>
      </section>
    </>
  )
}

export function Information({ privacy }: { privacy: boolean }) {
  const title = privacy ? 'Quyền riêng tư' : 'Điều khoản sử dụng'
  return (
    <section className="wrap information">
      <h1>{title}</h1>
      {isDemo ? (
        <>
          <h2>Bản xem thử sản phẩm</h2>
          <p>
            Bạn có thể tra cứu và so sánh thiết bị mà không cần đăng nhập. Thông tin cấu
            hình và phụ kiện có thể thay đổi theo phiên bản.
          </p>
          <p>
            Yêu cầu tư vấn và báo giá được soạn trên thiết bị của bạn. Trang này không gửi
            yêu cầu tới bộ phận tư vấn. Bạn có thể sao chép nội dung và gửi cho người đã
            chia sẻ đường dẫn.
          </p>
        </>
      ) : privacy ? (
        <>
          <h2>Thông tin bạn gửi</h2>
          <p>
            Biểu mẫu tư vấn và báo giá ghi nhận họ tên, số điện thoại hoặc địa chỉ thư
            điện tử, nội dung trao đổi và thông tin sản phẩm bạn chọn. Khi yêu cầu báo
            giá, biểu mẫu còn ghi nhận số lượng dự kiến.
          </p>
          <h2>Tiếp nhận và phản hồi</h2>
          <p>
            Yêu cầu được chuyển đến hệ thống quản trị của website để nhân viên được phân
            quyền xem và xử lý. Tránh đưa mật khẩu, mã xác thực hoặc thông tin thanh toán
            vào nội dung trao đổi.
          </p>
          <h2>Trao đổi về dữ liệu</h2>
          <p>
            Bạn có thể liên hệ và cung cấp mã yêu cầu để đề nghị kiểm tra, chỉnh sửa hoặc
            xóa thông tin đã gửi.
          </p>
        </>
      ) : (
        <>
          <h2>Tra cứu sản phẩm</h2>
          <p>
            Thông tin và hình ảnh giúp bạn lựa chọn thiết bị. Cấu hình, phần mềm và phụ
            kiện có thể thay đổi theo phiên bản. Hãy xác nhận cấu hình cụ thể khi trao đổi
            báo giá.
          </p>
          <h2>Yêu cầu tư vấn và báo giá</h2>
          <p>
            Mã yêu cầu xác nhận hệ thống đã tiếp nhận thông tin để tư vấn. Giá bán, thời
            gian cung ứng và các điều kiện đặt hàng được trao đổi riêng.
          </p>
        </>
      )}
      <More href="/lien-he">Liên hệ UROVO</More>
    </section>
  )
}

export function Missing() {
  return (
    <section className="wrap section missing-page">
      <img src={art.missing} alt="" />
      <h1>Không tìm thấy trang</h1>
      <p>
        Địa chỉ này có thể đã thay đổi. Bạn có thể tìm thiết bị theo tên hoặc quay lại
        trang chủ.
      </p>
      <Action href="/">Về trang chủ</Action> <More href="/tim-kiem">Tìm kiếm</More>
    </section>
  )
}
