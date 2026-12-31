import { art } from './art'

// Nội dung biên tập riêng cho bản tiếng Việt. Mỗi bài có đường dẫn nội bộ ổn định.
export const stories = [
  {
    slug: 'chuoi-sieu-thi',
    type: 'Bán lẻ',
    title: 'Chuỗi siêu thị',
    image: art.storeStory,
    sector: 'ban-le',
    intro:
      'Một mã hàng đi qua nhiều công đoạn, từ nhận tại kho đến trưng bày trên kệ và giao cho khách.',
    body:
      'Khi hàng về, nhân viên quét mã thùng và đối chiếu với đơn nhập ' +
      'trên thiết bị cầm tay. Mỗi lần chuyển vị trí, ' +
      'người phụ trách xác nhận mã kệ để đồng nghiệp biết hàng đang nằm ở đâu.',
    detail:
      'Với đơn trực tuyến, nhân viên xem danh sách trên thiết bị đeo và quét ' +
      'từng món vừa lấy. Tại quầy, máy quét đọc mã ' +
      'trên bao bì hoặc phiếu giảm giá trên điện thoại.',
  },
  {
    slug: 'san-xuat-dien-tu',
    type: 'Sản xuất',
    title: 'Nhà máy điện tử',
    image: art.plantStory,
    sector: 'san-xuat',
    intro:
      'Một dây chuyền cần liên kết mã lô trên thùng linh kiện ' +
      'với từng lượt cấp phát và kiểm tra chất lượng.',
    body:
      'Từ khâu tiếp nhận, nhân viên ghi mã lô, vị trí và thời gian nhập. ' +
      'Khi một khay chuyển sang công đoạn kế tiếp, ' +
      'mã khay được đọc cùng mã trạm để lưu lại hành trình.',
    detail:
      'Nếu phát hiện sai lệch ở khâu kiểm tra cuối, người phụ trách có thể ' +
      'đối chiếu các mã đã ghi và khoanh vùng lô linh kiện cần kiểm tra thêm.',
  },
  {
    slug: 'diem-thanh-toan',
    type: 'Tài chính',
    title: 'Mạng lưới điểm thanh toán',
    image: art.bankStory,
    sector: 'tai-chinh',
    intro:
      'Tại những điểm bán có diện tích hạn chế, ' +
      'thiết bị cầm tay giúp nhận đơn và xử lý thanh toán ngay bên cạnh khách.',
    body:
      'Một nhân viên có thể kiểm tra đơn, cho khách xem số tiền cần thanh ' +
      'toán rồi in biên nhận tại chỗ trên thiết bị có máy in tích hợp.',
    detail:
      'Trước khi triển khai, cần đối chiếu phương thức thanh toán, ' +
      'phần mềm của đơn vị chấp nhận thanh toán và khổ giấy sử dụng tại từng điểm.',
  },
]
export const news = [
  {
    slug: 'kiem-ke-rfid',
    type: 'Công nghệ',
    title: 'Kiểm kê hàng hóa bằng RFID cùng UROVO và Xemelgo',
    image: art.xemelgo,
    sector: 'ban-le',
    intro:
      'Đầu đọc RFID thu nhận mã thẻ trên từng món hàng. ' +
      'Phần mềm quản lý dùng các mã đó để xác định hàng có mặt tại một khu vực.',
    body:
      'Khi quét một kệ, thiết bị có thể gặp cùng một thẻ nhiều lần. ' +
      'Hệ thống cần phân biệt các mã duy nhất và đối chiếu ' +
      'với danh sách hàng dự kiến để tránh tính trùng.',
    detail:
      'Nên bắt đầu thử nghiệm trên một khu vực nhỏ, kiểm tra khả năng đọc ' +
      'của tem trên từng chất liệu và đo phạm vi giữa hai kệ liền nhau.',
  },
  {
    slug: 'quan-ly-kho',
    type: 'Kho vận',
    title: 'Theo dõi linh kiện qua từng khu vực trong kho',
    image: art.goertek,
    sector: 'san-xuat',
    intro:
      'Khi kho phục vụ nhiều dây chuyền cùng lúc, mã vị trí quan trọng không kém mã hàng.',
    body:
      'Nhân viên nhận quét mã lô và mã kệ trước khi đặt khay vào ô. ' +
      'Dữ liệu này giúp người lấy hàng xác định đúng khu vực, dãy và tầng kệ.',
    detail:
      'Khi bàn giao ca, đối chiếu các khay đang di chuyển ' +
      'với phiếu chưa hoàn thành giúp đội sau tiếp tục từ đúng công đoạn.',
  },
  {
    slug: 'nhap-hang',
    type: 'Hướng dẫn',
    title: 'Tổ chức quy trình nhập hàng tại cửa kho',
    image: art.inbound,
    sector: 'van-tai-kho-van',
    intro:
      'Từ lúc xe đến cửa kho đến khi xác nhận vị trí, mỗi lần quét giúp ghi lại một bước bàn giao.',
    body:
      'Đầu tiên, đối chiếu mã vận đơn với phiếu giao. Sau đó kiểm tra số kiện ' +
      'và quét mã từng thùng. Những kiện sai mã được đưa sang khu vực xử lý riêng.',
    detail:
      'Khi cất hàng, quét mã vị trí đích và mã thùng lần nữa để hoàn tất phiếu nhập.',
  },
  {
    slug: 'kho-thuc-pham',
    type: 'Hướng dẫn',
    title: 'Quản lý tồn kho thực phẩm theo hạn dùng',
    image: art.food,
    sector: 'ban-le',
    intro:
      'Hai thùng cùng mã hàng có thể có hạn sử dụng khác nhau. ' +
      'Tách thông tin lô ngay từ khi nhập sẽ ' +
      'giúp nhân viên chọn đúng thùng khi xuất.',
    body:
      'Ghi lại mã hàng, số lô, hạn dùng và vị trí lưu trữ trên cùng phiếu nhập. ' +
      'Nếu nhãn gốc thiếu mã lô, có thể in thêm nhãn nội bộ.',
    detail:
      'Khi lấy hàng, sắp xếp danh sách theo hạn dùng gần nhất và quét xác nhận mã lô trước khi giao.',
  },
  {
    slug: 'kiem-ke-tai-san',
    type: 'Hướng dẫn',
    title: 'Theo dõi tài sản tại nhiều địa điểm',
    image: art.inventory,
    sector: 'dich-vu-cong',
    intro:
      'Gắn một mã duy nhất cho từng tài sản giúp kỹ thuật viên tra cứu đúng hồ sơ ở hiện trường.',
    body:
      'Trước kỳ kiểm kê, chia danh sách theo khu vực. ' +
      'Nhân viên quét mã tại chỗ rồi ghi nhận tình trạng và điểm đặt hiện tại.',
    detail:
      'Đối chiếu các mã chưa quét và các tài sản chuyển vị trí để lập danh sách kiểm tra lại.',
  },
]
export const articles = [...stories, ...news]
export const articlePath = (slug: string) => '/bai-viet/' + slug
