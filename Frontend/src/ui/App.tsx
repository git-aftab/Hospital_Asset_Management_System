import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, AppBar, Box, Button, Card, CardContent, Chip, Container, Divider, FormControlLabel,
  Link, MenuItem, Paper, Stack, Switch, TextField, Toolbar, Typography,
} from '@mui/material';
import { api, API_BASE } from '../api';
import { offlineDb, type ScanResult } from '../offline';
import { QrCamera } from './QrCamera';

type Role = 'ADMIN' | 'ENGINEER' | 'NURSE';
interface User { id: string; orgId: string; name?: string; email?: string; role: Role }
interface LocationRecord { _id: string; building: string; floor: string; room: string }
interface AssetRecord {
  _id: string;
  id?: string;
  assetCode: string;
  name: string;
  model?: string;
  serial?: string;
  status: string;
  riskClass: string;
  locationId?: LocationRecord | string;
}
interface WorkOrder {
  _id: string;
  fault: string;
  urgency: string;
  status: string;
  slaDueAt: string;
  reportedAt: string;
  reportedBy: { _id?: string; id?: string; name?: string } | string;
  assignedTo?: { _id?: string; id?: string; name?: string } | string | null;
  assetId: { _id?: string; id?: string; name?: string; assetCode?: string } | string;
  attachments?: Array<{ id?: string; _id?: string; fileName: string; contentType: string; uploadedAt: string }>;
}

