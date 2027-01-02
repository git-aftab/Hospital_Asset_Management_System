import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, AppBar, Box, Button, Card, CardContent,
  Checkbox, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Link, MenuItem, Paper, Stack, Switch,
  Tab, Tabs, TextField, Toolbar, Typography,
} from '@mui/material';
import { api, API_BASE, ApiRequestError } from '../api';
import { offlineDb, type ScanResult } from '../offline';
import { QrCamera } from './QrCamera';

type Role = 'ADMIN' | 'ENGINEER' | 'NURSE';
interface User { id: string; orgId: string; name: string; hospitalName: string; role: Role; department?: string }
interface HospitalRegistration {
  name: string;
  registrationNumber: string;
  registrationAuthority: string;
  hospitalType: string;
  yearEstablished: number | null;
  numberOfBeds: number | null;
  officialEmail: string;
  contactNumber: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
}
interface LocationRecord { _id: string; building: string; department: string; location?: string; floor?: string; room?: string }
interface AssetRecord {
  _id: string;
  id?: string;
  assetCode: string;
  name: string;
  category?: string;
  manufacturer?: string;
  model?: string;
  serial?: string;
  purchaseDate?: string;
  purchaseCost?: number;
  accessories?: string;
  warrantyEnd?: string;
  amcVendor?: string;
  amcStart?: string;
  amcEnd?: string;
  warrantyStatus?: 'ACTIVE_WARRANTY' | 'EXPIRED_WARRANTY' | 'NO_WARRANTY';
  amcStatus?: 'ACTIVE_AMC' | 'EXPIRED_AMC' | 'NO_AMC';
  status: string;
  riskClass: string;
  safetyState?: string;
  locationId?: LocationRecord | string;
}
const assetImportFieldOptions = [
  { key: 'name', label: 'Asset / equipment name', required: true },
  { key: 'building', label: 'Building', required: true },
  { key: 'department', label: 'Department', required: true },
  { key: 'location', label: 'Location', required: true },
  { key: 'assetCode', label: 'Unique asset identification (blank generates one)' },
  { key: 'category', label: 'Equipment category', required: true },
  { key: 'manufacturer', label: 'Manufacturer name' },
  { key: 'model', label: 'Model' },
  { key: 'serial', label: 'Serial number' },
  { key: 'purchaseDate', label: 'Date of purchase' },
  { key: 'purchaseCost', label: 'Purchase cost' },
  { key: 'riskClass', label: 'Risk class: LIFE_SUPPORT, HIGH, MEDIUM, LOW', required: true },
  { key: 'accessories', label: 'Included accessories' },
  { key: 'warrantyEnd', label: 'Warranty end date' },
  { key: 'amcVendor', label: 'AMC service provider' },
  { key: 'amcStart', label: 'AMC start date' },
  { key: 'amcEnd', label: 'AMC expiry date' },
];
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
const getLocationLabel = (location: Pick<LocationRecord, 'location' | 'floor' | 'room'>) =>
  location.location || [location.floor, location.room ? `Room ${location.room}` : ''].filter(Boolean).join(' - ') || 'Location not set';
const displayRef = (value?: { name?: string; assetCode?: string; _id?: string; id?: string } | string | null) => {
  if (!value) return 'Unassigned';
  return typeof value === 'string' ? value : value.name ?? value.assetCode ?? value._id ?? value.id ?? '—';
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [view, setView] = useState<'dashboard' | 'scan' | 'work' | 'assets' | 'addedAssets' | 'departmentAssets' | 'manageUsers' | 'profile' | 'guide'>('scan');
  const [scanTarget, setScanTarget] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgId, setOrgId] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    api<{ user: User }>('/auth/me').then((data) => {
      setUser(data.user);
      setView(data.user.role === 'NURSE' ? 'scan' : 'dashboard');
    }).catch(() => setUser(null)).finally(() => setSessionLoading(false));
  }, []);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError('');
    try {
      const data = await api<{ user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password, ...(orgId ? { orgId } : {}) }) });
      setUser(data.user);
      setView(data.user.role === 'NURSE' ? 'scan' : 'dashboard');
    } catch (error) { setLoginError(error instanceof Error ? error.message : 'Sign in failed'); }
  };
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    queryClient.clear();
  };

  if (sessionLoading) return <Container sx={{ py: 8 }}><Typography>Loading HEMS…</Typography></Container>;
  if (!user && authMode === 'register') return <Container maxWidth="md" sx={{ py: { xs: 2, sm: 5 } }}>
    <RegistrationWizard onCompleted={(createdUser) => { setUser(createdUser); setView('dashboard'); }} onBackToLogin={() => setAuthMode('login')} />
  </Container>;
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
          <Button onClick={() => setAuthMode('register')}>Register a hospital</Button>
        </Stack>
      </Box>
    </Paper>
  </Container>;

  return <>
    <AppBar position="sticky" color="primary" elevation={1}>
      <Toolbar sx={{ gap: 1, flexWrap: 'wrap' }}>
      <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>{user.hospitalName}</Typography>
        {user.role !== 'NURSE' && <Button color="inherit" onClick={() => setView('dashboard')}>Home</Button>}
        {user.role === 'NURSE' && <><Button color="inherit" onClick={() => setView('scan')}>Scan / Report</Button><Button color="inherit" onClick={() => setView('departmentAssets')}>Department assets</Button><Button color="inherit" onClick={() => setView('work')}>Work orders</Button></>}
        {user.role === 'ADMIN' && <><Button color="inherit" onClick={() => setView('assets')}>Asset registration</Button><Button color="inherit" onClick={() => setView('addedAssets')}>Added assets</Button></>}
        {user.role !== 'NURSE' && <Button color="inherit" onClick={() => setView('work')}>Work orders</Button>}
        {user.role === 'ADMIN' && <Button color="inherit" onClick={() => setView('manageUsers')}>Manage Users</Button>}
        <Button color="inherit" onClick={() => setView('profile')}>Profile</Button>
        <Button color="inherit" onClick={logout}>Sign out</Button>
      </Toolbar>
    </AppBar>
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 2, sm: 4 } }}>
      {view === 'dashboard' && user.role === 'ADMIN' ? <AdminDashboard user={user} onNavigate={setView} />
        : view === 'dashboard' && user.role === 'ENGINEER' ? <EngineerDashboard user={user} onNavigate={setView} />
        : view === 'scan' || view === 'dashboard' ? <ScanPanel user={user} initialCode={scanTarget} />
        : view === 'assets' && user.role === 'ADMIN' ? <AssetRegister user={user} onViewAdded={() => setView('addedAssets')} />
          : view === 'addedAssets' && user.role === 'ADMIN' ? <AddedAssets user={user} onRegister={() => setView('assets')} onScan={(id) => { setScanTarget(id); setView('scan'); }} />
            : view === 'departmentAssets' && user.role === 'NURSE' ? <AddedAssets user={user} onScan={(id) => { setScanTarget(id); setView('scan'); }} />
            : view === 'manageUsers' && user.role === 'ADMIN' ? <ManageUsers user={user} />
          : view === 'work' ? <WorkBoard user={user} />
            : view === 'profile' ? <ProfilePage user={user} onGuide={() => setView('guide')} />
              : <UserGuide onBack={() => setView('profile')} />}
    </Container>
  </>;
}

