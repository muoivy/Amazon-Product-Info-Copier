# Amazon Product Info Copier v1.0.0

Chrome Extension Manifest V3 dùng để copy thông tin từ trang chi tiết sản phẩm Amazon.com vào clipboard.

## Dữ liệu được copy

- Category từ breadcrumb.
- Tên sản phẩm.
- Ingredients nếu trang có vùng Ingredients.
- Chỉ phần `About this item` bên trong `Top highlights`, nếu có.

Extension không copy bảng Brand, Item Form, Unit Count, Number of Items, Specialty, giá, rating, A+ Content hoặc bảng so sánh sản phẩm.

## Định dạng clipboard

```text
Category: Grocery & Gourmet Food›Pantry Staples›...
Tên sản phẩm: Product title
Ingredients: Ingredient list

Top highlights
About this item
Bullet 1
Bullet 2
```

Khi Ingredients hoặc About this item không tồn tại, section tương ứng sẽ được bỏ hoàn toàn.

## Cài đặt thủ công

1. Giải nén file ZIP.
2. Mở `chrome://extensions`.
3. Bật **Developer mode**.
4. Chọn **Load unpacked**.
5. Chọn thư mục `amazon-product-info-copier-v1.0.0`.
6. Ghim extension lên thanh công cụ nếu cần.

## Sử dụng

1. Mở trang chi tiết sản phẩm trên `amazon.com`.
2. Bấm icon extension.
3. Bấm **Copy thông tin sản phẩm**.
4. Dán nội dung vào nơi cần sử dụng.

## URL được hỗ trợ

- `https://www.amazon.com/dp/ASIN`
- `https://www.amazon.com/product-slug/dp/ASIN/`
- URL có `/ref=...` và query parameters.
- Các dạng phổ biến `/gp/product/ASIN` và `/gp/aw/d/ASIN`.

## Kiến trúc và quyền

- Manifest V3.
- Không có background service worker.
- Không có content script chạy thường trực.
- Không gửi dữ liệu ra server.
- Không lưu lịch sử sản phẩm.
- Chỉ dùng `activeTab`, `scripting`, và `clipboardWrite`.

## Lưu ý

Amazon có thể A/B test hoặc thay đổi DOM. Extension dùng selector chính và fallback có giới hạn để tránh lấy nhầm dữ liệu từ Quick View, A+ comparison hoặc sản phẩm gợi ý.

Đây là công cụ độc lập, không liên kết hoặc được Amazon chứng thực.
