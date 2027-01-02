import { ApiError } from '../utils/api-error.js';

export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        field: [issue.path[0], ...issue.path.slice(1)].filter(Boolean).join('.'),
        message: issue.message,
      }));
      return next(new ApiError(400, 'Please correct the highlighted fields and try again', 'VALIDATION_ERROR', issues));
    }
    req.validated = result.data;
    next();
  };
}
