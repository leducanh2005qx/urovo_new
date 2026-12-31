import { useState } from 'react'
import { art } from './art'
import { useSite } from './catalog'
import { Action, Callout, Choices, More, PageHero, Photo } from './shared'

// Các mốc dưới đây thuộc lịch sử UROVO toàn cầu.
const historyItems = [
  [
    '2025',
    'Phát triển bền vững',
    'UROVO được EcoVadis đánh giá về các hoạt động phát triển bền vững.',
    art.recognition,
  ],
  [
    '2024',
    'Mở rộng năng lực sản xuất',
    'Cơ sở sản xuất thông minh tại Châu Hải bắt đầu hoạt động.',
    art.manufacture,
  ],
  [
    '2023',
    'Thiết kế công nghiệp',
    'RT40 và DT50 5G được vinh danh tại giải thưởng thiết kế Red Dot.',
    art.handheld,
  ],
  [
    '2021',
    'Mở rộng tại châu Âu',
    'UROVO thành lập công ty con tại châu Âu để hỗ trợ khách hàng trong khu vực.',
    art.office,
  ],
  ['2020', 'Kết nối di động 5G', 'UROVO ra mắt máy tính di động DT50 5G.', art.scan],
  [
    '2019',
    'Mở rộng danh mục máy in',
    'Gprinter gia nhập UROVO, bổ sung giải pháp in vào danh mục thu thập dữ liệu.',
    art.printerCard,
  ],
  [
    '2002',
    'Thành lập UROVO',
    'UROVO bắt đầu phát triển công nghệ nhận dạng tự động và thu thập dữ liệu cho doanh nghiệp.',
    art.building,
  ],
]

const technologies = [
  [
    'Quét mã vạch',
    art.scan,
    'Đọc mã hàng hóa trên nhãn, bao bì và màn hình để xác nhận đúng mặt hàng trong từng giao dịch.',
    '/danh-muc/may-quet-ma-vach',
  ],
  [
    'Nhận dạng RFID',
    art.rfidTech,
    'Theo dõi đồng thời nhiều thẻ trong kho, cửa hàng hoặc điểm trung chuyển.',
    '/danh-muc/thiet-bi-rfid',
  ],
  [
    'Quản lý thiết bị',
    art.management,
    'Đồng bộ cấu hình, phân phối ứng dụng và theo dõi tình trạng hoạt động của thiết bị.',
    '/phan-mem',
  ],
  [
    'Độ bền thiết bị',
    art.durability,
    'Lựa chọn khả năng chịu rơi, chống bụi và chống nước theo điều kiện làm việc thực tế.',
    '/danh-muc/may-tinh-di-dong',
  ],
]

