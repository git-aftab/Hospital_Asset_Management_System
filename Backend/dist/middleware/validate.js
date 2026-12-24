import { ApiError } from '../utils/api-error.js';
export function validate(schema) {
    return (req, res, next) => {
        const result = schema.safeParse({
            body: req.body,
            params: req.params,
            query: req.query,
        });
        if (!result.success)
            return next(new ApiError(400, 'Request validation failed', 'VALIDATION_ERROR'));
        req.validated = result.data;
        next();
    };
}
