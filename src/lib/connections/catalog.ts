// Danh mục ứng dụng kết nối ("chợ ứng dụng"): nguồn khai báo duy nhất cho trang Kết nối.
//
// Thêm một ứng dụng mới:
//   1. Thêm một phần tử vào APPS (chỉ cần nội dung nếu status = "soon").
//   2. (Tùy chọn) ảnh minh họa cho từng tính năng: thêm vào PREVIEWS (components/connections/previews.tsx)
//      với cùng `id`, hoặc đặt ảnh chụp thật vào /public/connections/ và điền `image`.
//   3. Khi đã có backend: thêm ProviderId và một builder trạng thái trong components/connections/app-items.tsx.
//
// Tài khoản Google không nằm ở đây: được quản lý riêng bằng popup trên trang Kết nối.

import {
  Bell,
  BellRing,
  BookOpenCheck,
  CalendarClock,
  ClipboardList,
  Clock4,
  FileCheck2,
  FolderKanban,
  GraduationCap,
  Layers,
  Lock,
  MessageCircle,
  Milestone,
  RefreshCw,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ProviderId } from "./types";

export type AppCategory = "school" | "productivity" | "notify";

export const CATEGORY_LABEL: Record<AppCategory, string> = {
  school: "Trường học",
  productivity: "Năng suất",
  notify: "Thông báo",
};

export interface AppFeature {
  /** Trùng khóa trong PREVIEWS để có ảnh minh họa */
  id: string;
  icon: LucideIcon;
  title: string;
  /** Câu tiêu đề kiểu giới thiệu sản phẩm */
  headline: string;
  body: string[];
  bullets: string[];
  /** Trang trong workspace dùng tính năng này */
  href?: string;
  /** Bộ ba HSL, trùng màu mục trên dock */
  hue: string;
  /** Ảnh chụp thật (đường dẫn trong /public), ưu tiên hơn ảnh minh họa */
  image?: string;
}

export interface AppDef {
  slug: string;
  /** null: chưa có backend */
  provider: ProviderId | null;
  status: "available" | "soon";
  /** Chỉ hiện với người dùng được dùng tính năng này */
  feature?: "thesis";
  name: string;
  vendor: string;
  category: AppCategory;
  hue: string;
  logo: "hcmut" | "cse" | "bkel" | "telegram";
  tagline: string;
  /** Mô tả ngắn trên thẻ ở chợ */
  summary: string;
  about: string[];
  highlights: { icon: LucideIcon; title: string; text: string }[];
  features: AppFeature[];
  access: { reads: string[]; never: string[] };
  faq: { q: string; a: string }[];
  source: string;
}

const TT = "152 38% 46%";
const EX = "27 60% 54%";
const GR = "42 56% 52%";
const TH = "180 38% 46%";
const BK = "214 62% 50%";
const TG = "200 80% 50%";