interface DashboardMetricsAdmin {
  totalAssets: number;
  availableAssets: number;
  maintenanceAssets: number;
  unsafeAssets: number;
  openWorkOrders: number;
  overdueWorkOrders: number;
  awaitingVerification: number;
  teamMembers: number;
}

interface DashboardMetricsEngineer {
  assigned: number;
  acknowledged: number;
  inProgress: number;
  overdue: number;
  waitingVerification: number;
}

function AdminDashboard({ user, onNavigate }: { user: User; onNavigate: (view: 'dashboard' | 'scan' | 'work' | 'assets' | 'addedAssets' | 'departmentAssets' | 'manageUsers' | 'profile' | 'guide') => void }) {
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', user.orgId, user.role],
    queryFn: () => api<{ metrics: DashboardMetricsAdmin; assets: AssetRecord[]; workOrders: WorkOrder[] }>('/dashboard'),
    staleTime: 30_000,
  });
  const dashboard = dashboardQuery.data;
  const firstName = user.name.trim().split(/\s+/)[0] || 'there';
  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());

  return <Stack spacing={{ xs: 2, sm: 3 }}>
    <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" gap={2}>
      <Box>
        <Typography variant="h4" fontWeight={750}>Good day, {firstName}</Typography>
        <Typography color="text.secondary">Hospital operations overview · {dateLabel}</Typography>
      </Box>
      <Stack direction="row" spacing={1}>
        <Button variant="outlined" onClick={() => void dashboardQuery.refetch()}>Refresh</Button>
        <Button variant="contained" onClick={() => onNavigate('assets')}>Add equipment</Button>
      </Stack>
    </Stack>

    {dashboardQuery.isLoading && <Typography color="text.secondary">Loading your hospital overview…</Typography>}
    {dashboardQuery.error && <Alert severity="error">{dashboardQuery.error.message}</Alert>}
    {dashboard && <>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, gap: 1.5 }}>
        <DashboardMetric label="Equipment" value={dashboard.metrics.totalAssets} detail="Registered assets" tint="#e9f2f8" />
        <DashboardMetric label="Available" value={dashboard.metrics.availableAssets} detail="Ready for use" tint="#e9f6ef" />
        <DashboardMetric label="In maintenance" value={dashboard.metrics.maintenanceAssets} detail="Under repair" tint="#fff3df" />
        <DashboardMetric label="Safety hold" value={dashboard.metrics.unsafeAssets} detail="Do not use" tint="#fdecec" accent="#b42318" />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.35fr) minmax(280px, .8fr)' }, gap: 2 }}>
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
            <Box><Typography variant="h6" fontWeight={700}>Equipment inventory</Typography><Typography variant="body2" color="text.secondary">Recently added to your hospital</Typography></Box>
            <Button onClick={() => onNavigate('assets')}>View all</Button>
          </Stack>
          {dashboard.assets.length === 0 ? <DashboardEmpty title="No equipment registered yet" detail="Add the first asset to start tracking hospital equipment." action="Add equipment" onClick={() => onNavigate('assets')} /> : <Stack divider={<Divider />}>
            {dashboard.assets.map((asset) => {
              const location = typeof asset.locationId === 'object' ? asset.locationId : undefined;
              return <Stack key={asset._id} direction="row" alignItems="center" spacing={1.5} sx={{ py: 1.5 }}>
                <Box sx={{ width: 42, height: 42, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 2, bgcolor: '#e9f2f8', color: 'primary.main', fontWeight: 700 }}>EQ</Box>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography fontWeight={650} noWrap>{asset.name}</Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>{asset.assetCode} · {location ? `${location.building} · ${getLocationLabel(location)}` : 'Location not set'}</Typography>
                </Box>
                <Chip size="small" label={asset.status === 'MAINTENANCE' ? 'Maintenance' : asset.status === 'RETIRED' ? 'Retired' : asset.safetyState && asset.safetyState !== 'SAFE' ? 'Safety hold' : 'Active'} color={asset.status === 'MAINTENANCE' ? 'warning' : asset.status === 'RETIRED' ? 'default' : asset.safetyState && asset.safetyState !== 'SAFE' ? 'error' : 'success'} variant="outlined" />
              </Stack>;
            })}
          </Stack>}
        </Paper>

        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3 }}>
            <Typography variant="h6" fontWeight={700} gutterBottom>Work queue</Typography>
            <Stack spacing={1}>
              <DashboardCount label="Open work orders" value={dashboard.metrics.openWorkOrders} />
              <DashboardCount label="Past SLA" value={dashboard.metrics.overdueWorkOrders} tone={dashboard.metrics.overdueWorkOrders ? 'error' : 'default'} />
              <DashboardCount label="Awaiting ward verification" value={dashboard.metrics.awaitingVerification} />
            </Stack>
            <Button fullWidth variant="contained" sx={{ mt: 2 }} onClick={() => onNavigate('work')}>Review work orders</Button>
          </Paper>
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3 }}>
            <Typography variant="h6" fontWeight={700}>Your team</Typography>
            <Typography color="text.secondary" sx={{ mt: .5 }}>{dashboard.metrics.teamMembers} account{dashboard.metrics.teamMembers === 1 ? '' : 's'} in this hospital</Typography>
            <Button sx={{ mt: 1, px: 0 }} onClick={() => onNavigate('work')}>Manage users and assignments</Button>
          </Paper>
        </Stack>
      </Box>
    </>}
  </Stack>;
}

