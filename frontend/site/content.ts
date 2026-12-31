import { art } from './art'

// Thứ tự ở trang chủ theo bản tham chiếu. Tên và trạng thái từng nhóm lấy từ CSDL.
export const groups: Record<
  string,
  {
    image: string
    card: string
    cover: string
    text: string
  }
> = {
  'may-tinh-di-dong': {
    image: art.handheld,
    card: art.computersCard,
    cover: art.computersCover,
    text:
      'Quét mã, tra cứu tồn kho và xử lý đơn hàng trên cùng một ' +
      'thiết bị cầm tay bền bỉ, dễ dùng trong suốt ca làm việc.',
  },
  'thiet-bi-deo': {
    image: art.wearable,
    card: art.wearableCard,
    cover: art.wearableCover,
    text:
      'Đeo máy quét trên ngón tay hoặc cổ tay để rảnh cả ' +
      'hai tay khi lấy hàng, đóng gói và phân loại kiện.',
  },
  'may-tinh-bang': {
    image: art.tablet,
    card: art.tabletCard,
    cover: art.tabletCover,
    text:
      'Xem bản vẽ, tra cứu thông tin và thu thập chữ ký ' +
      'trên màn hình lớn ngay tại quầy hoặc ngoài hiện trường.',
  },
  'thiet-bi-rfid': {
    image: art.rfid,
    card: art.rfidCard,
    cover: art.rfidCover,
    text:
      'Đọc nhiều thẻ cùng lúc để kiểm kê, tìm vị trí và ' +
      'theo dõi hàng hóa mà không cần quét từng mã vạch.',
  },
  'may-quet-ma-vach': {
    image: art.barcode,
    card: art.scannerCard,
    cover: art.scannerCover,
    text:
      'Đọc mã trên tem nhãn và màn hình điện thoại ' +
      'để rút ngắn thời gian thanh toán, tiếp nhận và xuất kho.',
  },
  'may-in': {
    image: art.printer,
    card: art.printerCard,
    cover: art.printerCover,
    text:
      'In tem giá, nhãn vận chuyển và biên nhận ngay ' +
      'tại vị trí làm việc để giảm những lần đi lại trong ca.',
  },
  'smart-pos': {
    image: art.smart,
    card: art.posCard,
    cover: art.posCover,
    text: 'Tiếp nhận đơn, xử lý thanh toán và in biên lai ngay tại quầy hoặc bên cạnh khách hàng.',
  },
  softpos: {
    image: art.soft,
    card: art.softCard,
    cover: art.softCover,
    text:
      'Tiếp nhận thanh toán không tiếp xúc trên thiết bị di động tương thích, ' +
      'thuận tiện cho nhân viên bán hàng tại chỗ.',
  },
}

export const banners = [
  {
    title: 'Thiết bị và phần mềm cho đội ngũ tuyến đầu',
    text:
      'Thiết bị và phần mềm UROVO giúp nhân viên quét mã, ' +
      'kiểm kê và xử lý đơn hàng ngay tại cửa hàng, kho hoặc nhà máy.',
    image: art.frontline,
    url: '/nganh-nghe',
    label: 'Khám phá giải pháp',
  },
  {
    title: 'Kiểm kê nhanh hơn với công nghệ RFID',
    text:
      'Đọc nhiều thẻ trong một lần quét, tìm đúng kiện hàng và ' +
      'theo dõi tài sản từ kho đến cửa hàng với thiết bị RFID của UROVO.',
    image: art.warehouse,
    url: '/danh-muc/thiet-bi-rfid',
    label: 'Xem thiết bị RFID',
  },
  {
    title: 'Đơn giản hóa công việc hằng ngày với AI',
    text:
      'Quét nhiều mã cùng lúc, điều khiển thiết bị bằng giọng nói và ' +
      'theo dõi tình trạng pin bằng các ứng dụng trí tuệ nhân tạo.',
    image: art.ai,
    url: '/phan-mem/tri-tue-nhan-tao',
    label: 'Khám phá ứng dụng AI',
  },
]