export const APPS: AppDef[] = [
  // ------------------------------------------------------------------------------------------
  {
    slug: "mybk",
    provider: "MYBK",
    status: "available",
    name: "myBK",
    vendor: "Trường ĐH Bách khoa – ĐHQG TP.HCM",
    category: "school",
    hue: "214 70% 42%",
    logo: "hcmut",
    tagline: "Toàn bộ việc học của bạn, gom về một chỗ và luôn mới.",
    summary: "Thời khóa biểu, lịch thi, bảng điểm và tiến độ chương trình đào tạo, tự cập nhật từ cổng sinh viên.",
    about: [
      "Mỗi học kỳ bạn mở myBK không biết bao nhiêu lần: xem hôm nay học phòng nào, khi nào thi, điểm môn vừa rồi đã có chưa. Mỗi lần lại đăng nhập SSO, chờ trang tải, rồi lần mò qua vài trang chỉ để lấy đúng một thông tin.",
      "Kết nối myBK một lần, workspace sẽ tự lấy thời khóa biểu, lịch thi, bảng điểm và chương trình đào tạo của bạn về, sắp xếp lại gọn gàng và dễ nhìn trên cả máy tính lẫn điện thoại. Khi trường đổi phòng, thêm lớp bù hay công bố điểm, bạn thấy ngay ở đây mà không phải đi tìm.",
      "Workspace chỉ đọc dữ liệu, không bao giờ đăng ký, hủy môn hay thay đổi bất cứ thứ gì trên myBK của bạn.",
    ],
    highlights: [
      { icon: Clock4, title: "Bớt vài chục lần đăng nhập", text: "Mọi thứ cần xem hằng ngày đã có sẵn, mở là thấy." },
      { icon: RefreshCw, title: "Luôn là dữ liệu mới", text: "Tự đồng bộ khi bạn mở trang, hoặc bấm Làm mới bất cứ lúc nào." },
      { icon: Lock, title: "Chỉ đọc, an toàn", text: "Không ghi gì lên hệ thống trường; mật khẩu chỉ lưu khi bạn cho phép." },
    ],
    features: [
      {
        id: "timetable",
        icon: CalendarClock,
        title: "Thời khóa biểu",
        headline: "Biết ngay hôm nay học gì, ở phòng nào",
        body: [
          "Lịch học hiện theo tuần như một cuốn lịch thật: mỗi môn một màu, nhìn là biết buổi nào kín, buổi nào trống để hẹn nhóm hay đi làm thêm.",
          "Trường đổi phòng hoặc thêm lớp bù, lịch của bạn tự cập nhật theo. Có thể xuất sang Google Lịch để điện thoại nhắc trước giờ vào lớp.",
        ],
        bullets: ["Xem theo tuần, chuyển tuần nhanh", "Màu riêng cho từng môn", "Xuất sang Google Lịch một chạm"],
        href: "/timetable",
        hue: TT,
      },
      {
        id: "exams",
        icon: FileCheck2,
        title: "Lịch thi",
        headline: "Không bao giờ nhớ nhầm ngày thi",
        body: [
          "Tất cả ca thi giữa kỳ và cuối kỳ nằm trên một danh sách, kèm giờ, phòng và đếm ngược số ngày còn lại để bạn chia thời gian ôn cho hợp lý.",
          "Lịch thi thường được công bố rải rác và có thể thay đổi sát ngày. Workspace luôn lấy bản mới nhất, nên bạn không phải canh trang myBK mỗi ngày.",
        ],
        bullets: ["Đếm ngược tới từng ca thi", "Giờ thi, phòng thi rõ ràng", "Xuất lịch thi sang Google Lịch"],
        href: "/exams",
        hue: EX,
      },
      {
        id: "grades",
        icon: GraduationCap,
        title: "Kết quả học tập",
        headline: "Hiểu điểm số của mình, không chỉ đọc bảng điểm",
        body: [
          "Điểm TBTL, số tín chỉ tích lũy và điểm từng học kỳ được vẽ thành biểu đồ, để bạn thấy mình đang đi lên hay chững lại.",
          "Muốn biết cần bao nhiêu điểm ở các môn còn lại để đạt mục tiêu? Dùng phần mô phỏng điểm để thử trước, thay vì bấm máy tính từng môn.",
        ],
        bullets: ["Điểm TBTL theo từng học kỳ", "Điểm thành phần của từng môn", "Mô phỏng điểm cho học kỳ tới"],
        href: "/academic-results",
        hue: GR,
      },
      {
        id: "curriculum",
        icon: BookOpenCheck,
        title: "Tiến độ CTĐT",
        headline: "Còn thiếu môn nào để tốt nghiệp?",
        body: [
          "Chương trình đào tạo được đối chiếu với các môn bạn đã đạt, chia theo từng khối kiến thức: đại cương, cơ sở ngành, chuyên ngành, tự chọn.",
          "Nhờ vậy bạn biết chính xác còn bao nhiêu tín chỉ và môn nào chưa học, rất tiện khi lên kế hoạch đăng ký môn mỗi học kỳ.",
        ],
        bullets: ["Số tín chỉ đã có / cần có", "Tiến độ theo từng khối kiến thức", "Danh sách môn còn thiếu"],
        href: "/academic-results",
        hue: TT,
      },
    ],
    access: {
      reads: ["Thời khóa biểu", "Lịch thi", "Bảng điểm và điểm thành phần", "Chương trình đào tạo"],
      never: [
        "Đăng ký, hủy môn hay sửa bất cứ gì trên myBK",
        "Chia sẻ dữ liệu học tập cho bên thứ ba",
        "Lưu mật khẩu SSO khi bạn chưa bật tự đăng nhập lại",
      ],
    },
    faq: [
      {
        q: "Kết nối myBK có an toàn không?",
        a: "Workspace đăng nhập bằng tài khoản SSO của bạn giống như khi bạn tự mở myBK, rồi chỉ đọc dữ liệu. Mật khẩu không được lưu trừ khi bạn bật “Tự đăng nhập lại”; khi đó mật khẩu được mã hóa và bạn có thể tắt để xóa bất cứ lúc nào.",
      },
      {
        q: "Phiên myBK hết hạn thì sao?",
        a: "Dữ liệu đã đồng bộ vẫn xem được bình thường. Trang Kết nối sẽ hiện nút Đăng nhập lại; nếu bật “Tự đăng nhập lại”, workspace tự làm việc này giúp bạn.",
      },
      {
        q: "Ngắt kết nối có mất dữ liệu không?",
        a: "Ngắt kết nối sẽ dừng đồng bộ và xóa thông tin đăng nhập. Bạn có thể kết nối lại bất cứ lúc nào để lấy dữ liệu mới nhất về.",
      },
    ],
    source: "mybk.hcmut.edu.vn",
  },

  // ------------------------------------------------------------------------------------------
  {
    slug: "project-cse",
    provider: "PROJECT_CSE",
    status: "available",
    feature: "thesis",
    name: "Hệ thống đồ án",
    vendor: "Khoa Khoa học và Kỹ thuật Máy tính",
    category: "school",
    hue: TH,
    logo: "cse",
    tagline: "Theo sát đồ án từ ngày đăng ký đề tài tới buổi bảo vệ.",
    summary: "Đồ án chuyên ngành và tốt nghiệp: đề tài, GVHD, các mốc nộp và hội đồng bảo vệ, đồng bộ qua Google HCMUT.",
    about: [
      "Làm đồ án là một chặng dài với nhiều mốc: đăng ký đề tài, duyệt đề cương, nộp báo cáo từng giai đoạn, rồi bảo vệ trước hội đồng. Bỏ lỡ một hạn nộp là đủ để cả nhóm phải chạy nước rút.",
      "Kết nối hệ thống đồ án của Khoa bằng chính tài khoản Google @hcmut.edu.vn, workspace sẽ tự lấy thông tin đề tài, giảng viên hướng dẫn, các mốc thời gian và hội đồng bảo vệ về một trang tổng quan. Bên cạnh đó bạn có chỗ ghi lại các buổi họp với thầy cô và việc cần làm của nhóm.",
      "Không cần thêm mật khẩu nào: chỉ cần tài khoản Google HCMUT đã liên kết với workspace.",
    ],
    highlights: [
      { icon: Milestone, title: "Không lỡ hạn nộp", text: "Mốc tiếp theo luôn hiện rõ, kèm số ngày còn lại." },
      { icon: Layers, title: "Một trang cho cả đồ án", text: "Đề tài, GVHD, thành viên, hội đồng ở cùng một chỗ." },
      { icon: Lock, title: "Chỉ đọc", text: "Không nộp bài hay sửa gì trên hệ thống của Khoa." },
    ],
    features: [
      {
        id: "project",
        icon: FolderKanban,
        title: "Tổng quan đồ án",
        headline: "Cả đồ án gói gọn trong một màn hình",
        body: [
          "Đề tài, giảng viên hướng dẫn, thành viên nhóm và mốc gần nhất hiện ngay khi bạn mở trang Đồ án, không cần đăng nhập thêm hệ thống nào.",
          "Khi Khoa cập nhật thông tin như xếp hội đồng hay đổi lịch, workspace đồng bộ lại để bạn luôn thấy bản mới.",
        ],
        bullets: ["Đề tài và GVHD", "Thành viên nhóm", "Hội đồng và lịch bảo vệ khi có"],
        href: "/thesis",
        hue: TH,
      },
      {
        id: "timeline",
        icon: Milestone,
        title: "Mốc thời gian",
        headline: "Biết trước từng hạn nộp",
        body: [
          "Các mốc của đợt đồ án được xếp thành dòng thời gian: đã qua, đang tới và sắp tới. Mốc đang tới được làm nổi bật để cả nhóm cùng để ý.",
        ],
        bullets: ["Dòng thời gian theo đợt", "Làm nổi bật mốc đang tới", "Ngày giờ theo giờ Việt Nam"],
        href: "/thesis",
        hue: TH,
      },
      {
        id: "meetings",
        icon: Users,
        title: "Họp & việc cần làm",
        headline: "Ghi lại mọi buổi gặp thầy cô",
        body: [
          "Mỗi buổi họp với giảng viên hướng dẫn đều có thể ghi lại nội dung và giao việc cho từng người. Đến buổi sau, mở ra là nhớ lần trước đã hứa làm gì.",
          "Phần này do bạn tự quản lý trong workspace, không gửi lên hệ thống của Khoa.",
        ],
        bullets: ["Lịch họp và ghi chú", "Việc cần làm theo từng buổi", "Lưu đường dẫn tài liệu của nhóm"],
        href: "/thesis",
        hue: TH,
      },
    ],
    access: {
      reads: ["Thông tin đồ án và thành viên", "Các mốc nộp của đợt", "Hội đồng bảo vệ"],
      never: [
        "Nộp bài, đăng ký hay sửa đề tài trên hệ thống của Khoa",
        "Gửi ghi chú họp, việc cần làm của bạn lên hệ thống trường",
        "Dùng tài khoản Google cho việc gì khác ngoài đăng nhập hệ thống đồ án",
      ],
    },
    faq: [
      {
        q: "Vì sao cần tài khoản Google @hcmut.edu.vn?",
        a: "Hệ thống đồ án của Khoa chỉ cho đăng nhập bằng Google HCMUT. Workspace dùng tài khoản bạn đã liên kết để đăng nhập thay bạn, nên không cần thêm mật khẩu nào.",
      },
      {
        q: "Hiện “Cần đăng nhập lại” thì làm gì?",
        a: "Bấm Đăng nhập lại. Workspace thử đồng bộ lại ngay; nếu hệ thống của Khoa vẫn từ chối, bạn sẽ được chuyển sang đăng nhập lại Google HCMUT.",
      },
      {
        q: "Đồ án của tôi chưa có trên hệ thống Khoa?",
        a: "Bạn vẫn có thể nhập tay thông tin đồ án trong trang Đồ án. Khi Khoa cập nhật, workspace sẽ đồng bộ dữ liệu từ trường.",
      },
    ],
    source: "project-cse.hcmut.edu.vn",
  },

  // ------------------------------------------------------------------------------------------
  {
    slug: "bkel",
    provider: null,
    status: "soon",
    name: "BKeL",
    vendor: "Hệ thống e-Learning HCMUT",
    category: "productivity",
    hue: BK,
    logo: "bkel",
    tagline: "Hạn nộp bài tập và quiz, không còn bị bất ngờ.",
    summary: "Bài tập, quiz và hạn nộp từ các khóa học trên BKeL, gom chung với lịch học và lịch thi.",
    about: [
      "Mỗi môn một khóa học, mỗi khóa học vài bài tập và quiz với hạn nộp khác nhau. Chỉ cần quên mở BKeL vài ngày là đã có thể lỡ một bài.",
      "Khi kết nối BKeL, workspace sẽ gom mọi hạn nộp từ tất cả khóa học vào một danh sách, sắp theo ngày, và đặt cạnh lịch học, lịch thi để bạn sắp xếp thời gian cho cả tuần.",
    ],
    highlights: [
      { icon: ClipboardList, title: "Mọi hạn nộp một chỗ", text: "Từ tất cả các khóa học bạn đang học." },
      { icon: Bell, title: "Nhắc trước hạn", text: "Kết hợp thông báo để không lỡ bài nào." },
      { icon: Sparkles, title: "Cùng lịch học", text: "Thấy bài tập ngay cạnh thời khóa biểu." },
    ],
    features: [
      {
        id: "deadlines",
        icon: ClipboardList,
        title: "Hạn nộp",
        headline: "Tuần này cần nộp những gì?",
        body: [
          "Danh sách bài tập và quiz sắp tới hạn của tất cả các môn, sắp theo thời gian, đánh dấu bài đã nộp và bài còn thiếu.",
        ],
        bullets: ["Gom từ mọi khóa học", "Sắp theo hạn nộp", "Đánh dấu bài đã nộp"],
        hue: BK,
      },
    ],
    access: {
      reads: ["Danh sách khóa học", "Bài tập, quiz và hạn nộp"],
      never: ["Nộp bài hay làm quiz thay bạn", "Đọc bài làm của bạn"],
    },
    faq: [
      { q: "Khi nào có?", a: "BKeL đang được phát triển. Ứng dụng sẽ xuất hiện tại đây ngay khi sẵn sàng." },
    ],
    source: "lms.hcmut.edu.vn",
  },

  // ------------------------------------------------------------------------------------------
  {
    slug: "telegram",
    provider: "TELEGRAM",
    status: "available",
    name: "Telegram",
    vendor: "Telegram Messenger",
    category: "notify",
    hue: TG,
    logo: "telegram",
    tagline: "Điểm mới, lịch thi, giờ học: báo thẳng tới điện thoại.",
    summary: "Nhận tin nhắn trên Telegram khi có điểm mới, lịch thi hoặc thời khóa biểu thay đổi, và trước giờ thi, giờ học.",
    about: [
      "Thông tin quan trọng nhất thường đến lúc bạn không ngồi trước máy: điểm vừa được công bố, phòng thi vừa đổi, hay sắp tới giờ học.",
      "Liên kết Telegram, workspace sẽ nhắn cho bạn khi đồng bộ thấy thay đổi và nhắc trước giờ thi, giờ học. Bạn chọn loại thông báo muốn nhận, giờ yên lặng, và có thể ẩn số điểm trong tin.",
    ],
    highlights: [
      { icon: BellRing, title: "Báo ngay khi có thay đổi", text: "Điểm, lịch thi, phòng học, tuần học." },
      { icon: MessageCircle, title: "Kết nối một chạm", text: "Mở liên kết, bấm Start là xong." },
      { icon: Lock, title: "Bạn quyết định", text: "Chọn loại tin muốn nhận, tắt bất cứ lúc nào." },
    ],
    features: [
      {
        id: "telegram",
        icon: MessageCircle,
        title: "Tin nhắn thông báo",
        headline: "Điểm vừa có, bạn biết trước bạn bè",
        body: [
          "Mỗi khi đồng bộ thấy thay đổi, bot gửi một tin ngắn gọn: môn nào, điểm bao nhiêu, phòng thi đổi ra sao.",
          "Bot cũng nhắc lịch: tối trước ngày thi, trước giờ thi, trước giờ học, tóm tắt mỗi sáng và mỗi tối Chủ nhật.",
        ],
        bullets: ["Điểm mới, lịch thi và thời khóa biểu thay đổi", "Nhắc trước giờ thi và giờ học", "Không làm phiền trong giờ yên lặng", "Có thể ẩn số điểm trong tin"],
        hue: TG,
      },
    ],
    access: {
      reads: ["Mã cuộc trò chuyện với bot để gửi tin", "Tên và username Telegram"],
      never: ["Đọc tin nhắn khác của bạn", "Nhắn cho người khác"],
    },
    faq: [
      { q: "Lịch thi và giờ học có được nhắc không?", a: "Có. Mặc định nhắc 20:00 tối trước ngày thi, 2 giờ trước giờ thi và 30 phút trước giờ học; chỉnh trong Cài đặt › Thông báo." },
      { q: "Không mở workspace thì có được báo điểm mới không?", a: "Có, nếu bạn bật Đồng bộ nền khi kết nối myBK và máy chủ workspace đang chạy. Không bật thì workspace chỉ thấy thay đổi khi bạn mở trang; tin nhắc lịch vẫn hoạt động." },
      { q: "Ngừng nhận tin thế nào?", a: "Bấm Ngắt tại đây hoặc gửi /stop cho bot. Muốn bớt một loại, bấm “Tắt loại này” ngay dưới tin. Workspace sẽ xóa mã cuộc trò chuyện của bạn." },
    ],
    source: "telegram.org",
  },
];

export function findApp(slug: string): AppDef | null {
  return APPS.find((a) => a.slug === slug) ?? null;
}

export function appHref(app: AppDef): string {
  return `/settings/connections/${app.slug}`;
}
