const express = require('express');
const crypto = require('crypto');
const qs = require('qs');
const moment = require('moment');
require('dotenv').config();

const app = express();
app.use(express.urlencoded({ extended: true }));

app.set('view engine', 'ejs');
app.set('views', './views');

function sortObject(obj) {
    let sorted = {};
    let keys = Object.keys(obj).sort();
    keys.forEach(key => {
        sorted[encodeURIComponent(key)] = encodeURIComponent(obj[key]).replace(/%20/g, "+");
    });
    return sorted;
}

app.get('/', (req, res) => {
    res.render('index');
});

// 2. Route tạo URL và chuyển hướng sang VNPAY
app.post('/create_payment_url', (req, res) => {
    const tmnCode = (process.env.VNP_TMNCODE || '').trim();
    const secretKey = (process.env.VNP_HASHSECRET || '').trim();
    let vnpUrl = (process.env.VNP_URL || '').trim();
    const returnUrl = (process.env.VNP_RETURN_URL || '').trim();

    const date = new Date();
    const createDate = moment(date).utcOffset('+07:00').format('YYYYMMDDHHmmss');
    const orderId = moment(date).utcOffset('+07:00').format('DDHHmmss'); 
    
    let vnp_Params = {};
    vnp_Params['vnp_Version'] = '2.1.0';
    vnp_Params['vnp_Command'] = 'pay';
    vnp_Params['vnp_TmnCode'] = tmnCode;
    vnp_Params['vnp_Locale'] = 'vn';
    vnp_Params['vnp_CurrCode'] = 'VND';
    vnp_Params['vnp_TxnRef'] = orderId;
    vnp_Params['vnp_OrderInfo'] = 'ThanhToanKhoaHoc' + orderId; 
    vnp_Params['vnp_OrderType'] = 'other';
    vnp_Params['vnp_Amount'] = req.body.amount * 100;
    vnp_Params['vnp_ReturnUrl'] = returnUrl;
    vnp_Params['vnp_IpAddr'] = '127.0.0.1'; 
    vnp_Params['vnp_CreateDate'] = createDate;

    // --- BẮT ĐẦU ĐOẠN CODE ĐÃ ĐƯỢC LÀM GỌN LẠI ---

    // 1. Sắp xếp và mã hóa (vòng 1) bằng hàm sortObject
    vnp_Params = sortObject(vnp_Params);

    // 2. Nối chuỗi bằng qs (KHÔNG encode thêm lần nữa)
    let signData = qs.stringify(vnp_Params, { encode: false });
    let queryData = qs.stringify(vnp_Params, { encode: false }); 

    // 3. TẠO LOG ĐỂ DEBUG (Tuyệt chiêu ở đây)
    console.log("==========================================");
    console.log("1. Secret Key đang dùng (Đảm bảo không dư dấu cách):", "'" + secretKey + "'");
    console.log("2. Chuỗi signData nguyên bản chuẩn bị băm:");
    console.log(signData);
    console.log("==========================================");

    // 4. Băm SHA512 tạo Secure Hash
    let hmac = crypto.createHmac("sha512", secretKey);
    let signed = hmac.update(Buffer.from(signData, 'utf-8')).digest("hex"); 

    // 5. Redirect sang VNPAY
    vnpUrl += '?' + queryData + '&vnp_SecureHash=' + signed;
    res.redirect(vnpUrl);
});

app.get('/vnpay_return', (req, res) => {
    // ĐÃ SỬA: Clone req.query ra một object bình thường để đề phòng lỗi dữ liệu
    let vnp_Params = Object.assign({}, req.query);
    let secureHash = vnp_Params['vnp_SecureHash'];

    delete vnp_Params['vnp_SecureHash'];
    delete vnp_Params['vnp_SecureHashType'];

    vnp_Params = sortObject(vnp_Params);
    
    // ĐÃ SỬA: Thêm .trim() để đồng bộ với lúc tạo URL, tránh lỗi dư khoảng trắng trong file .env
    let secretKey = (process.env.VNP_HASHSECRET || '').trim();
    
    let signData = qs.stringify(vnp_Params, { encode: false });
    let hmac = crypto.createHmac("sha512", secretKey);
    let signed = hmac.update(Buffer.from(signData, 'utf-8')).digest("hex");      

    if (secureHash === signed) {
        res.render('result', {
            code: vnp_Params['vnp_ResponseCode'],
            data: vnp_Params
        });
    } else {
        res.send('<h1>Lỗi bảo mật: Chữ ký không hợp lệ!</h1>');
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server chạy tại: http://localhost:${PORT}`);
});