import { useState } from 'react'
import { ArrowRight, BatteryCharging, Boxes, ScanBarcode, Settings2 } from 'lucide-react'
import { art } from './art'
import { industries, software } from './content'
import { productPath, useSite } from './catalog'
import { Stories } from './Home'
import { Action, Arrows, Callout, Choices, More, PageHero, Photo } from './shared'

export function Industries() {
  return (
    <>
      <PageHero
        image={art.industries}
        title={
          <>
            Giải pháp cho <span>từng ngành nghề</span>
          </>
        }
        text="Chọn lĩnh vực của bạn để tìm thiết bị phù hợp với từng công đoạn."
      >
        <Action href="#cac-nganh">Khám phá giải pháp</Action>
      </PageHero>
      <section id="cac-nganh" className="section wrap">
        <div className="section-heading">
          <h2>Khám phá theo ngành</h2>
        </div>
        <div className="three cards">
          {industries.map((industry) => (
            <a className="tile" href={'/nganh-nghe/' + industry.slug} key={industry.slug}>
              <Photo src={industry.image} alt="" />
              <div>
                <h3>{industry.name}</h3>
                <p>{industry.text}</p>
                <span className="more">
                  Xem giải pháp <ArrowRight size={18} />
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>
      <Stories />
      <Callout />
    </>
  )
}

export function IndustryPage({ industry }: { industry: (typeof industries)[number] }) {
  const { products, contact } = useSite()
  const [selected, setSelected] = useState(0)
  const [task, image, slug, title, description] = industry.tasks[selected]
  const entry = products.find((item) => item.card.slug === slug)
  const topic =
    'Tôi cần tư vấn về ' +
    task.toLocaleLowerCase('vi') +
    ' trong lĩnh vực ' +
    industry.name.toLocaleLowerCase('vi') +
    '.'

  // Chỉ liên kết đến thiết bị đang công khai. Khi mẫu máy bị ẩn, vẫn tư vấn theo công việc.
  const link = entry ? productPath(slug) : '/lien-he?chu-de=' + encodeURIComponent(topic)
  return (
    <>
      <PageHero
        image={industry.cover}
        title={
          <>
            Giải pháp cho ngành <span>{industry.name}</span>
          </>
        }
        text={industry.text}
      >
        <Action click={() => contact({ topic })}>Trao đổi với chuyên gia</Action>
      </PageHero>
      <section className="section wrap workflow-map">
        <div className="section-heading">
          <h2>Giải pháp theo quy trình làm việc</h2>
          <p>Chọn khu vực bạn quan tâm để xem công việc và thiết bị được đề xuất.</p>
        </div>
        <Choices
          label="Tình huống sử dụng"
          labels={industry.tasks.map((item) => item[0])}
          selected={selected}
          choose={setSelected}
        />
        <div className="map-layout" aria-live="polite">
          <div className="scene-map">
            <Photo alt={task} src={image} />
            {entry && (
              <a
                className="map-marker"
                href={link}
                aria-label={'Xem ' + entry.card.model}
              >
                <Photo src={entry.menuImage ?? entry.card.cover?.url} alt="" contain />
              </a>
            )}
          </div>
          <div className="map-text">
            <h3>
              {entry && <span>UROVO {entry.card.model}</span>}
              {title}
            </h3>
            <p>{description}</p>
            {entry?.card.description && <p>{entry.card.description}</p>}
            <More href={link}>{entry ? 'Xem thiết bị' : 'Nhận tư vấn'}</More>
            <Arrows
              change={(by) =>
                setSelected(
                  (selected + by + industry.tasks.length) % industry.tasks.length,
                )
              }
            />
          </div>
        </div>
      </section>
      <Stories />
      <Callout
        title={'Tư vấn giải pháp ' + industry.name.toLocaleLowerCase('vi')}
        topic={topic}
      />
    </>
  )
}

export function SoftwarePage({ ai }: { ai: boolean }) {
  const item = software[ai ? 1 : 0]
  const alternate = software[ai ? 0 : 1]
  const [selected, setSelected] = useState(0)
  const [name, image, text] = item.features[selected]
  const { contact } = useSite()
  const icons = [ScanBarcode, Boxes, Settings2, BatteryCharging]
  const topic = 'Tôi muốn tìm hiểu về ' + name.toLocaleLowerCase('vi') + '.'
  return (
    <>
      <PageHero title={item.name} image={item.image} text={item.text}>
        <Action href="#ung-dung">Xem ứng dụng</Action>
      </PageHero>
      <section className="section wrap">
        <div className="section-heading">
          <h2>
            {ai ? 'Ứng dụng AI trong công việc' : 'Quản lý thiết bị trong suốt vòng đời'}
          </h2>
        </div>
        <div className="software-features">
          {item.features.map(([title, , body], i) => {
            const Icon = icons[i]
            return (
              <a key={title} href="#ung-dung" onClick={() => setSelected(i)}>
                <Icon size={28} />
                <h3>{title}</h3>
                <p>{body}</p>
              </a>
            )
          })}
        </div>
      </section>
      <section id="ung-dung" className="mist section">
        <div className="wrap">
          <div className="section-heading start">
            <h2>{ai ? 'Khám phá ứng dụng trí tuệ nhân tạo' : 'Khám phá nền tảng UEE'}</h2>
          </div>
          <Choices
            label="Chức năng phần mềm"
            labels={item.features.map((feature) => feature[0])}
            selected={selected}
            choose={setSelected}
          />
          <div className="sector-card" key={name}>
            <div>
              <h3>{name}</h3>
              <p>{text}</p>
              <Action click={() => contact({ topic })}>Yêu cầu thông tin</Action>
            </div>
            <Photo src={image} alt={name} contain />
          </div>
        </div>
      </section>
      <PageHero title={alternate.name} image={alternate.image} text={alternate.text}>
        <Action href={alternate.url}>Khám phá thêm</Action>
      </PageHero>
    </>
  )
}