function EngineerDashboard({ user, onNavigate }: { user: User; onNavigate: (view: 'dashboard' | 'scan' | 'work' | 'assets' | 'addedAssets' | 'departmentAssets' | 'manageUsers' | 'profile' | 'guide') => void }) {
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', user.orgId, user.role, user.id],
    queryFn: () => api<{ metrics: DashboardMetricsEngineer; workOrders: WorkOrder[] }>('/dashboard'),
    staleTime: 15_000,
  });
  const dashboard = dashboardQuery.data;
  const firstName = user.name.trim().split(/\s+/)[0] || 'there';
  return <Stack spacing={{ xs: 2, sm: 3 }}>
    <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" gap={2}>
      <Box>
        <Typography variant="h4" fontWeight={750}>Repair desk, {firstName}</Typography>
        <Typography color="text.secondary">Your assigned equipment work and response deadlines.</Typography>
      </Box>
      <Stack direction="row" spacing={1}>
        <Button variant="outlined" onClick={() => void dashboardQuery.refetch()}>Refresh</Button>
        <Button variant="contained" onClick={() => onNavigate('work')}>Open work queue</Button>
      </Stack>
    </Stack>
    {dashboardQuery.isLoading && <Typography color="text.secondary">Loading your repair queue…</Typography>}
    {dashboardQuery.error && <Alert severity="error">{dashboardQuery.error.message}</Alert>}
    {dashboard && <>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, gap: 1.5 }}>
        <DashboardMetric label="Assigned" value={dashboard.metrics.assigned + dashboard.metrics.acknowledged + dashboard.metrics.inProgress + dashboard.metrics.waitingVerification} detail="Tickets in your queue" tint="#e9f2f8" />
        <DashboardMetric label="In progress" value={dashboard.metrics.inProgress} detail="Repair underway" tint="#e9f6ef" />
        <DashboardMetric label="SLA overdue" value={dashboard.metrics.overdue} detail="Needs attention" tint="#fdecec" accent="#b42318" />
        <DashboardMetric label="Ready for check" value={dashboard.metrics.waitingVerification} detail="Repair completed" tint="#fff3df" />
      </Box>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
          <Box><Typography variant="h6" fontWeight={700}>Assigned work</Typography><Typography variant="body2" color="text.secondary">Start with the ticket that needs attention first.</Typography></Box>
          <Button onClick={() => onNavigate('work')}>View queue</Button>
        </Stack>
        {dashboard.workOrders.length === 0 ? <DashboardEmpty title="Your queue is clear" detail="Newly assigned repair tickets will appear here." /> : <Stack divider={<Divider />}>
          {dashboard.workOrders.map((order) => {
            const overdue = order.status !== 'CLOSED' && new Date(order.slaDueAt).getTime() < Date.now();
            return <Stack key={order._id} direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} spacing={1.5} sx={{ py: 1.75 }}>
              <Box sx={{ width: 42, height: 42, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 2, bgcolor: overdue ? '#fdecec' : '#e9f2f8', color: overdue ? 'error.main' : 'primary.main', fontWeight: 700 }}>WO</Box>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                  <Typography fontWeight={700}>{displayRef(order.assetId)}</Typography>
                  <Chip size="small" label={order.status.replaceAll('_', ' ')} color={overdue ? 'error' : order.status === 'IN_PROGRESS' ? 'primary' : order.status === 'REPAIR_COMPLETE' ? 'success' : 'default'} />
                  <Chip size="small" variant="outlined" label={`${order.urgency} priority`} />
                </Stack>
                <Typography variant="body2" sx={{ mt: .4 }}>{order.fault}</Typography>
                <Typography variant="caption" color={overdue ? 'error.main' : 'text.secondary'}>Due {new Date(order.slaDueAt).toLocaleString()}{overdue ? ' · SLA overdue' : ''}</Typography>
              </Box>
              <Button variant={order.status === 'IN_PROGRESS' ? 'contained' : 'outlined'} onClick={() => onNavigate('work')}>{order.status === 'IN_PROGRESS' ? 'Continue repair' : order.status === 'REPAIR_COMPLETE' ? 'Review ticket' : 'Open ticket'}</Button>
            </Stack>;
          })}
        </Stack>}
      </Paper>
    </>}
  </Stack>;
}

function DashboardMetric({ label, value, detail, tint, accent }: { label: string; value: number; detail: string; tint: string; accent?: string }) {
  return <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 3, bgcolor: tint, borderColor: 'transparent', minWidth: 0 }}>
    <Typography variant="body2" color="text.secondary" noWrap>{label}</Typography>
    <Typography variant="h4" fontWeight={750} sx={{ color: accent ?? 'text.primary', lineHeight: 1.2, mt: .5 }}>{value}</Typography>
    <Typography variant="caption" color="text.secondary">{detail}</Typography>
  </Paper>;
}

function DashboardCount({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'error' | 'default' }) {
  return <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ py: .5 }}>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Typography fontWeight={700} color={tone === 'error' ? 'error.main' : 'text.primary'}>{value}</Typography>
  </Stack>;
}

function DashboardEmpty({ title, detail, action, onClick }: { title: string; detail: string; action?: string; onClick?: () => void }) {
  return <Stack alignItems="flex-start" spacing={.5} sx={{ py: 2 }}>
    <Typography fontWeight={650}>{title}</Typography>
    <Typography variant="body2" color="text.secondary">{detail}</Typography>
    {action && onClick && <Button sx={{ px: 0 }} onClick={onClick}>{action}</Button>}
  </Stack>;
}

const emptyHospitalRegistration: HospitalRegistration = {
  name: '',
  registrationNumber: '',
  registrationAuthority: '',
  hospitalType: '',
  yearEstablished: null,
  numberOfBeds: null,
  officialEmail: '',
  contactNumber: '',
  address: '',
  city: '',
  state: '',
  pinCode: '',
};
const registrationStorageKey = 'hems_pending_registration_token';