export function About() {
  const [year, setYear] = useState(0)
  const [tech, setTech] = useState(0)
  const [date, title, description] = historyItems[year]
  const [name, image, text, url] = technologies[tech]
  return (
    <>
      <section className="about-hero">
        <img className="fill" src={art.building} alt="" fetchPriority="high" />
        <h1>Về UROVO</h1>
      </section>
      <section className="mist section">
        <div className="wrap about-intro">
          <h2>Giới thiệu UROVO</h2>
          <div>
            <p>
              Từ năm 2002, UROVO phát triển thiết bị di động và phần mềm cho doanh nghiệp
              trong các lĩnh vực thu thập dữ liệu, nhận dạng RFID, in ấn và thanh toán.
            </p>
            <p>
              Tại cửa hàng, kho vận và nhà máy, nhân viên sử dụng thiết bị UROVO để nhận
              hàng, kiểm kê, theo dõi lô sản xuất và phục vụ khách hàng ngay tại điểm làm
              việc.
            </p>
          </div>
        </div>
      </section>
      <section className="section wrap world">
        <div>
          <h2>Hiện diện toàn cầu</h2>
          <p>
            UROVO phục vụ khách hàng tại hơn 100 quốc gia và vùng lãnh thổ. Trụ sở toàn
            cầu đặt tại Singapore, cùng các văn phòng khu vực tại Hà Lan và Hoa Kỳ.
          </p>
          <More href="/doi-tac">Hợp tác cùng UROVO</More>
        </div>
        <img src={art.map} alt="Bản đồ mạng lưới UROVO" loading="lazy" />
      </section>
      <section className="section history">
        <div className="wrap history-inner">
          <div aria-live="polite">
            <h2>Hành trình phát triển</h2>
            <strong>{date}</strong>
            <h3>{title}</h3>
            <p>{description}</p>
          </div>
          <div className="years" role="group" aria-label="Chọn mốc lịch sử">
            {historyItems.map(([yearValue, caption, , picture], index) => (
              <button
                key={yearValue}
                aria-pressed={year === index}
                onClick={() => setYear(index)}
              >
                <Photo alt="" src={picture} />
                <span>
                  <b>{yearValue}</b>
                  {caption}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="wrap section">
        <div className="section-heading">
          <h2>Giải thưởng và ghi nhận</h2>
        </div>
        <div className="awards">
          {[
            [art.redDot, 'Red Dot'],
            [art.designAward, 'Giải thưởng thiết kế Pháp'],
            [art.ifAward, 'Giải thưởng thiết kế iF'],
            [art.ecoAward, 'EcoVadis'],
          ].map(([src, alt]) => (
            <img key={src} src={src} alt={alt} loading="lazy" />
          ))}
        </div>
      </section>
      <section className="section mist">
        <div className="wrap">
          <div className="section-heading">
            <h2>Công nghệ cốt lõi</h2>
          </div>
          <Choices
            label="Công nghệ"
            labels={technologies.map((item) => item[0])}
            selected={tech}
            choose={setTech}
          />
          <div className="sector-card" key={name}>
            <div>
              <h3>{name}</h3>
              <p>{text}</p>
              <More href={url}>Tìm hiểu thêm</More>
            </div>
            <Photo src={image} alt={name} />
          </div>
        </div>
      </section>
      <Callout title="Cùng UROVO tìm giải pháp cho công việc của bạn" />
    </>
  )
}

const cooperation = [
  [
    'Phân phối thiết bị',
    art.partner,
    'Lựa chọn dòng thiết bị phù hợp với thị trường, ' +
      'từ máy quét mã vạch tại quầy đến máy tính di động tại kho.',
  ],
  [
    'Tích hợp phần mềm',
    art.testing,
    'Trao đổi yêu cầu, kiểm thử kết nối với ứng dụng hiện có và chuẩn bị phương án triển khai.',
  ],
  [
    'Đào tạo và hỗ trợ',
    art.training,
    'Phối hợp xây dựng quy trình sử dụng thiết bị, ' +
      'từ cài đặt ban đầu đến hỗ trợ người dùng sau bàn giao.',
  ],
]

const sustainability = [
  [
    'Thiết kế bền bỉ',
    art.workshop,
    'Lựa chọn thiết bị theo nhiệt độ, độ ẩm và mức độ va đập ' +
      'tại nơi làm việc giúp hạn chế việc thay máy sớm.',
  ],
  [
    'Bảo dưỡng định kỳ',
    art.repair,
    'Theo dõi tình trạng pin và bảo dưỡng các bộ phận thường ' +
      'xuyên sử dụng giúp kéo dài thời gian khai thác thiết bị.',
  ],
  [
    'Thu hồi và tái chế',
    art.recycle,
    'Phân loại thiết bị, pin và phụ kiện hết vòng đời để chuyển đến đơn vị thu hồi phù hợp.',
  ],
]

export function CompanyPage({ partners }: { partners: boolean }) {
  const { contact } = useSite()
  const rows = partners ? cooperation : sustainability
  const label = partners ? 'Hợp tác cùng UROVO' : 'Phát triển bền vững'
  return (
    <>
      <PageHero
        image={partners ? art.cooperation : art.environment}
        title={label}
        text={
          partners
            ? 'Kết nối kinh nghiệm của bạn với thiết bị và phần mềm ' +
              'của UROVO để triển khai giải pháp cho từng ngành nghề.'
            : 'Sử dụng thiết bị hiệu quả từ lúc lựa chọn đến khi thu hồi.'
        }
      >
        {partners && (
          <Action
            click={() => contact({ topic: 'Tôi muốn đăng ký hợp tác cùng UROVO.' })}
          >
            Đăng ký hợp tác
          </Action>
        )}
      </PageHero>
      <section className="wrap section">
        <div className="section-heading">
          <h2>{partners ? 'Hình thức hợp tác' : 'Vòng đời thiết bị'}</h2>
        </div>
        <div className="three cards">
          {rows.map(([heading, src, copy]) => (
            <div className="tile" key={heading}>
              <Photo src={src} alt="" />
              <div>
                <h3>{heading}</h3>
                <p>{copy}</p>
                <button
                  className="more"
                  onClick={() =>
                    contact({
                      topic: 'Tôi quan tâm đến ' + heading.toLocaleLowerCase('vi') + '.',
                    })
                  }
                >
                  Trao đổi với UROVO
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      <Callout topic={label} />
    </>
  )
}