const getId = (value: string) => value.trim().match(/[a-f\d]{24}$/i)?.[0] ?? '';
const displayRef = (value?: { name?: string; assetCode?: string; _id?: string; id?: string } | string | null) => {
  if (!value) return 'Unassigned';
  return typeof value === 'string' ? value : value.name ?? value.assetCode ?? value._id ?? value.id ?? '—';
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [view, setView] = useState<'scan' | 'work' | 'assets'>('scan');
  const [scanTarget, setScanTarget] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgId, setOrgId] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    api<{ user: User }>('/auth/me').then((data) => setUser(data.user)).catch(() => setUser(null)).finally(() => setSessionLoading(false));
  }, []);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError('');
    try {
      const data = await api<{ user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password, ...(orgId ? { orgId } : {}) }) });
      setUser(data.user);
    } catch (error) { setLoginError(error instanceof Error ? error.message : 'Sign in failed'); }
  };
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    queryClient.clear();
  };

  if (sessionLoading) return <Container sx={{ py: 8 }}><Typography>Loading HEMS…</Typography></Container>;
  if (!user) return <Container maxWidth="sm" sx={{ py: { xs: 4, sm: 10 } }}>
    <Paper elevation={2} sx={{ p: { xs: 3, sm: 5 } }}>
      <Typography variant="h4" fontWeight={700} gutterBottom>HEMS</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>Hospital equipment service and safety</Typography>
      <Box component="form" onSubmit={login}>
        <Stack spacing={2}>
          <TextField label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <TextField label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <TextField label="Organisation ID (if prompted by your hospital)" value={orgId} onChange={(e) => setOrgId(e.target.value)} />
          {loginError && <Alert severity="error">{loginError}</Alert>}
          <Button type="submit" variant="contained" size="large">Sign in</Button>
        </Stack>
      </Box>
    </Paper>
  </Container>;

  return <>
    <AppBar position="sticky" color="primary" elevation={1}>
      <Toolbar sx={{ gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>HEMS</Typography>
        <Button color="inherit" onClick={() => setView('scan')}>Scan / Report</Button>
        <Button color="inherit" onClick={() => setView('assets')}>Assets</Button>
        <Button color="inherit" onClick={() => setView('work')}>Work orders</Button>
        <Chip size="small" label={`${user.name ?? user.email ?? 'User'} · ${user.role}`} sx={{ color: 'white', bgcolor: 'rgba(255,255,255,.14)' }} />
        <Button color="inherit" onClick={logout}>Sign out</Button>
      </Toolbar>
    </AppBar>
    <Container component="main" maxWidth="md" sx={{ py: { xs: 2, sm: 4 } }}>
      {view === 'scan' ? <ScanPanel user={user} initialCode={scanTarget} /> : view === 'assets' ? <AssetRegister user={user} onScan={(id) => { setScanTarget(id); setView('scan'); }} /> : <WorkBoard user={user} />}
    </Container>
  </>;
}

function ScanPanel({ user, initialCode }: { user: User; initialCode: string }) {
  const [code, setCode] = useState('');
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fault, setFault] = useState('');
  const [urgency, setUrgency] = useState('NORMAL');
  const [faultMessage, setFaultMessage] = useState('');
  const [pendingCount, setPendingCount] = useState(0);

  const refreshPendingCount = useCallback(async () => setPendingCount(await offlineDb.pendingScans.count()), []);
  useEffect(() => { void refreshPendingCount(); }, [refreshPendingCount]);
  const lookUp = useCallback(async (rawCode: string) => {
    const id = getId(rawCode);
    setError(''); setNotice(''); setScan(null);
    if (!id) { setError('Enter a valid asset ID or scan a HEMS QR label.'); return; }
    setCode(rawCode);
    setBusy(true);
    try {
      if (!navigator.onLine) throw new Error('offline');
      const result = await api<ScanResult>(`/assets/${id}/scan`);
      await api(`/assets/${id}/scans`, { method: 'POST', body: JSON.stringify({ scannedAt: new Date().toISOString() }) });
      await offlineDb.scans.put({ id, result, updatedAt: Date.now() });
      await refreshPendingCount();
      setScan(result);
    } catch (lookupError) {
      const message = lookupError instanceof Error ? lookupError.message : '';
      if (navigator.onLine && message !== 'Failed to fetch' && message !== 'offline') {
        setError(message || 'Could not look up this asset.');
        return;
      }
      const cached = await offlineDb.scans.get(id);
      await offlineDb.pendingScans.add({ assetId: id, scannedAt: Date.now() });
      await refreshPendingCount();
      if (cached) { setScan(cached.result); setNotice('Offline scan: showing the last saved asset status. Verify safety when connected.'); }
      else setError(lookupError instanceof Error && lookupError.message !== 'offline' ? lookupError.message : 'No saved record is available offline. Scan again when connected.');
    } finally { setBusy(false); }
  }, [refreshPendingCount]);
  useEffect(() => {
    if (initialCode) void lookUp(initialCode);
  }, [initialCode, lookUp]);

  const syncScans = async () => {
    if (!navigator.onLine) { setNotice('Connect to the hospital network to sync queued scans.'); return; }
    const queued = await offlineDb.pendingScans.toArray();
    for (const item of queued) {
      try {
        const result = await api<ScanResult>(`/assets/${item.assetId}/scan`);
        await api(`/assets/${item.assetId}/scans`, { method: 'POST', body: JSON.stringify({ scannedAt: new Date(item.scannedAt).toISOString() }) });
        await offlineDb.scans.put({ id: item.assetId, result, updatedAt: Date.now() });
        await offlineDb.pendingScans.delete(item.id!);
      } catch { /* Keep the scan queued so it can be retried. */ }
    }
    await refreshPendingCount();
    setNotice('Queued scans synced when the server was reachable.');
  };

  const submitFault = async (event: FormEvent) => {
    event.preventDefault();
    if (!scan) return;
    setFaultMessage('');
    try {
      await api(`/assets/${scan.asset.id}/faults`, { method: 'POST', body: JSON.stringify({ fault, urgency }) });
      setFault('');
      await lookUp(scan.asset.id);
      setNotice('Fault reported. The asset has been marked do not use and Biomedical Engineering has been notified through its work queue.');
    } catch (submitError) { setFaultMessage(submitError instanceof Error ? submitError.message : 'Could not report fault'); }
  };

  return <Stack spacing={2.5}>
    <Box>
      <Typography variant="h4" fontWeight={700}>Scan equipment</Typography>
      <Typography color="text.secondary">Scan the QR label to check safe-to-use status or report a breakdown.</Typography>
    </Box>
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        {cameraOpen && <QrCamera onCode={(value) => { setCameraOpen(false); void lookUp(value); }} onClose={() => setCameraOpen(false)} />}
        {!cameraOpen && <>
          <Button variant="contained" size="large" onClick={() => setCameraOpen(true)}>Open QR scanner</Button>
          <TextField label="Asset ID or QR value" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Example: hems:asset:64b…" />
          <Button variant="outlined" onClick={() => void lookUp(code)} disabled={busy}>{busy ? 'Checking…' : 'Look up asset'}</Button>
        </>}
        {pendingCount > 0 && <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => void syncScans()}>Sync scans</Button>}>{pendingCount} scan{pendingCount === 1 ? '' : 's'} queued on this device.</Alert>}
        {notice && <Alert severity="info">{notice}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}
      </Stack>
    </Paper>
    {scan && <>
      <Card variant="outlined" sx={{ borderColor: scan.safety.doNotUse ? 'error.main' : 'success.main', borderWidth: 2 }}>
        <CardContent>
          <Stack spacing={2}>
            <Alert severity={scan.safety.doNotUse ? 'error' : 'success'}><Typography fontWeight={700}>{scan.safety.doNotUse ? 'DO NOT USE' : 'Safe to use'}</Typography>{scan.safety.message}</Alert>
            <Box><Typography variant="h5" fontWeight={700}>{scan.asset.name}</Typography><Typography color="text.secondary">Asset code: {scan.asset.assetCode} · Serial: {scan.asset.serial || '—'}</Typography><Typography>Location: {scan.asset.locationId ? `${scan.asset.locationId.building}, floor ${scan.asset.locationId.floor}, room ${scan.asset.locationId.room}` : 'Unassigned'}</Typography></Box>
            <Box>
              <Typography variant="h6">Open work</Typography>
              {scan.openWorkOrders.length ? scan.openWorkOrders.map((item) => <Typography key={item._id}>{item.status}: {item.fault}</Typography>) : <Typography color="text.secondary">No open tickets</Typography>}
            </Box>
            <Stack direction="row" spacing={1} className="print-actions">
              <Button variant="outlined" onClick={() => window.print()}>Print QR label</Button>
              <Link href={`${API_BASE}/assets/${scan.asset.id}/qr`} target="_blank" rel="noreferrer" underline="none" sx={{ display: 'inline-flex', alignItems: 'center' }}>Open QR image</Link>
            </Stack>
            <Box component="img" alt={`QR label for ${scan.asset.assetCode}`} src={`${API_BASE}/assets/${scan.asset.id}/qr`} crossOrigin="use-credentials" sx={{ width: 180, height: 180, objectFit: 'contain' }} />
          </Stack>
        </CardContent>
      </Card>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="h6" fontWeight={700} gutterBottom>Report a fault</Typography>
        <Box component="form" onSubmit={submitFault}>
          <Stack spacing={2}>
            <TextField label="Describe the fault" value={fault} onChange={(e) => setFault(e.target.value)} required multiline minRows={3} inputProps={{ maxLength: 2000 }} />
            <TextField select label="Urgency" value={urgency} onChange={(e) => setUrgency(e.target.value)}>
              {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}
            </TextField>
            {faultMessage && <Alert severity="error">{faultMessage}</Alert>}
            <Button variant="contained" color="secondary" type="submit" disabled={user.role !== 'NURSE'}>{user.role === 'NURSE' ? 'Submit fault report' : 'Fault reports require a nurse account'}</Button>
          </Stack>
        </Box>
      </Paper>
    </>}
  </Stack>;
}