function RegistrationWizard({ onCompleted, onBackToLogin }: { onCompleted: (user: User) => void; onBackToLogin: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [hospital, setHospital] = useState<HospitalRegistration>(emptyHospitalRegistration);
  const [token, setToken] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [now, setNow] = useState(Date.now());
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const savedToken = localStorage.getItem(registrationStorageKey);
    if (!savedToken) return;
    api<{ hospitalDetails: HospitalRegistration; expiresAt: string }>('/auth/register/resume', {
      method: 'POST',
      body: JSON.stringify({ token: savedToken }),
    }).then((data) => {
      setHospital({ ...emptyHospitalRegistration, ...data.hospitalDetails });
      setToken(savedToken);
      setExpiresAt(data.expiresAt);
      setStep(2);
    }).catch((error: unknown) => {
      const text = error instanceof Error ? error.message : 'Could not resume registration.';
      if (text.toLowerCase().includes('expired')) localStorage.removeItem(registrationStorageKey);
      setMessage(text);
    });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remainingMs = expiresAt ? Math.max(0, new Date(expiresAt).getTime() - now) : 0;
  const remainingMinutes = Math.ceil(remainingMs / 60_000);
  useEffect(() => {
    if (step !== 2 || !expiresAt || remainingMs > 0) return;
    localStorage.removeItem(registrationStorageKey);
    setToken('');
    setExpiresAt('');
    setStep(1);
    setMessage('Your registration expired after 10 minutes. Please enter the hospital details again.');
  }, [expiresAt, remainingMs, step]);

  const startRegistration = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      const data = await api<{ token: string; expiresAt: string }>('/auth/register/start', {
        method: 'POST',
        body: JSON.stringify(hospital),
      });
      localStorage.setItem(registrationStorageKey, data.token);
      setToken(data.token);
      setExpiresAt(data.expiresAt);
      setStep(2);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save hospital details'); }
    finally { setBusy(false); }
  };

  const completeRegistration = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      const data = await api<{ user: User }>('/auth/register/complete', {
        method: 'POST',
        body: JSON.stringify({ token, adminName, adminEmail, adminPassword }),
      });
      localStorage.removeItem(registrationStorageKey);
      onCompleted(data.user);
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Could not complete hospital registration';
      setMessage(text);
      if (text.toLowerCase().includes('expired')) {
        localStorage.removeItem(registrationStorageKey);
        setToken(''); setExpiresAt(''); setStep(1);
      }
    } finally { setBusy(false); }
  };

  return <Paper elevation={2} sx={{ p: { xs: 2, sm: 4 } }}>
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h4" fontWeight={700}>Register your hospital</Typography>
        <Typography color="text.secondary">Step {step} of 2 · Hospital details, then first administrator</Typography>
      </Box>
      {message && <Alert severity={message.toLowerCase().includes('expired') ? 'warning' : 'error'}>{message}</Alert>}
      {step === 1 ? <Box component="form" onSubmit={startRegistration}>
        <Stack spacing={2}>
          <Typography variant="h6">Hospital information</Typography>
          <TextField label="Hospital name" required inputProps={{ maxLength: 160 }} value={hospital.name} onChange={(e) => setHospital({ ...hospital, name: e.target.value })} />
          <TextField label="Hospital registration number" required inputProps={{ maxLength: 100 }} value={hospital.registrationNumber} onChange={(e) => setHospital({ ...hospital, registrationNumber: e.target.value })} />
          <TextField label="Registration authority" required inputProps={{ maxLength: 120 }} value={hospital.registrationAuthority} onChange={(e) => setHospital({ ...hospital, registrationAuthority: e.target.value })} />
          <TextField label="Hospital type" required placeholder="Multi-speciality, speciality, clinic, etc." inputProps={{ maxLength: 100 }} value={hospital.hospitalType} onChange={(e) => setHospital({ ...hospital, hospitalType: e.target.value })} />
          <TextField label="Year established (optional)" type="number" inputProps={{ min: 1800, max: new Date().getFullYear() }} value={hospital.yearEstablished ?? ''} onChange={(e) => setHospital({ ...hospital, yearEstablished: e.target.value ? Number(e.target.value) : null })} />
          <TextField label="Number of beds (optional)" type="number" inputProps={{ min: 0 }} value={hospital.numberOfBeds ?? ''} onChange={(e) => setHospital({ ...hospital, numberOfBeds: e.target.value ? Number(e.target.value) : null })} />
          <Divider />
          <Typography variant="h6">Contact and address details</Typography>
          <TextField label="Official email" type="email" required value={hospital.officialEmail} onChange={(e) => setHospital({ ...hospital, officialEmail: e.target.value })} />
          <TextField label="Contact number" type="tel" required inputProps={{ minLength: 7, maxLength: 30 }} value={hospital.contactNumber} onChange={(e) => setHospital({ ...hospital, contactNumber: e.target.value })} />
          <TextField label="Address" required multiline minRows={2} inputProps={{ maxLength: 300 }} value={hospital.address} onChange={(e) => setHospital({ ...hospital, address: e.target.value })} />
          <TextField label="City" required value={hospital.city} onChange={(e) => setHospital({ ...hospital, city: e.target.value })} />
          <TextField label="State" required value={hospital.state} onChange={(e) => setHospital({ ...hospital, state: e.target.value })} />
          <TextField label="PIN code" required inputProps={{ maxLength: 20 }} value={hospital.pinCode} onChange={(e) => setHospital({ ...hospital, pinCode: e.target.value })} />
          <Alert severity="info">Details are collected as entered. They are not verified. You have 10 minutes to complete the administrator step after continuing.</Alert>
          <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving…' : 'Continue to administrator'}</Button>
        </Stack>
      </Box> : <Box component="form" onSubmit={completeRegistration}>
        <Stack spacing={2}>
          <Typography variant="h6">First administrator</Typography>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography fontWeight={600}>{hospital.name}</Typography>
            <Typography variant="body2" color="text.secondary">{hospital.city}, {hospital.state} · {hospital.officialEmail}</Typography>
          </Paper>
          <Alert severity={remainingMinutes <= 2 ? 'warning' : 'info'}>Complete within {remainingMinutes} minute{remainingMinutes === 1 ? '' : 's'} or this registration will expire.</Alert>
          <TextField label="Administrator name" required autoComplete="name" inputProps={{ maxLength: 120 }} value={adminName} onChange={(e) => setAdminName(e.target.value)} />
          <TextField label="Administrator email" type="email" required autoComplete="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} />
          <TextField label="Password (12 or more characters)" type="password" required autoComplete="new-password" inputProps={{ minLength: 12, maxLength: 128 }} value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
          <Button type="submit" variant="contained" disabled={busy || remainingMs <= 0}>{busy ? 'Creating hospital…' : 'Create hospital and administrator'}</Button>
        </Stack>
      </Box>}
      <Button onClick={onBackToLogin} sx={{ alignSelf: 'flex-start' }}>Back to sign in</Button>
    </Stack>
  </Paper>;
}

