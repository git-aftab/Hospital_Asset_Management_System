import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, AppBar, Box, Button, Card, CardContent,
  Checkbox, Chip, Container, Divider, FormControlLabel, Link, MenuItem, Paper, Stack, Switch,
  TextField, Toolbar, Typography,
} from '@mui/material';
import { api, API_BASE } from '../api';
import { offlineDb, type ScanResult } from '../offline';
import { QrCamera } from './QrCamera';

type Role = 'ADMIN' | 'ENGINEER' | 'NURSE';
interface User { id: string; orgId: string; name: string; hospitalName: string; role: Role }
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
interface LocationRecord { _id: string; building: string; location?: string; floor?: string; room?: string }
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
  const [view, setView] = useState<'dashboard' | 'scan' | 'work' | 'assets' | 'profile' | 'guide'>('scan');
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
        <Button color="inherit" onClick={() => setView('dashboard')}>Home</Button>
        <Button color="inherit" onClick={() => setView('scan')}>Scan / Report</Button>
        <Button color="inherit" onClick={() => setView('assets')}>Assets</Button>
        <Button color="inherit" onClick={() => setView('work')}>Work orders</Button>
        <Button color="inherit" onClick={() => setView('profile')}>Profile</Button>
        <Button color="inherit" onClick={logout}>Sign out</Button>
      </Toolbar>
    </AppBar>
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 2, sm: 4 } }}>
      {view === 'dashboard' && user.role === 'ADMIN' ? <AdminDashboard user={user} onNavigate={setView} />
        : view === 'dashboard' && user.role === 'ENGINEER' ? <EngineerDashboard user={user} onNavigate={setView} />
        : view === 'scan' || view === 'dashboard' ? <ScanPanel user={user} initialCode={scanTarget} />
        : view === 'assets' ? <AssetRegister user={user} onScan={(id) => { setScanTarget(id); setView('scan'); }} />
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

function AdminDashboard({ user, onNavigate }: { user: User; onNavigate: (view: 'dashboard' | 'scan' | 'work' | 'assets' | 'profile' | 'guide') => void }) {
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

function EngineerDashboard({ user, onNavigate }: { user: User; onNavigate: (view: 'dashboard' | 'scan' | 'work' | 'assets' | 'profile' | 'guide') => void }) {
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
  const [importColumns, setImportColumns] = useState(assetImportFieldOptions.map(({ key }) => key));
  const [locationMessage, setLocationMessage] = useState('');
  const [assetForm, setAssetForm] = useState({ name: '', category: '', model: '', serial: '', assetCode: '', locationId: '', riskClass: 'MEDIUM' });
  const [locationForm, setLocationForm] = useState({ building: '', location: '' });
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
      category: asset?.category ?? '',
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
    const payload = { name: assetForm.name, category: assetForm.category, model: assetForm.model, serial: assetForm.serial, locationId: assetForm.locationId, riskClass: assetForm.riskClass, ...(assetForm.assetCode && !editing ? { assetCode: assetForm.assetCode } : {}) };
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
      setLocationForm({ building: '', location: '' });
      setLocationMessage('Location added.');
      await queryClient.invalidateQueries({ queryKey: ['locations', user.orgId] });
    } catch (error) { setLocationMessage(error instanceof Error ? error.message : 'Could not add location'); }
  };
  const downloadImportTemplate = async () => {
    setImportMessage('');
    try {
      const columns = encodeURIComponent(importColumns.join(','));
      const response = await fetch(`${API_BASE}/assets/import/template?columns=${columns}`, { credentials: 'include' });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error?.message ?? 'Could not download the import template');
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await response.blob());
      link.download = 'hems-assets-template.xlsx';
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      setImportMessage(`Could not download template: ${error instanceof Error ? error.message : 'Request failed'}`);
    }
  };
  const importWorkbook = async (file?: File) => {
    if (!file) return;
    setImportMessage('');
    const form = new FormData();
    form.append('file', file);
    form.append('columns', importColumns.join(','));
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
    <Box>
      <Typography variant="h4" fontWeight={700}>Asset register</Typography>
      <Typography color="text.secondary">Manage equipment records, locations, risk and QR access.</Typography>
      {user.role === 'ADMIN' && <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
        <Button component="label" variant="outlined">Import XLSX<input hidden type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { void importWorkbook(event.target.files?.[0]); event.target.value = ''; }} /></Button>
        <Button variant="outlined" onClick={() => void downloadImportTemplate()}>Download selected template</Button>
        <Button variant="outlined" onClick={() => void exportWorkbook()}>Export XLSX</Button>
      </Stack>}
      {user.role === 'ADMIN' && <Accordion variant="outlined" sx={{ mt: 1 }}>
        <AccordionSummary expandIcon={<span aria-hidden="true">▾</span>}><Typography>Choose columns for your XLSX import</Typography></AccordionSummary>
        <AccordionDetails>
          <Stack spacing={1.5}>
            <Typography>Select the fields you want in your spreadsheet. <code>name</code>, <code>building</code>, <code>location</code>, <code>category</code>, and <code>riskClass</code> are required; asset codes are generated when the column is blank.</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} flexWrap="wrap" columnGap={2}>
              {assetImportFieldOptions.map((field) => <FormControlLabel
                key={field.key}
                control={<Checkbox
                  checked={importColumns.includes(field.key)}
                  disabled={field.required}
                  onChange={(event) => setImportColumns((current) => event.target.checked
                    ? [...current, field.key]
                    : current.filter((column) => column !== field.key))}
                />}
                label={<Typography variant="body2"><code>{field.key}</code> · {field.label}{field.required ? ' (required)' : ''}</Typography>}
              />)}
            </Stack>
            <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'action.hover' }}>
              <Typography variant="caption" color="text.secondary">Selected row 1 headers</Typography>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{importColumns.join(' | ')}</Typography>
            </Paper>
            <Alert severity="info">Download the selected template, fill in rows below its header row, and upload it. Keep the headers unchanged. <code>location</code> can contain any hospital label, such as ICU or 2nd Floor - Room 205. HEMS matches it within the selected building or creates it when it does not exist. Warranty status is derived from <code>warrantyEnd</code>; AMC status is derived from <code>amcStart</code> and <code>amcEnd</code>. Do not add manual status columns. Maximum: 1,000 asset rows.</Alert>
            <Button variant="contained" onClick={() => void downloadImportTemplate()}>Download selected XLSX template</Button>
          </Stack>
        </AccordionDetails>
      </Accordion>}
      {importMessage && <Alert sx={{ mt: 1 }} severity={importMessage.startsWith('Could not') ? 'error' : 'info'}>{importMessage}</Alert>}
    </Box>
    <TextField label="Search assets" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, code, model or serial" />
    {assetsQuery.isLoading && <Typography>Loading assets…</Typography>}
    {assetsQuery.error && <Alert severity="error">{assetsQuery.error.message}</Alert>}
    {assets.map((asset) => <Card key={asset._id} variant="outlined"><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
      <Box sx={{ flexGrow: 1 }}><Typography variant="h6" fontWeight={700}>{asset.name}</Typography><Typography color="text.secondary">{asset.assetCode} · {asset.category || 'Category not set'} · {asset.model || 'Model not set'} · {asset.serial || 'Serial not set'} · {asset.riskClass}</Typography><Typography variant="body2">{typeof asset.locationId === 'object' && asset.locationId ? `${asset.locationId.building} · ${getLocationLabel(asset.locationId)}` : 'Location not set'} · {asset.status}</Typography><Stack direction="row" gap={.75} flexWrap="wrap" sx={{ mt: 1 }}>{asset.warrantyStatus && <Chip size="small" label={asset.warrantyStatus.replace('_', ' ')} color={asset.warrantyStatus === 'ACTIVE_WARRANTY' ? 'success' : asset.warrantyStatus === 'EXPIRED_WARRANTY' ? 'error' : 'default'} variant="outlined" />}{asset.amcStatus && <Chip size="small" label={asset.amcStatus.replace('_', ' ')} color={asset.amcStatus === 'ACTIVE_AMC' ? 'success' : asset.amcStatus === 'EXPIRED_AMC' ? 'error' : 'default'} variant="outlined" />}</Stack></Box>
      <Button onClick={() => onScan(asset.id ?? asset._id)}>Scan</Button>
      {user.role === 'ADMIN' && <Button onClick={() => selectAsset(asset)}>Edit</Button>}
    </Stack></CardContent></Card>)}
    {user.role === 'ADMIN' && <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="h6" fontWeight={700} gutterBottom>{editing ? `Edit ${editing.assetCode}` : 'Register an asset'}</Typography>
      <Box component="form" onSubmit={saveAsset}><Stack spacing={1.5}>
        <TextField label="Asset name" required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} />
        <TextField label="Category" required placeholder="X-Ray, Monitor, Ventilator…" value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })} />
        {!editing && <TextField label="Asset code (optional)" value={assetForm.assetCode} onChange={(e) => setAssetForm({ ...assetForm, assetCode: e.target.value })} />}
        <TextField label="Model" value={assetForm.model} onChange={(e) => setAssetForm({ ...assetForm, model: e.target.value })} />
        <TextField label="Serial number" value={assetForm.serial} onChange={(e) => setAssetForm({ ...assetForm, serial: e.target.value })} />
        <TextField select label="Location" required value={assetForm.locationId} onChange={(e) => setAssetForm({ ...assetForm, locationId: e.target.value })}>
          {locations.map((location) => <MenuItem key={location._id} value={location._id}>{location.building} · {getLocationLabel(location)}</MenuItem>)}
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
        <TextField label="Location" required placeholder="2nd Floor - Room 205, ICU, Emergency Department" value={locationForm.location} onChange={(e) => setLocationForm({ ...locationForm, location: e.target.value })} />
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