function AssetRegister({ user, onScan }: { user: User; onScan: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<AssetRecord | null>(null);
  const [assetMessage, setAssetMessage] = useState('');
  const [importMessage, setImportMessage] = useState('');
  const [locationMessage, setLocationMessage] = useState('');
  const [assetForm, setAssetForm] = useState({ name: '', model: '', serial: '', assetCode: '', locationId: '', riskClass: 'MEDIUM' });
  const [locationForm, setLocationForm] = useState({ building: '', floor: '', room: '' });
  const assetsQuery = useQuery({
    queryKey: ['assets', user.orgId, search],
    queryFn: () => api<{ assets: AssetRecord[] }>(`/assets?page=1&limit=100${search ? `&q=${encodeURIComponent(search)}` : ''}`),
  });
  const locationsQuery = useQuery({ queryKey: ['locations', user.orgId], queryFn: () => api<{ locations: LocationRecord[] }>('/locations') });
  const assets = assetsQuery.data?.assets ?? [];
  const locations = locationsQuery.data?.locations ?? [];

  const selectAsset = (asset?: AssetRecord) => {
    setEditing(asset ?? null);
    setAssetForm({
      name: asset?.name ?? '',
      model: asset?.model ?? '',
      serial: asset?.serial ?? '',
      assetCode: asset?.assetCode ?? '',
      locationId: typeof asset?.locationId === 'string' ? asset.locationId : asset?.locationId?._id ?? '',
      riskClass: asset?.riskClass ?? 'MEDIUM',
    });
    setAssetMessage('');
  };
  const saveAsset = async (event: FormEvent) => {
    event.preventDefault();
    setAssetMessage('');
    const payload = { name: assetForm.name, model: assetForm.model, serial: assetForm.serial, locationId: assetForm.locationId, riskClass: assetForm.riskClass, ...(assetForm.assetCode && !editing ? { assetCode: assetForm.assetCode } : {}) };
    try {
      await api(editing ? `/assets/${editing._id}` : '/assets', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      setAssetMessage(editing ? 'Asset updated.' : 'Asset registered.');
      selectAsset();
      await queryClient.invalidateQueries({ queryKey: ['assets', user.orgId] });
    } catch (error) { setAssetMessage(error instanceof Error ? error.message : 'Could not save asset'); }
  };
  const saveLocation = async (event: FormEvent) => {
    event.preventDefault();
    setLocationMessage('');
    try {
      await api('/locations', { method: 'POST', body: JSON.stringify(locationForm) });
      setLocationForm({ building: '', floor: '', room: '' });
      setLocationMessage('Location added.');
      await queryClient.invalidateQueries({ queryKey: ['locations', user.orgId] });
    } catch (error) { setLocationMessage(error instanceof Error ? error.message : 'Could not add location'); }
  };
  const importWorkbook = async (file?: File) => {
    if (!file) return;
    setImportMessage('');
    const form = new FormData(); form.append('file', file);
    try {
      const response = await fetch(`${API_BASE}/assets/import`, { method: 'POST', credentials: 'include', body: form });
      const payload = await response.json();
      if (!response.ok && !payload.data) throw new Error(payload.error?.message ?? 'Could not import workbook');
      const rowErrors = payload.data.errors as Array<{ row: number; message: string }>;
      setImportMessage(`${payload.data.created} asset(s) imported.${rowErrors.length ? ` Row errors: ${rowErrors.map((item) => `${item.row}: ${item.message}`).join(' · ')}` : ''}`);
      await queryClient.invalidateQueries({ queryKey: ['assets', user.orgId] });
    } catch (error) { setImportMessage(error instanceof Error ? error.message : 'Could not import workbook'); }
  };
  const exportWorkbook = async () => {
    const response = await fetch(`${API_BASE}/assets/export.xlsx`, { credentials: 'include' });
    if (!response.ok) { setImportMessage('Could not export asset workbook.'); return; }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = 'hems-assets.xlsx'; link.click(); URL.revokeObjectURL(link.href);
  };

  return <Stack spacing={2.5}>
    <Box><Typography variant="h4" fontWeight={700}>Asset register</Typography><Typography color="text.secondary">Manage equipment records, locations, risk and QR access.</Typography>{user.role === 'ADMIN' && <Stack direction="row" spacing={1} sx={{ mt: 1 }}><Button component="label" variant="outlined">Import XLSX<input hidden type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { void importWorkbook(event.target.files?.[0]); event.target.value = ''; }} /></Button><Button variant="outlined" onClick={() => void exportWorkbook()}>Export XLSX</Button></Stack>}{importMessage && <Alert sx={{ mt: 1 }} severity={importMessage.startsWith('Could not') ? 'error' : 'info'}>{importMessage}</Alert>}</Box>
    <TextField label="Search assets" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, code, model or serial" />
    {assetsQuery.isLoading && <Typography>Loading assets…</Typography>}
    {assetsQuery.error && <Alert severity="error">{assetsQuery.error.message}</Alert>}
    {assets.map((asset) => <Card key={asset._id} variant="outlined"><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
      <Box sx={{ flexGrow: 1 }}><Typography variant="h6" fontWeight={700}>{asset.name}</Typography><Typography color="text.secondary">{asset.assetCode} · {asset.model || 'Model not set'} · {asset.serial || 'Serial not set'} · {asset.riskClass}</Typography><Typography variant="body2">{typeof asset.locationId === 'object' && asset.locationId ? `${asset.locationId.building} · floor ${asset.locationId.floor} · room ${asset.locationId.room}` : 'Location not set'} · {asset.status}</Typography></Box>
      <Button onClick={() => onScan(asset.id ?? asset._id)}>Scan</Button>
      {user.role === 'ADMIN' && <Button onClick={() => selectAsset(asset)}>Edit</Button>}
    </Stack></CardContent></Card>)}
    {user.role === 'ADMIN' && <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="h6" fontWeight={700} gutterBottom>{editing ? `Edit ${editing.assetCode}` : 'Register an asset'}</Typography>
      <Box component="form" onSubmit={saveAsset}><Stack spacing={1.5}>
        <TextField label="Asset name" required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} />
        {!editing && <TextField label="Asset code (optional)" value={assetForm.assetCode} onChange={(e) => setAssetForm({ ...assetForm, assetCode: e.target.value })} />}
        <TextField label="Model" value={assetForm.model} onChange={(e) => setAssetForm({ ...assetForm, model: e.target.value })} />
        <TextField label="Serial number" value={assetForm.serial} onChange={(e) => setAssetForm({ ...assetForm, serial: e.target.value })} />
        <TextField select label="Location" required value={assetForm.locationId} onChange={(e) => setAssetForm({ ...assetForm, locationId: e.target.value })}>
          {locations.map((location) => <MenuItem key={location._id} value={location._id}>{location.building} · {location.floor} · {location.room}</MenuItem>)}
        </TextField>
        <TextField select label="Risk class" value={assetForm.riskClass} onChange={(e) => setAssetForm({ ...assetForm, riskClass: e.target.value })}>
          {['LIFE_SUPPORT', 'HIGH', 'MEDIUM', 'LOW'].map((risk) => <MenuItem key={risk} value={risk}>{risk.replace('_', ' ')}</MenuItem>)}
        </TextField>
        {assetMessage && <Alert severity={assetMessage.includes('Could not') ? 'error' : 'success'}>{assetMessage}</Alert>}
        <Stack direction="row" spacing={1}><Button type="submit" variant="contained" disabled={!locations.length}>{editing ? 'Save changes' : 'Register asset'}</Button>{editing && <Button onClick={() => selectAsset()}>Cancel</Button>}</Stack>
      </Stack></Box>
    </Paper>}
    {user.role === 'ADMIN' && <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="h6" fontWeight={700} gutterBottom>Add a location</Typography>
      <Box component="form" onSubmit={saveLocation}><Stack spacing={1.5}>
        <TextField label="Building" required value={locationForm.building} onChange={(e) => setLocationForm({ ...locationForm, building: e.target.value })} />
        <TextField label="Floor" required value={locationForm.floor} onChange={(e) => setLocationForm({ ...locationForm, floor: e.target.value })} />
        <TextField label="Room" required value={locationForm.room} onChange={(e) => setLocationForm({ ...locationForm, room: e.target.value })} />
        {locationMessage && <Alert severity={locationMessage === 'Location added.' ? 'success' : 'error'}>{locationMessage}</Alert>}
        <Button type="submit" variant="outlined">Add location</Button>
      </Stack></Box>
    </Paper>}
  </Stack>;
}

