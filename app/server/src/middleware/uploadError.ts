import type { ErrorRequestHandler } from 'express';
import multer from 'multer';

export const handleUploadError: ErrorRequestHandler = (error, _req, res, next) => {
  if (!(error instanceof multer.MulterError)) {
    next(error);
    return;
  }
  if (error.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'AUDIO_TOO_LARGE', message: '音频文件不能超过 15 MB。' });
    return;
  }
  res.status(400).json({ error: 'INVALID_AUDIO_UPLOAD', message: '请上传一个音频文件。' });
};
