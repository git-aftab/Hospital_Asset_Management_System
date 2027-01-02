import { AuditLog } from '../models/audit-log.js';

export const writeAudit = (data, session = undefined) =>
  AuditLog.create([data], { session }).then(([entry]) => entry);
