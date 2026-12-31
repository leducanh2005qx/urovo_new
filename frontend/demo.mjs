import { copyFile, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build, normalizePath, runnerImport } from 'vite'

// Chạy npm run demo khi API nội bộ và cơ sở dữ liệu đang hoạt động.
// Chỉ thư mục dist bên trong bản demo được làm mới và đưa lên máy chủ.
const root = dirname(fileURLToPath(import.meta.url))
const out = resolve(root, '../output/demo/urovo-vn/dist')
const assets = await realpath(resolve(root, '../public'))
const photos = new Map()

async function readPublic(path) {
  const response = await fetch('http://127.0.0.1:5080' + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok)
    throw new Error('Không đọc được ' + path + ' (' + response.status + ')')
  return response.json()
}

function slug(value) {
  if (typeof value !== 'string' || !/^[a-z0-9-]+$/.test(value)) {
    throw new Error('Đường dẫn sản phẩm không hợp lệ')
  }
  return value
}

// Chỉ nhận ảnh trong kho nội bộ. Mã cuối tên ảnh dùng để lấy lớp chữ tương ứng.
function image(url) {
  if (!url) return null
  const match =
    /^\/uploads\/urovo\/(?:[a-z0-9_-]+\/)+[a-z0-9_-]+-([a-f0-9]{12})\.(?:webp|png|jpg|svg)$/i.exec(
      url,
    )
  if (!match) throw new Error('Kiểm tra lại ảnh ' + url)
  photos.set(url.slice(1), match[1])
  return url
}

function photo(item) {
  return item && { url: image(item.url), title: item.title, type: item.type }
}

// Liệt kê rõ các trường công khai để thay đổi API sau này không tự mở rộng dữ liệu chia sẻ.
function card(item) {
  const { model, primaryCategory, label, deviceType, description, cover } = item
  return {
    slug: slug(item.slug),
    model,
    primaryCategory,
    label,
    deviceType,
    description,
    cover: photo(cover),
  }
}

function attribute({ code, name, unit, value }) {
  return { code, name, unit, value }
}

const raw = await readPublic('/api/showcase')
const categories = raw.categories.map(({ slug: key, name, productCount }) => ({
  slug: slug(key),
  name,
  productCount,
}))
const products = raw.products.map((item) => ({
  card: card(item.card),
  categories: item.categories.map(slug),
  menuImage: image(item.menuImage),
  attributes: item.attributes.map(attribute),
}))

if (
  !products.length ||
  new Set(products.map((p) => p.card.slug)).size !== products.length
) {
  throw new Error('Danh sách sản phẩm trống hoặc trùng đường dẫn')
}

async function readDevice(key) {
  const item = await readPublic('/api/products/' + key)
  if (item.slug !== key) throw new Error('Sai sản phẩm ' + key)
  return {
    ...card(item),
    categories: item.categories.map(({ slug: id, name, isPrimary }) => ({
      slug: slug(id),
      name,
      isPrimary,
    })),
    specifications: item.specifications.map((spec) => ({
      ...attribute(spec),
      group: spec.group,
    })),
    images: item.images.map(photo),
    accessories: item.accessories.map(({ name, slug, relation, imageUrl }) => ({
      name,
      slug,
      relation,
      imageUrl: image(imageUrl),
    })),
  }
}

const devices = []
for (const entry of products) devices.push(await readDevice(entry.card.slug))

// Đọc trực tiếp dữ liệu dùng chung với React để đồng bộ ảnh và đường dẫn chi tiết.
async function siteModule(name) {
  const file = normalizePath(join(root, 'site', name + '.ts'))
  const result = await runnerImport(file, { root, configFile: false })
  return result.module
}
const { art } = await siteModule('art')
const { industries } = await siteModule('content')
const { articles } = await siteModule('articles')
Object.values(art).forEach(image)
const translations = await readPublic('/urovo-vi.json')
const labels = {}
for (const key of photos.values()) {
  const entry = translations[key]
  if (entry) labels[key] = { title: entry.title, layers: entry.layers }
}

// Tắt cấu hình nhiều đầu vào của dự án chính, chỉ biên dịch trang dành cho khách.
await build({
  root,
  configFile: false,
  publicDir: false,
  envFile: false,
  mode: 'demo',
  plugins: [react()],
  build: { outDir: out, emptyOutDir: true, sourcemap: false },
  logLevel: 'warn',
})
for (const name of await readdir(join(out, 'assets'))) {
  if (!name.endsWith('.js')) continue
  const code = await readFile(join(out, 'assets', name), 'utf8')
  if (/\/api\/|\/admin\b|localhost|127\.0\.0\.1|customerName/.test(code)) {
    throw new Error('Bản xem thử còn tham chiếu chức năng nội bộ trong ' + name)
  }
}

async function save(name, data) {
  const target = join(out, name)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, typeof data === 'string' ? data : JSON.stringify(data))
}

async function copyAsset(name) {
  const source = await realpath(join(assets, name))
  if (!source.startsWith(assets + sep)) throw new Error('Ảnh nằm ngoài kho công khai')
  if (name.endsWith('.svg')) {
    const svg = await readFile(source, 'utf8')
    if (
      /<script\b|<foreignObject\b|\son[a-z]+\s*=|href\s*=\s*["'](?:https?:|\/\/|javascript:)/i.test(
        svg,
      )
    ) {
      throw new Error('Cần kiểm tra nội dung SVG ' + name)
    }
  }
  const target = join(out, name)
  await mkdir(dirname(target), { recursive: true })
  await copyFile(source, target)
}

await save('du-lieu/danh-muc.json', { products, categories })
for (const device of devices) await save('du-lieu/may/' + device.slug + '.json', device)
await save('urovo-vi.json', labels)
await copyFile(join(root, 'public/icon.svg'), join(out, 'icon.svg'))
await copyAsset('urovo-vi.js')
await copyAsset('urovo-vi.css')
for (const file of photos.keys()) await copyAsset(file)

// Có tệp HTML riêng cho mỗi trang để khách mở liên kết trực tiếp hoặc tải lại trang.
const pages = [
  'san-pham',
  'tim-kiem',
  'lien-he',
  'gioi-thieu',
  'nganh-nghe',
  'phan-mem',
  'phan-mem/tri-tue-nhan-tao',
  'doi-tac',
  'phat-trien-ben-vung',
  'tai-nguyen',
  'ho-tro',
  'chinh-sach',
  'dieu-khoan',
  ...categories.map((item) => 'danh-muc/' + item.slug),
  ...devices.map((item) => 'san-pham/' + item.slug),
  ...industries.map((item) => 'nganh-nghe/' + slug(item.slug)),
  ...articles.map((item) => 'bai-viet/' + slug(item.slug)),
]
const html = (await readFile(join(out, 'index.html'), 'utf8')).replace(
  /<title>.*<\/title>/,
  '<meta name="robots" content="noindex,nofollow,noarchive" />\n    <title>UROVO Việt Nam | Bản xem thử sản phẩm</title>',
)
await save('index.html', html)
await save('404.html', html)
await save('robots.txt', 'User-agent: *\nDisallow: /\n')
for (const path of pages) await save(path + '/index.html', html)
console.log(
  'Đã xuất',
  devices.length,
  'sản phẩm,',
  categories.length,
  'danh mục,',
  photos.size,
  'ảnh.',
)
console.log('Thư mục bản demo', out)