function WorkBoard({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const [assignees, setAssignees] = useState<Record<string, string>>({});
  const [diagnoses, setDiagnoses] = useState<Record<string, string>>({});
  const [parts, setParts] = useState<Record<string, string>>({});
  const [labour, setLabour] = useState<Record<string, string>>({});
  const [safetyNotes, setSafetyNotes] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [evidenceMessages, setEvidenceMessages] = useState<Record<string, string>>({});
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '', role: 'ENGINEER' });
  const [staffMessage, setStaffMessage] = useState('');
  const ordersQuery = useQuery({ queryKey: ['work-orders', user.orgId], queryFn: () => api<{ workOrders: WorkOrder[] }>('/work-orders?page=1&limit=100') });
  const notificationsQuery = useQuery({ queryKey: ['notifications', user.orgId], queryFn: () => api<{ notifications: Array<{ _id: string; message: string }> }>('/notifications'), enabled: user.role === 'ADMIN' });
  const usersQuery = useQuery({ queryKey: ['users', user.orgId], queryFn: () => api<{ users: Array<{ _id: string; name: string; email: string; role: Role }> }>('/users'), enabled: user.role === 'ADMIN' });
  const transition = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api(`/work-orders/${id}/transitions`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['work-orders', user.orgId] }),
  });
  const orders = useMemo(() => ordersQuery.data?.workOrders ?? [], [ordersQuery.data]);
  const doTransition = async (id: string, body: Record<string, unknown>) => {
    setMessages((current) => ({ ...current, [id]: '' }));
    try { await transition.mutateAsync({ id, body }); }
    catch (error) { setMessages((current) => ({ ...current, [id]: error instanceof Error ? error.message : 'Transition failed' })); }
  };
  const uploadEvidence = async (orderId: string, file?: File) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const response = await fetch(`${API_BASE}/work-orders/${orderId}/evidence`, { method: 'POST', credentials: 'include', body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? 'Could not upload evidence');
      setEvidenceMessages((current) => ({ ...current, [orderId]: 'Evidence uploaded.' }));
      await queryClient.invalidateQueries({ queryKey: ['work-orders', user.orgId] });
    } catch (error) {
      setEvidenceMessages((current) => ({ ...current, [orderId]: error instanceof Error ? error.message : 'Could not upload evidence' }));
    }
  };
  const downloadEvidence = async (orderId: string, evidenceId: string, fileName: string) => {
    const response = await fetch(`${API_BASE}/work-orders/${orderId}/evidence/${evidenceId}`, { credentials: 'include' });
    if (!response.ok) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const createStaff = async (event: FormEvent) => {
    event.preventDefault(); setStaffMessage('');
    try {
      await api('/users', { method: 'POST', body: JSON.stringify(staffForm) });
      setStaffMessage('User added to this organisation.');
      setStaffForm({ name: '', email: '', password: '', role: 'ENGINEER' });
      await queryClient.invalidateQueries({ queryKey: ['users', user.orgId] });
    } catch (error) { setStaffMessage(error instanceof Error ? error.message : 'Could not create user'); }
  };

  return <Stack spacing={2}>
    <Box><Typography variant="h4" fontWeight={700}>Work orders</Typography><Typography color="text.secondary">Breakdown queue, response SLA, repair and ward verification.</Typography></Box>
    {ordersQuery.isLoading && <Typography>Loading work orders…</Typography>}
    {ordersQuery.error && <Alert severity="error">{ordersQuery.error.message}</Alert>}
    {notificationsQuery.data?.notifications.map((notification) => <Alert key={notification._id} severity="warning">{notification.message}</Alert>)}
    {user.role === 'ADMIN' && <Paper variant="outlined" sx={{ p: 2 }}><Typography variant="h6" gutterBottom>Add a user</Typography><Box component="form" onSubmit={createStaff}><Stack spacing={1.5}><TextField label="Name" required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} /><TextField label="Email" type="email" required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} /><TextField label="Temporary password (12+ characters)" type="password" required inputProps={{ minLength: 12 }} value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} /><TextField select label="Role" value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}>{['ADMIN', 'ENGINEER', 'NURSE'].map((role) => <MenuItem key={role} value={role}>{role}</MenuItem>)}</TextField>{staffMessage && <Alert severity={staffMessage.startsWith('Could not') ? 'error' : 'success'}>{staffMessage}</Alert>}<Button type="submit" variant="outlined">Add user</Button></Stack></Box></Paper>}
    {!ordersQuery.isLoading && orders.length === 0 && <Paper variant="outlined" sx={{ p: 3 }}>No work orders found.</Paper>}
    {orders.map((order) => {
      const reporterId = typeof order.reportedBy === 'string' ? order.reportedBy : order.reportedBy?._id ?? order.reportedBy?.id;
      const engineerId = typeof order.assignedTo === 'string' ? order.assignedTo : order.assignedTo?._id ?? order.assignedTo?.id;
      const late = order.status !== 'CLOSED' && new Date(order.slaDueAt).getTime() < Date.now();
      return <Card key={order._id} variant="outlined"><CardContent><Stack spacing={1.5}>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap"><Typography variant="h6" fontWeight={700}>{displayRef(order.assetId)}</Typography><Chip size="small" label={order.status} color={order.status === 'CLOSED' ? 'success' : late ? 'error' : 'default'} /><Chip size="small" label={`${order.urgency} priority`} variant="outlined" />{late && <Chip size="small" color="error" label="SLA overdue" />}</Stack>
        <Typography>{order.fault}</Typography>
        <Typography variant="body2" color="text.secondary">Reported by {displayRef(order.reportedBy)} · Assigned to {displayRef(order.assignedTo)} · SLA due {new Date(order.slaDueAt).toLocaleString()}</Typography>
        {order.attachments?.map((file) => <Button key={file.id ?? file._id} size="small" onClick={() => void downloadEvidence(order._id, file.id ?? file._id!, file.fileName)}>{file.fileName}</Button>)}
        {(user.role === 'ADMIN' || (user.role === 'ENGINEER' && engineerId === user.id)) && order.status !== 'CLOSED' && <Stack direction="row" spacing={1} alignItems="center"><Button component="label" variant="outlined" size="small">Add photo or service report<input hidden type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { void uploadEvidence(order._id, event.target.files?.[0]); event.target.value = ''; }} /></Button>{evidenceMessages[order._id] && <Typography variant="caption">{evidenceMessages[order._id]}</Typography>}</Stack>}
        {user.role === 'ADMIN' && order.status === 'OPEN' && <Stack direction="row" spacing={1}><TextField select size="small" label="Engineer" value={assignees[order._id] ?? ''} onChange={(e) => setAssignees((current) => ({ ...current, [order._id]: e.target.value }))}>{(usersQuery.data?.users ?? []).filter((candidate) => candidate.role === 'ENGINEER').map((engineer) => <MenuItem key={engineer._id} value={engineer._id}>{engineer.name} · {engineer.email}</MenuItem>)}</TextField><Button variant="contained" disabled={!assignees[order._id]} onClick={() => void doTransition(order._id, { action: 'assign', assignedTo: assignees[order._id] })}>Assign</Button></Stack>}
        {user.role === 'ENGINEER' && engineerId === user.id && order.status === 'ASSIGNED' && <Button variant="contained" onClick={() => void doTransition(order._id, { action: 'acknowledge' })}>Acknowledge ticket</Button>}
        {user.role === 'ENGINEER' && engineerId === user.id && ['ASSIGNED', 'ACKNOWLEDGED'].includes(order.status) && <Button variant="outlined" onClick={() => void doTransition(order._id, { action: 'start' })}>Start repair</Button>}
        {user.role === 'ENGINEER' && engineerId === user.id && order.status === 'IN_PROGRESS' && <Stack spacing={1}><TextField label="Diagnosis / work performed" value={diagnoses[order._id] ?? ''} onChange={(e) => setDiagnoses((current) => ({ ...current, [order._id]: e.target.value }))} multiline /><TextField label="Parts used (comma separated)" value={parts[order._id] ?? ''} onChange={(e) => setParts((current) => ({ ...current, [order._id]: e.target.value }))} /><TextField label="Labour minutes" type="number" value={labour[order._id] ?? ''} onChange={(e) => setLabour((current) => ({ ...current, [order._id]: e.target.value }))} /><TextField label="Safety/performance check notes" value={safetyNotes[order._id] ?? ''} onChange={(e) => setSafetyNotes((current) => ({ ...current, [order._id]: e.target.value }))} multiline /><FormControlLabel control={<Switch checked={checks[order._id] ?? false} onChange={(e) => setChecks((current) => ({ ...current, [order._id]: e.target.checked }))} />} label="Safety and performance check passed" /><Button variant="contained" disabled={!checks[order._id] || !diagnoses[order._id]?.trim()} onClick={() => void doTransition(order._id, { action: 'complete', diagnosis: diagnoses[order._id], safetyCheck: true, safetyNotes: safetyNotes[order._id] ?? '', partsUsed: (parts[order._id] ?? '').split(',').map((name) => name.trim()).filter(Boolean).map((name) => ({ name, quantity: 1 })), labourMinutes: Number(labour[order._id] ?? 0) })}>Complete repair</Button></Stack>}
        {user.role === 'NURSE' && reporterId === user.id && order.status === 'REPAIR_COMPLETE' && <Button variant="contained" color="success" onClick={() => void doTransition(order._id, { action: 'verify' })}>Verify and close</Button>}
        {messages[order._id] && <Alert severity="error">{messages[order._id]}</Alert>}
        <Divider />
        <Typography variant="caption" color="text.secondary">Reported {new Date(order.reportedAt).toLocaleString()}</Typography>
      </Stack></CardContent></Card>;
    })}
  </Stack>;
}