function ProfilePage({ user, onGuide }: { user: User; onGuide: () => void }) {
  const rows = [
    ['Name', user.name],
    ['Hospital', user.hospitalName],
    ['Role', user.role],
    ...(user.role === 'NURSE' ? [['Department', user.department || 'Not assigned']] : []),
    ['Organisation ID', user.orgId],
  ];
  return <Stack spacing={2}>
    <Typography variant="h4" fontWeight={700}>Profile</Typography>
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack divider={<Divider />}>
        {rows.map(([label, value]) => <Box key={label} sx={{ py: 1.5 }}>
          <Typography variant="caption" color="text.secondary">{label}</Typography>
          <Typography sx={{ overflowWrap: 'anywhere' }}>{value}</Typography>
        </Box>)}
      </Stack>
    </Paper>
    <Button variant="outlined" onClick={onGuide} sx={{ alignSelf: 'flex-start' }}>Open user guide</Button>
  </Stack>;
}

function UserGuide({ onBack }: { onBack: () => void }) {
  return <Stack spacing={2}>
    <Box><Button onClick={onBack}>Back to profile</Button><Typography variant="h4" fontWeight={700}>User guide</Typography><Typography color="text.secondary">Quick steps for the current HEMS workflows.</Typography></Box>
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        <Box><Typography variant="h6">Sign in and roles</Typography><Typography>Sign in with the email and password provided by your administrator. Admins manage assets, locations, users, and assignments. Nurses scan equipment and report faults. Engineers acknowledge assigned tickets, perform repairs, and attach evidence.</Typography></Box>
        <Divider />
        <Box><Typography variant="h6">Register assets</Typography><Typography>Open Assets. Add the hospital location first, then register the asset with its name, optional code/model/serial, location, and risk class. Use Import XLSX for a batch or Export XLSX for a workbook based on current records.</Typography></Box>
        <Divider />
        <Box><Typography variant="h6">Scan and report a breakdown</Typography><Typography>Open Scan / Report, scan the QR label or enter the asset ID. Check the safe-to-use banner. Nurses can describe the fault, select urgency, and submit a report. Quarantined equipment shows a red Do Not Use warning.</Typography></Box>
        <Divider />
        <Box><Typography variant="h6">Work orders</Typography><Typography>Admins assign open tickets to an engineer. The assigned engineer acknowledges and starts the repair, records diagnosis, parts, labour, and a passing safety/performance check, then completes the repair. The reporting nurse verifies the repair to close the ticket. SLA overdue tickets are shown on the work board.</Typography></Box>
        <Divider />
        <Box><Typography variant="h6">Upload repair evidence</Typography><Typography>Assigned engineers and admins can attach a JPEG, PNG, WebP photo, or PDF service report to an open ticket. Evidence is available from that work order.</Typography></Box>
      </Stack>
    </Paper>
  </Stack>;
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
  const [faultPhoto, setFaultPhoto] = useState<File | null>(null);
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
    if (fault.trim().length < 3) { setFaultMessage('Describe the fault in at least 3 characters.'); return; }
    if (fault.trim().length > 2000) { setFaultMessage('Fault description must be 2,000 characters or fewer.'); return; }
    if (faultPhoto && !['image/jpeg', 'image/png', 'image/webp'].includes(faultPhoto.type)) { setFaultMessage('Choose a JPEG, PNG, or WebP photo.'); return; }
    if (faultPhoto && faultPhoto.size > 10 * 1024 * 1024) { setFaultMessage('Photo must be 10 MB or smaller.'); return; }
    try {
      const form = new FormData();
      form.append('fault', fault.trim()); form.append('urgency', urgency);
      if (faultPhoto) form.append('file', faultPhoto);
      const response = await fetch(`${API_BASE}/assets/${scan.asset.id}/faults`, { method: 'POST', credentials: 'include', body: form });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error?.message ?? 'Could not report fault');
      setFault('');
      setFaultPhoto(null);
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
            <Box><Typography variant="h5" fontWeight={700}>{scan.asset.name}</Typography><Typography color="text.secondary">Asset code: {scan.asset.assetCode} · Serial: {scan.asset.serial || '—'}</Typography><Typography>Location: {scan.asset.locationId ? `${scan.asset.locationId.building} · ${getLocationLabel(scan.asset.locationId)}` : 'Unassigned'}</Typography></Box>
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
            {user.role === 'NURSE' && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
              <Button component="label" variant="outlined">Take photo<input hidden type="file" accept="image/*" capture="environment" onChange={(e) => setFaultPhoto(e.target.files?.[0] ?? null)} /></Button>
              <Button component="label" variant="outlined">Choose from gallery<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFaultPhoto(e.target.files?.[0] ?? null)} /></Button>
              {faultPhoto && <><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{faultPhoto.name}</Typography><Button size="small" onClick={() => setFaultPhoto(null)}>Remove photo</Button></>}
            </Stack>}
            {faultMessage && <Alert severity="error">{faultMessage}</Alert>}
            <Button variant="contained" color="secondary" type="submit" disabled={user.role !== 'NURSE'}>{user.role === 'NURSE' ? 'Submit fault report' : 'Fault reports require a nurse account'}</Button>
          </Stack>
        </Box>
      </Paper>
    </>}
  </Stack>;
}

