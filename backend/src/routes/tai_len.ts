import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { ok } from '../middlewares/xu_ly_loi';
import { requireAuthMiddleware } from '../middlewares/xac_thuc';
import { badRequest } from '../utils/loi';

const router = Router();
router.use(requireAuthMiddleware);

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.mimetype)) {
      cb(badRequest('Chỉ hỗ trợ ảnh JPEG, PNG, WEBP hoặc GIF'));
      return;
    }
    cb(null, true);
  },
});

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/**
 * POST /api/v1/uploads/medication-image
 * Nhận file ảnh (multipart field `file`) và lưu vào backend/uploads/medication-images.
 * Dùng upload phía máy chủ để không phụ thuộc Firebase Storage/rules của trình duyệt.
 */
// POST /api/v1/uploads/medication-image: tải ảnh thuốc (multipart `file` ≤ 8MB) lưu trên server; requireAuthMiddleware + upload.single('file') (multer lọc MIME); quyền: người dùng đã đăng nhập
// Endpoint POST /medication-image: x? l? API n?y (middleware x?c th?c/quy?n ? tham s? gi?a, validate input v? logic x? l? ? b?n trong).
router.post('/medication-image', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Kiểm tra có file ảnh và phần mở rộng hợp lệ theo MIME → 400 nếu thiếu/sai định dạng
    const file = req.file;
    if (!file || !file.buffer?.length) throw badRequest('Thiếu file ảnh');
    const ext = EXT_BY_MIME[file.mimetype.toLowerCase()];
    if (!ext) throw badRequest('Định dạng ảnh không được hỗ trợ');

    // Lưu ổn định vào thư mục backend/uploads bất kể chạy server từ cwd nào.
    const uploadFolderName = 'ảnh thuốc';
    const dir = path.resolve(__dirname, '../../uploads', uploadFolderName);
    await fs.mkdir(dir, { recursive: true });
    // Tên file gồm timestamp + 8 byte ngẫu nhiên để tránh trùng tên
    const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
    await fs.writeFile(path.join(dir, filename), file.buffer);

    // Trả về đường dẫn tương đối đã encode và URL đầy đủ theo host hiện tại (201)
    const relativePath = `/uploads/${encodeURIComponent(uploadFolderName)}/${filename}`;
    const origin = `${req.protocol}://${req.get('host')}`;
    ok(res, { url: `${origin}${relativePath}`, path: relativePath }, 201);
  } catch (e) {
    next(e);
  }
});

export { router as uploadsRouter };
