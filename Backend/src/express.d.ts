import type { Types } from 'mongoose';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; orgId: string | Types.ObjectId; role: string; department?: string };
      validated?: any;
    }
  }
}

export {};