function AssetRegister({ user, onViewAdded }: { user: User; onViewAdded: () => void }) {
  const queryClient = useQueryClient();
  const [assetMessage, setAssetMessage] = useState('');
  const [importMessage, setImportMessage] = useState('');
  const [pendingImport, setPendingImport] = useState<{ file: File; count: number } | null>(null);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importColumns, setImportColumns] = useState(assetImportFieldOptions.map(({ key }) => key));
  const [assetErrors, setAssetErrors] = useState<Record<string, string>>({});
  const [assetForm, setAssetForm] = useState({ name: '', category: '', model: '', serial: '', assetCode: '', building: '', department: '', location: '', riskClass: 'MEDIUM' });
  const saveAsset = async (event: FormEvent) => {
    event.preventDefault(); setAssetMessage(''); setAssetErrors({});
    const limits: Record<string, number> = { name: 160, category: 120, assetCode: 80, model: 120, serial: 120, building: 120, department: 120, location: 160 };
    const required: Array<keyof typeof assetForm> = ['name', 'category', 'building', 'department', 'location'];
    const errors: Record<string, string> = {};
    for (const field of required) if (!assetForm[field].trim()) errors[field] = 'This field is required.';
    for (const [field, max] of Object.entries(limits)) {
      const value = assetForm[field as keyof typeof assetForm].trim();
      if (value.length > max) errors[field] = `Use ${max} characters or fewer (currently ${value.length}).`;
    }
    if (Object.keys(errors).length) {
      setAssetErrors(errors);
      setAssetMessage('Please fix the highlighted fields. No request was sent.');
      console.warn('[HEMS form] Asset registration validation failed', errors);
      return;
    }
    try {
      const payload = { ...assetForm, ...(assetForm.assetCode.trim() ? { assetCode: assetForm.assetCode.trim() } : { assetCode: undefined }) };
      await api('/assets', { method: 'POST', body: JSON.stringify(payload) });
      setAssetMessage('Asset registered.');
      setAssetForm({ name: '', category: '', model: '', serial: '', assetCode: '', building: '', department: '', location: '', riskClass: 'MEDIUM' });
      await queryClient.invalidateQueries({ queryKey: ['assets', user.orgId] });
    } catch (error) {
      if (error instanceof ApiRequestError && error.details.length) {
        const backendErrors = Object.fromEntries(error.details.map((item) => [item.field.replace(/^body\./, ''), item.message]));
        setAssetErrors(backendErrors);
        setAssetMessage(`${error.message}: ${error.details.map((item) => `${item.field.replace(/^body\./, '')}: ${item.message}`).join(' · ')}`);
      } else setAssetMessage(error instanceof Error ? error.message : 'Could not save asset');
    }
  };
  const previewImport = async (file?: File) => {
    if (!file) return;
    setImportMessage(''); setImportBusy(true);
    const form = new FormData(); form.append('file', file); form.append('columns', importColumns.join(','));
    try {
      const response = await fetch(`${API_BASE}/assets/import/preview`, { method: 'POST', credentials: 'include', body: form });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? 'Could not read workbook');
      setPendingImport({ file, count: payload.data.count });
    } catch (error) { setImportMessage(error instanceof Error ? error.message : 'Could not read workbook'); }
    finally { setImportBusy(false); }
  };
  const confirmImport = async () => {
    if (!pendingImport) return;
    setImportBusy(true);
    const form = new FormData(); form.append('file', pendingImport.file); form.append('columns', importColumns.join(','));
    try {
      const response = await fetch(`${API_BASE}/assets/import`, { method: 'POST', credentials: 'include', body: form });
      const payload = await response.json();
      if (!response.ok && !payload.data) throw new Error(payload.error?.message ?? 'Could not import workbook');
      const created = Number(payload.data.created ?? 0);
      setPendingImport(null); setImportedCount(created);
      const errors = payload.data.errors as Array<{ row: number; message: string }>;
      setImportMessage(errors.length ? `${errors.length} row(s) could not be added.` : '');
      await queryClient.invalidateQueries({ queryKey: ['assets', user.orgId] });
    } catch (error) { setImportMessage(error instanceof Error ? error.message : 'Could not import workbook'); }
    finally { setImportBusy(false); }
  };
  const downloadTemplate = async () => {
    const response = await fetch(`${API_BASE}/assets/import/template?columns=${encodeURIComponent(importColumns.join(','))}`, { credentials: 'include' });
    if (!response.ok) { setImportMessage('Could not download the selected template.'); return; }
    const link = document.createElement('a'); link.href = URL.createObjectURL(await response.blob()); link.download = 'hems-assets-template.xlsx'; link.click(); URL.revokeObjectURL(link.href);
  };
  return <Stack spacing={2.5}>
    <Box><Typography variant="h4" fontWeight={700}>Asset registration</Typography><Typography color="text.secondary">Register equipment with its building, department and room or floor.</Typography></Box>
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}><Box component="form" onSubmit={saveAsset}><Stack spacing={1.5}>
      <Typography variant="h6" fontWeight={700}>Asset details and location</Typography>
      <TextField label="Asset name" required value={assetForm.name} error={!!assetErrors.name} helperText={assetErrors.name} onChange={(e) => { setAssetForm({ ...assetForm, name: e.target.value }); setAssetErrors((current) => ({ ...current, name: '' })); }} />
      <TextField label="Category" required placeholder="X-Ray, Monitor, Ventilator…" value={assetForm.category} error={!!assetErrors.category} helperText={assetErrors.category} onChange={(e) => { setAssetForm({ ...assetForm, category: e.target.value }); setAssetErrors((current) => ({ ...current, category: '' })); }} />
      <TextField label="Asset code (optional)" value={assetForm.assetCode} error={!!assetErrors.assetCode} helperText={assetErrors.assetCode} onChange={(e) => setAssetForm({ ...assetForm, assetCode: e.target.value })} />
      <TextField label="Model" value={assetForm.model} error={!!assetErrors.model} helperText={assetErrors.model} onChange={(e) => setAssetForm({ ...assetForm, model: e.target.value })} />
      <TextField label="Serial number" value={assetForm.serial} error={!!assetErrors.serial} helperText={assetErrors.serial} onChange={(e) => setAssetForm({ ...assetForm, serial: e.target.value })} />
      <TextField label="Building" required placeholder="Hospital Block 1" value={assetForm.building} error={!!assetErrors.building} helperText={assetErrors.building} onChange={(e) => setAssetForm({ ...assetForm, building: e.target.value })} />
      <TextField label="Department" required placeholder="Orthology" value={assetForm.department} error={!!assetErrors.department} helperText={assetErrors.department} onChange={(e) => setAssetForm({ ...assetForm, department: e.target.value })} />
      <TextField label="Location" required placeholder="Room, Floor" value={assetForm.location} error={!!assetErrors.location} helperText={assetErrors.location} onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })} />
      <TextField select label="Risk class" value={assetForm.riskClass} onChange={(e) => setAssetForm({ ...assetForm, riskClass: e.target.value })}>{['LIFE_SUPPORT', 'HIGH', 'MEDIUM', 'LOW'].map((risk) => <MenuItem key={risk} value={risk}>{risk.replace('_', ' ')}</MenuItem>)}</TextField>
      {assetMessage && <Alert severity={assetMessage === 'Asset registered.' ? 'success' : 'error'}>{assetMessage}</Alert>}
      <Button type="submit" variant="contained">Register asset</Button>
    </Stack></Box></Paper>
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}><Stack spacing={1.5}>
      <Typography variant="h6" fontWeight={700}>Import assets from Excel</Typography>
      <Typography variant="body2">Required columns: name, building, department, location, category and riskClass.</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <Button component="label" variant="outlined" disabled={importBusy}>Choose XLSX file<input hidden type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { void previewImport(event.target.files?.[0]); event.target.value = ''; }} /></Button>
        <Button variant="outlined" onClick={() => void downloadTemplate()}>Download selected template</Button>
        <Button variant="outlined" onClick={async () => { const response = await fetch(`${API_BASE}/assets/export.xlsx`, { credentials: 'include' }); if (response.ok) { const link = document.createElement('a'); link.href = URL.createObjectURL(await response.blob()); link.download = 'hems-assets.xlsx'; link.click(); URL.revokeObjectURL(link.href); } }}>Export XLSX</Button>
      </Stack>
      <Accordion variant="outlined"><AccordionSummary expandIcon={<span aria-hidden="true">▾</span>}><Typography>Choose import columns</Typography></AccordionSummary><AccordionDetails><Stack spacing={1}>
        {assetImportFieldOptions.map((field) => <FormControlLabel key={field.key} control={<Checkbox checked={importColumns.includes(field.key)} disabled={field.required} onChange={(event) => setImportColumns((current) => event.target.checked ? [...current, field.key] : current.filter((column) => column !== field.key))} />} label={`${field.key}${field.required ? ' (required)' : ''}`} />)}
        <Typography variant="caption">Template headers: {importColumns.join(' | ')}</Typography>
      </Stack></AccordionDetails></Accordion>
      {importMessage && <Alert severity="error">{importMessage}</Alert>}
    </Stack></Paper>
    <Dialog open={!!pendingImport} onClose={() => !importBusy && setPendingImport(null)}><DialogTitle>Import {pendingImport?.count ?? 0} assets?</DialogTitle><DialogContent>Confirm to add all {pendingImport?.count ?? 0} asset rows from this workbook to the database.</DialogContent><DialogActions><Button aria-label="Cancel import" onClick={() => setPendingImport(null)}>✕</Button><Button variant="contained" disabled={importBusy || !pendingImport?.count} onClick={() => void confirmImport()}>Add all imported assets</Button></DialogActions></Dialog>
    <Dialog open={importedCount !== null} onClose={() => setImportedCount(null)}><DialogTitle>Added all {importedCount ?? 0} assets</DialogTitle><DialogContent>Your imported assets are now in the asset list.</DialogContent><DialogActions><Button onClick={() => setImportedCount(null)}>Close</Button><Button variant="contained" onClick={() => { setImportedCount(null); onViewAdded(); }}>View</Button></DialogActions></Dialog>
  </Stack>;
}

