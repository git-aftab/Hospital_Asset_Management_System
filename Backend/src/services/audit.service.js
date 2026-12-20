import { AuditLog } from '../models/audit-log.js';
export const writeAudit = (data, session) =>
  AuditLog.create([data], { session }).then(([entry]) => entry);