// Mỗi tình huống nối tới một mẫu máy bằng mã nội bộ, không dùng URL của hãng.
export const industries = [
  {
    slug: 'ban-le',
    name: 'Bán lẻ',
    text:
      'Kết nối hoạt động nhận hàng, bổ sung hàng lên kệ, xử lý đơn trực tuyến ' +
      'và thanh toán tại quầy. Nhân viên có thể ' +
      'kiểm tra tồn kho ngay khi tư vấn cho khách.',
    image: art.retail,
    cover: art.retailScene,
    tasks: [
      [
        'Siêu thị',
        art.supermarketMap,
        'dt630',
        'Nhận và kiểm tra hàng',
        'Quét mã trên thùng và đối chiếu số lượng với phiếu nhập ngay tại cửa kho.',
      ],
      [
        'Thương mại điện tử',
        art.eshopMap,
        'sr5750',
        'Lấy hàng theo đơn',
        'Xem danh sách trên cổ tay và xác nhận từng món khi đặt vào khay.',
      ],
      [
        'Cửa hàng chuyên dụng',
        art.fashionMap,
        'dt50p',
        'Kiểm kê tại quầy',
        'Dùng đầu đọc RFID để tìm đúng kích cỡ và màu sắc trong khu trưng bày.',
      ],
    ],
  },
  {
    slug: 'van-tai-kho-van',
    name: 'Vận tải và kho vận',
    text:
      'Theo dõi hành trình của kiện hàng từ lúc nhập kho, ' +
      'phân loại, lên xe đến khi giao tận tay người nhận.',
    image: art.logistics,
    cover: art.logisticsScene,
    tasks: [
      [
        'Nhập kho',
        art.warehouseMap,
        'dt610',
        'Đối chiếu vận đơn',
        'Xác nhận vị trí lưu kho khi đưa hàng lên kệ.',
      ],
      [
        'Xuất kho',
        art.loadMap,
        'rt40s',
        'Phân loại kiện',
        'Đọc mã từ xa khi kiểm tra hàng ở khu vực bốc dỡ.',
      ],
      [
        'Giao hàng',
        art.logistics,
        'k329',
        'In phiếu giao nhận',
        'In và trao biên nhận tại điểm giao hàng.',
      ],
    ],
  },
  {
    slug: 'san-xuat',
    name: 'Sản xuất',
    text:
      'Gắn mã cho từng lô linh kiện, theo dõi tiến độ trên dây chuyền ' +
      'và truy xuất nguồn gốc thành phẩm khi cần kiểm tra chất lượng.',
    image: art.factory,
    cover: art.factoryScene,
    tasks: [
      [
        'Linh kiện',
        art.plantMap,
        'k220',
        'Nhận diện linh kiện',
        'Đọc mã trên chi tiết trước khi đưa vào lắp ráp.',
      ],
      [
        'Đóng gói',
        art.plantStory,
        'k389',
        'In nhãn thành phẩm',
        'In mã lô tại điểm đóng gói để đối chiếu với lệnh sản xuất.',
      ],
    ],
  },
  {
    slug: 'luu-tru',
    name: 'Nhà hàng và khách sạn',
    text:
      'Tiếp nhận yêu cầu tại bàn, kiểm tra đặt phòng ' +
      'và hoàn tất thanh toán ở bất cứ đâu trong khu vực phục vụ.',
    image: art.hotel,
    cover: art.hotelScene,
    tasks: [
      [
        'Khách sạn',
        art.hotelMap,
        'upad',
        'Đón tiếp khách',
        'Tra cứu thông tin đặt phòng và xác nhận dịch vụ trên máy tính bảng.',
      ],
      [
        'Nhà hàng',
        art.hotel,
        'i9100',
        'Gọi món tại bàn',
        'Chuyển thông tin gọi món cho bếp và thu tiền ngay tại bàn.',
      ],
    ],
  },
  {
    slug: 'dich-vu-cong',
    name: 'Dịch vụ công ích',
    text:
      'Hỗ trợ kỹ thuật viên kiểm tra hạ tầng, ' +
      'đọc chỉ số và cập nhật tình trạng thiết bị tại hiện trường.',
    image: art.power,
    cover: art.utilitiesScene,
    tasks: [
      [
        'Kiểm tra trạm',
        art.utilitiesMap,
        'dt66',
        'Ghi nhận hiện trạng',
        'Quét mã tài sản và lưu kết quả kiểm tra theo từng vị trí.',
      ],
      [
        'Bảo trì',
        art.power,
        'p8100p',
        'Tra cứu hồ sơ',
        'Xem sơ đồ và lịch bảo dưỡng ngay bên cạnh thiết bị.',
      ],
    ],
  },
  {
    slug: 'tai-chinh',
    name: 'Công nghệ tài chính',
    text:
      'Trang bị cho điểm bán các thiết bị thanh toán di động, ' +
      'giúp xử lý giao dịch và bàn giao biên nhận ngay tại chỗ.',
    image: art.bank,
    cover: art.counter,
    tasks: [
      [
        'Điểm bán',
        art.bank,
        'i9600',
        'Thanh toán tại quầy',
        'Cho khách kiểm tra thông tin giao dịch trên màn hình hướng về phía họ.',
      ],
      [
        'Dịch vụ lưu động',
        art.bankStory,
        'i9200',
        'Thanh toán di động',
        'Tiếp nhận giao dịch và in biên nhận trên cùng thiết bị.',
      ],
    ],
  },
]

export const software = [
  {
    slug: 'uee',
    name: 'Nền tảng UEE',
    url: '/phan-mem',
    image: art.software,
    text:
      'Quản lý thiết bị, cấu hình ứng dụng và thu thập ' +
      'dữ liệu cho toàn bộ đội ngũ từ một nền tảng.',
    features: [
      [
        'Thiết lập thiết bị',
        art.setup,
        'Chuẩn bị bộ cấu hình chung cho các máy mới để nhân viên có thể bắt đầu ca làm việc nhanh hơn.',
      ],
      [
        'Quản lý từ xa',
        art.configure,
        'Phân phối ứng dụng và đồng bộ cấu hình cho các nhóm thiết bị ở nhiều địa điểm.',
      ],
      [
        'Theo dõi vận hành',
        art.monitor,
        'Kiểm tra trạng thái kết nối và tình trạng thiết bị để lên lịch bảo trì phù hợp.',
      ],
    ],
  },
  {
    slug: 'ai',
    name: 'Ứng dụng trí tuệ nhân tạo',
    url: '/phan-mem/tri-tue-nhan-tao',
    image: art.aiCover,
    text:
      'Đưa khả năng nhận diện hình ảnh và giọng nói ' +
      'vào công việc tại kho, cửa hàng và hiện trường.',
    features: [
      [
        'Quét nhiều mã',
        art.multi,
        'Nhận diện nhiều mã vạch trong một khung hình và chọn đúng nhãn cần ghi nhận.',
      ],
      [
        'Điều khiển giọng nói',
        art.voice,
        'Gọi chức năng bằng lời nói khi hai tay đang bận xử lý hàng hóa.',
      ],
      [
        'Dịch ngôn ngữ',
        art.translate,
        'Hỗ trợ giao tiếp tại điểm bán và khi phục vụ khách quốc tế.',
      ],
      [
        'Theo dõi pin',
        art.battery,
        'Theo dõi thói quen sạc và sức khỏe pin để chủ động chuẩn bị cho ca tiếp theo.',
      ],
    ],
  },
]
