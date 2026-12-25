import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/loi';

// H?m errorHandler: th?c hi?n nghi?p v? "errorHandler" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    res.status(err.status).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
    return;
  }
  if (err instanceof Error && err.name === 'ZodError') {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: err.message },
    });
    return;
  }
  if ((err as { name?: string }).name === 'MulterError') {
    const code = (err as { code?: string }).code;
    const message =
      code === 'LIMIT_FILE_SIZE'
        ? 'Ảnh quá lớn (tối đa 8MB)'
        : 'Không đọc được file ảnh tải lên';
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message },
    });
    return;
  }
  // JSON gửi lên không đọc được (body-parser) → 400 chứ không phải lỗi máy chủ
  if ((err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu gửi lên không phải JSON hợp lệ' },
    });
    return;
  }
  console.error('[error]', err);
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' },
  });
}

// H?m ok: th?c hi?n nghi?p v? "ok" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
export function ok<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data });
}
