import { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Express 4 does not catch rejected promises returned by async route handlers.
 * Wrap every async route handler with `asyncHandler` so rejections flow cleanly
 * into Express error middleware instead of crashing Node.js with
 * `UnhandledPromiseRejection`.
 */
export function asyncHandler<Req extends Request = Request>(
  fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown> | unknown
): RequestHandler {
  return (req, res, next) => {
    try {
      Promise.resolve(fn(req as Req, res, next)).catch(next);
    } catch (err) {
      next(err);
    }
  };
}