function AddedAssets({ user, onRegister, onScan }: { user: User; onRegister?: () => void; onScan: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const query = useQuery({ queryKey: ['assets', user.orgId, search], queryFn: () => api<{ assets: AssetRecord[] }>(`/assets?page=1&limit=100${search ? `&q=${encodeURIComponent(search)}` : ''}`) });
  const listedAssets = query.data?.assets ?? [];
  return <Stack spacing={2}><Stack direction="row" justifyContent="space-between" alignItems="center"><Box><Typography variant="h4" fontWeight={700}>{user.role === 'NURSE' ? 'Department assets' : 'Added assets'}</Typography>{user.role === 'NURSE' && <Typography color="text.secondary">Assets assigned to {user.department || 'your department'}.</Typography>}</Box>{onRegister && <Button variant="contained" onClick={onRegister}>Register assets</Button>}</Stack><TextField label="Search assets" placeholder="Name, code, model or serial" value={search} onChange={(event) => setSearch(event.target.value)} />{query.error && <Alert severity="error">{query.error.message}</Alert>}{query.isLoading ? <Typography>Loading assets…</Typography> : listedAssets.length ? listedAssets.map((asset) => <Card key={asset._id} variant="outlined"><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} spacing={1.5}><Box sx={{ flexGrow: 1 }}><Typography variant="h6" fontWeight={700}>{asset.name}</Typography><Typography color="text.secondary">{asset.assetCode} · {asset.category || 'Category not set'} · {asset.model || 'Model not set'} · {asset.serial || 'Serial not set'}</Typography>{typeof asset.locationId === 'object' && asset.locationId && <Typography variant="body2">{asset.locationId.building} · {asset.locationId.department} · {getLocationLabel(asset.locationId)}</Typography>}</Box><Button onClick={() => onScan(asset.id ?? asset._id)}>Scan</Button></Stack></CardContent></Card>) : <Alert severity="info">No assets found for {user.role === 'NURSE' ? `the ${user.department || 'unassigned'} department` : 'this search'}. For nurse access, the asset department and nurse department must match.</Alert>}</Stack>;
}

interface ManagedUser { _id: string; name: string; email: string; role: Role; department?: string }

