import Dexie, { type Table } from 'dexie';

export interface CachedScan {
  id: string;
  result: ScanResult;
  updatedAt: number;
}
export interface PendingScan {
  id?: number;
  assetId: string;
  scannedAt: number;
}
export interface ScanResult {
  asset: {
    id: string;
    name: string;
    assetCode: string;
    serial?: string;
    status: string;
    safetyState: string;
    locationId?: { building: string; location?: string; floor?: string; room?: string };
  };
  safety: { doNotUse: boolean; message: string };
  openWorkOrders: Array<{ _id: string; fault: string; status: string; slaDueAt?: string }>;
}

class HemsOfflineDatabase extends Dexie {
  scans!: Table<CachedScan, string>;
  pendingScans!: Table<PendingScan, number>;
  constructor() {
    super('hems-offline');
    this.version(1).stores({ scans: 'id, updatedAt', pendingScans: '++id, assetId, scannedAt' });
  }
}
export const offlineDb = new HemsOfflineDatabase();