function ManageUsers({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'ENGINEER' as Role, department: '' });
  const [message, setMessage] = useState('');
  const usersQuery = useQuery({ queryKey: ['users', user.orgId], queryFn: () => api<{ users: ManagedUser[] }>('/users') });
  const clearForm = () => { setEditing(null); setForm({ name: '', email: '', password: '', role: 'ENGINEER', department: '' }); setMessage(''); };
  const editUser = (candidate: ManagedUser) => {
    setEditing(candidate);
    setForm({ name: candidate.name, email: candidate.email, password: '', role: candidate.role, department: candidate.department ?? '' });
    setMessage('');
  };
  const saveUser = async (event: FormEvent) => {
    event.preventDefault(); setMessage('');
    if (form.role === 'NURSE' && !form.department.trim()) { setMessage('Department is required for nurses.'); return; }
    try {
      const payload = { name: form.name.trim(), email: form.email.trim(), role: form.role, department: form.role === 'NURSE' ? form.department.trim() : '', ...(form.password ? { password: form.password } : {}) };
      await api(editing ? `/users/${editing._id}` : '/users', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      setMessage(editing ? 'User updated.' : 'User added to this organisation.');
      setEditing(null); setForm({ name: '', email: '', password: '', role: 'ENGINEER', department: '' });
      await queryClient.invalidateQueries({ queryKey: ['users', user.orgId] });
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save user'); }
  };
  const removeUser = async (candidate: ManagedUser) => {
    if (!window.confirm(`Delete ${candidate.name} (${candidate.email})?`)) return;
    setMessage('');
    try {
      await api(`/users/${candidate._id}`, { method: 'DELETE' });
      if (editing?._id === candidate._id) clearForm();
      setMessage(`${candidate.name} was deleted.`);
      await queryClient.invalidateQueries({ queryKey: ['users', user.orgId] });
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not delete user'); }
  };
  return <Stack spacing={2.5}>
    <Box><Typography variant="h4" fontWeight={700}>Manage Users</Typography><Typography color="text.secondary">Add staff, update their account details and department, or remove accounts.</Typography></Box>
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}><Typography variant="h6" gutterBottom>{editing ? `Update ${editing.name}` : 'Add a user'}</Typography><Box component="form" onSubmit={saveUser}><Stack spacing={1.5}>
      <TextField label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <TextField label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <TextField label={editing ? 'New password (optional, 12+ characters)' : 'Temporary password (12+ characters)'} type="password" required={!editing} inputProps={{ minLength: 12 }} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      <TextField select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>{['ADMIN', 'ENGINEER', 'NURSE'].map((role) => <MenuItem key={role} value={role}>{role}</MenuItem>)}</TextField>
      {form.role === 'NURSE' && <TextField label="Department" required placeholder="Orthology" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />}
      {message && <Alert severity={message.includes('Could not') || message.includes('required') ? 'error' : 'success'}>{message}</Alert>}
      <Stack direction="row" spacing={1}><Button type="submit" variant="contained">{editing ? 'Save user' : 'Add user'}</Button>{editing && <Button onClick={clearForm}>Cancel edit</Button>}</Stack>
    </Stack></Box></Paper>
    <Box><Typography variant="h6" fontWeight={700} gutterBottom>Organisation users</Typography>{usersQuery.isLoading && <Typography>Loading users…</Typography>}{usersQuery.error && <Alert severity="error">{usersQuery.error.message}</Alert>}<Stack spacing={1}>{(usersQuery.data?.users ?? []).map((candidate) => <Card key={candidate._id} variant="outlined"><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}><Box sx={{ flexGrow: 1 }}><Typography fontWeight={700}>{candidate.name}</Typography><Typography variant="body2" color="text.secondary">{candidate.email} · {candidate.role}{candidate.department ? ` · ${candidate.department}` : ''}</Typography></Box><Button onClick={() => editUser(candidate)}>Edit</Button><Button color="error" disabled={candidate._id === user.id} onClick={() => void removeUser(candidate)}>Delete</Button></Stack></CardContent></Card>)}</Stack></Box>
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
  const [workTab, setWorkTab] = useState<'ongoing' | 'history'>('ongoing');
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
  const visibleOrders = orders.filter((order) => workTab === 'history' ? order.status === 'CLOSED' : order.status !== 'CLOSED');

  return <Stack spacing={2}>
    <Box><Typography variant="h4" fontWeight={700}>Work orders</Typography><Typography color="text.secondary">Breakdown queue, response SLA, repair and ward verification.</Typography></Box>
    {ordersQuery.isLoading && <Typography>Loading work orders…</Typography>}
    {ordersQuery.error && <Alert severity="error">{ordersQuery.error.message}</Alert>}
    {notificationsQuery.data?.notifications.map((notification) => <Alert key={notification._id} severity="warning">{notification.message}</Alert>)}
    <Tabs value={workTab} onChange={(_, value: 'ongoing' | 'history') => setWorkTab(value)}><Tab label="Ongoing work" value="ongoing" /><Tab label="History" value="history" /></Tabs>
    {!ordersQuery.isLoading && visibleOrders.length === 0 && <Paper variant="outlined" sx={{ p: 3 }}>{workTab === 'history' ? 'No completed work orders yet.' : 'No ongoing work orders.'}</Paper>}
    {visibleOrders.map((order) => {
      const reporterId = typeof order.reportedBy === 'string' ? order.reportedBy : order.reportedBy?._id ?? order.reportedBy?.id;
      const engineerId = typeof order.assignedTo === 'string' ? order.assignedTo : order.assignedTo?._id ?? order.assignedTo?.id;
      const late = order.status !== 'CLOSED' && new Date(order.slaDueAt).getTime() < Date.now();
      return <Card key={order._id} variant="outlined"><CardContent><Stack spacing={1.5}>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap"><Typography variant="h6" fontWeight={700}>{displayRef(order.assetId)}</Typography><Chip size="small" label={order.status} color={order.status === 'CLOSED' ? 'success' : late ? 'error' : 'default'} /><Chip size="small" label={`${order.urgency} priority`} variant="outlined" />{late && <Chip size="small" color="error" label="SLA overdue" />}</Stack>
        <Typography>{order.fault}</Typography>
        <Typography variant="body2" color="text.secondary">Reported by {displayRef(order.reportedBy)} · Assigned to {displayRef(order.assignedTo)} · SLA due {new Date(order.slaDueAt).toLocaleString()}</Typography>
        {order.attachments?.map((file) => <Button key={file.id ?? file._id} size="small" onClick={() => void downloadEvidence(order._id, file.id ?? file._id!, file.fileName)}>{file.fileName}</Button>)}
        {user.role === 'ENGINEER' && engineerId === user.id && order.status !== 'CLOSED' && <Stack direction="row" spacing={1} alignItems="center"><Button component="label" variant="outlined" size="small">Add service report<input hidden type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { void uploadEvidence(order._id, event.target.files?.[0]); event.target.value = ''; }} /></Button>{evidenceMessages[order._id] && <Typography variant="caption">{evidenceMessages[order._id]}</Typography>}</Stack>}
        {user.role === 'ADMIN' && order.status === 'OPEN' && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ maxWidth: 560 }}><TextField select size="medium" label="Select engineer" value={assignees[order._id] ?? ''} onChange={(e) => setAssignees((current) => ({ ...current, [order._id]: e.target.value }))} sx={{ minWidth: { xs: '100%', sm: 340 }, flex: 1 }}>{(usersQuery.data?.users ?? []).filter((candidate) => candidate.role === 'ENGINEER').map((engineer) => <MenuItem key={engineer._id} value={engineer._id}>{engineer.name} · {engineer.email}</MenuItem>)}</TextField><Button variant="contained" size="large" sx={{ minWidth: 132, minHeight: 56, fontWeight: 700 }} disabled={!assignees[order._id]} onClick={() => void doTransition(order._id, { action: 'assign', assignedTo: assignees[order._id] })}>Assign engineer</Button></Stack>}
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
