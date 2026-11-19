import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, FormControl, IconButton, InputLabel, Link, MenuItem, Select, Stack,
  TextField, Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Download as DownloadIcon,
  Edit as EditIcon,
  HealthAndSafety as EmergencyIcon,
  Sync as SyncIcon,
} from '@mui/icons-material';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import ResponsiveFormDialog from './ResponsiveFormDialog';
import { runWriteOnce } from '../utils/writeGate';

type PackCategory = 'contact' | 'insurance' | 'booking' | 'address' | 'document';
type SyncState = 'synced' | 'pending' | 'cached';

interface PackEntry {
  id: string;
  category: PackCategory;
  title: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  reference?: string;
  notes?: string;
  documentId?: string | null;
  createdBy: string;
  version?: number;
  conflict?: { previous?: Partial<PackEntry> } | null;
}

interface PackDocument {
  id: string;
  name?: string;
  url?: string;
  type?: string;
  deletedAt?: unknown;
}

interface Props {
  tripId: string;
  tripName: string;
  documents: PackDocument[];
}

interface FormState {
  category: PackCategory;
  title: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  reference: string;
  notes: string;
  documentId: string;
}

const emptyForm = (): FormState => ({ category: 'contact', title: '', contactName: '', phone: '', email: '', address: '', reference: '', notes: '', documentId: '' });
const categoryLabel: Record<PackCategory, string> = { contact: 'Emergency contact', insurance: 'Insurance', booking: 'Booking', address: 'Important address', document: 'Key document' };
const categoryOrder: PackCategory[] = ['contact', 'insurance', 'booking', 'address', 'document'];
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character] || character));

const EmergencyPackTab: React.FC<Props> = ({ tripId, tripName, documents }) => {
  const currentEmail = auth.currentUser?.email || '';
  const [entries, setEntries] = useState<PackEntry[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('synced');
  const [error, setError] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PackEntry | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const availableDocuments = useMemo(() => documents
    .filter((item) => item.type !== 'folder' && !item.deletedAt)
    .sort((a, b) => (a.name || '').localeCompare(b.name || '')), [documents]);

  useEffect(() => onSnapshot(
    collection(db, 'trips', tripId, 'emergencyPack'),
    { includeMetadataChanges: true },
    (snapshot) => {
      setEntries(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as PackEntry)));
      setSyncState(snapshot.metadata.hasPendingWrites ? 'pending' : snapshot.metadata.fromCache ? 'cached' : 'synced');
      setError('');
    },
    () => setError('Could not load the emergency pack.'),
  ), [tripId]);

  const grouped = useMemo(() => categoryOrder.map((category) => ({ category, entries: entries.filter((entry) => entry.category === category).sort((a, b) => a.title.localeCompare(b.title)) })).filter((group) => group.entries.length), [entries]);
  const documentFor = (entry: PackEntry) => availableDocuments.find((item) => item.id === entry.documentId);

  const openAdd = () => { setEditing(null); setForm(emptyForm()); setDialogOpen(true); };
  const openEdit = (entry: PackEntry) => {
    setEditing(entry);
    setForm({
      category: entry.category, title: entry.title, contactName: entry.contactName || '', phone: entry.phone || '',
      email: entry.email || '', address: entry.address || '', reference: entry.reference || '', notes: entry.notes || '', documentId: entry.documentId || '',
    });
    setDialogOpen(true);
  };

  const saveEntry = async () => {
    if (!form.title.trim()) { setError('Add a title for this emergency-pack item.'); return; }
    const data = {
      ...form,
      title: form.title.trim(), contactName: form.contactName.trim(), phone: form.phone.trim(), email: form.email.trim(),
      address: form.address.trim(), reference: form.reference.trim(), notes: form.notes.trim(), documentId: form.documentId || null,
      lastEditedBy: currentEmail, editToken: crypto.randomUUID(), updatedAt: serverTimestamp(), conflict: null,
    };
    try {
      const written = await runWriteOnce(`emergency-save:${tripId}:${editing?.id || form.title.trim()}`, async () => {
      if (editing) {
        await updateDoc(doc(db, 'trips', tripId, 'emergencyPack', editing.id), {
          ...data, baseVersion: editing.version || 1, version: (editing.version || 1) + 1,
        });
      } else {
        await addDoc(collection(db, 'trips', tripId, 'emergencyPack'), {
          ...data, createdBy: currentEmail, createdAt: serverTimestamp(), baseVersion: 0, version: 1,
        });
      }
      });
      if (written === undefined) return;
      setDialogOpen(false);
    } catch {
      setError('Could not save this item. It will retry automatically when possible.');
    }
  };

  const resolveConflict = async (entry: PackEntry, restorePrevious: boolean) => {
    const previous = entry.conflict?.previous;
    const restored = restorePrevious && previous ? {
      category: previous.category || entry.category,
      title: previous.title || entry.title,
      contactName: previous.contactName || '', phone: previous.phone || '', email: previous.email || '', address: previous.address || '',
      reference: previous.reference || '', notes: previous.notes || '', documentId: previous.documentId || null,
    } : {};
    try {
      await runWriteOnce(`emergency-conflict:${tripId}:${entry.id}`, () => updateDoc(doc(db, 'trips', tripId, 'emergencyPack', entry.id), {
        ...restored, conflict: null, baseVersion: entry.version || 1, version: (entry.version || 1) + 1,
        lastEditedBy: currentEmail, editToken: crypto.randomUUID(), updatedAt: serverTimestamp(),
      }));
    } catch {
      setError('Could not resolve this conflict.');
    }
  };

  const downloadPack = () => {
    const sections = grouped.map((group) => `<section><h2>${escapeHtml(categoryLabel[group.category])}</h2>${group.entries.map((entry) => {
      const linkedDocument = documentFor(entry);
      const rows = [
        entry.contactName && `<div><b>Contact:</b> ${escapeHtml(entry.contactName)}</div>`,
        entry.phone && `<div><b>Phone:</b> ${escapeHtml(entry.phone)}</div>`,
        entry.email && `<div><b>Email:</b> ${escapeHtml(entry.email)}</div>`,
        entry.address && `<div><b>Address:</b> ${escapeHtml(entry.address)}</div>`,
        entry.reference && `<div><b>Reference:</b> ${escapeHtml(entry.reference)}</div>`,
        entry.notes && `<div class="notes">${escapeHtml(entry.notes).replace(/\n/g, '<br>')}</div>`,
        linkedDocument && `<div><b>Document:</b> ${linkedDocument.url ? `<a href="${escapeHtml(linkedDocument.url)}">${escapeHtml(linkedDocument.name || 'Open document')}</a>` : escapeHtml(linkedDocument.name || 'Attached document')}</div>`,
      ].filter(Boolean).join('');
      return `<article><h3>${escapeHtml(entry.title)}</h3>${rows}</article>`;
    }).join('')}</section>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(tripName)} Emergency Pack</title><style>body{font-family:Arial,sans-serif;max-width:800px;margin:32px auto;padding:0 20px;color:#17202a}h1{color:#0f7db8}h2{border-bottom:2px solid #d9edf7;padding-bottom:6px}article{border:1px solid #dfe6e9;border-radius:10px;padding:14px;margin:10px 0}h3{margin:0 0 8px}.notes{margin-top:8px;white-space:normal}a{color:#0f7db8}@media print{body{margin:0}article{break-inside:avoid}}</style></head><body><h1>${escapeHtml(tripName)} — Emergency Pack</h1><p>Saved ${escapeHtml(new Date().toLocaleString())}. Keep this file available offline. Linked documents require internet access unless separately downloaded.</p>${sections || '<p>No emergency details added.</p>'}</body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${tripName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'trip'}-emergency-pack.html`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const syncChip = syncState === 'pending'
    ? <Chip icon={<SyncIcon />} color="warning" label="Pending sync" size="small" />
    : syncState === 'cached'
      ? <Chip label="Cached offline" size="small" />
      : <Chip color="success" label="Synced" size="small" />;

  return <Box>
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} gap={1.5} sx={{ mb: 2 }}>
      <Box><Typography variant="overline" color="primary" sx={{ fontWeight: 600 }}>Ready when needed</Typography><Typography variant="h5" sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><EmergencyIcon color="error" />Emergency Pack</Typography></Box>
      <Stack direction="row" flexWrap="wrap" gap={1}>{syncChip}<Button variant="outlined" startIcon={<DownloadIcon />} onClick={downloadPack}>Download pack</Button><Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>Add item</Button></Stack>
    </Stack>
    <Alert severity="info" sx={{ mb: 2 }}>Trip details stay available from Firestore’s local cache. Download this pack before travel for one offline file; download important document files separately.</Alert>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {entries.length === 0 && <Card><CardContent><Typography variant="h6">Your emergency pack is empty</Typography><Typography color="text.secondary">Add emergency contacts, insurance, bookings, addresses, and key trip documents.</Typography></CardContent></Card>}
    <Stack spacing={2}>{grouped.map((group) => <Card key={group.category} variant="outlined"><CardContent><Typography variant="h6" sx={{ mb: 1.5 }}>{categoryLabel[group.category]}</Typography><Stack spacing={1}>{group.entries.map((entry) => {
      const linkedDocument = documentFor(entry);
      return <Box key={entry.id} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1.5 }}><Stack direction="row" justifyContent="space-between" gap={1}><Box sx={{ minWidth: 0 }}><Typography sx={{ fontWeight: 600 }}>{entry.title}</Typography>{entry.contactName && <Typography variant="body2">{entry.contactName}</Typography>}<Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 0.75 }}>{entry.phone && <Link href={`tel:${entry.phone}`}>{entry.phone}</Link>}{entry.email && <Link href={`mailto:${entry.email}`}>{entry.email}</Link>}{entry.reference && <Chip size="small" variant="outlined" label={entry.reference} />}</Stack>{entry.address && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{entry.address}</Typography>}{entry.notes && <Typography variant="body2" sx={{ mt: 0.75, whiteSpace: 'pre-wrap' }}>{entry.notes}</Typography>}{linkedDocument && (linkedDocument.url ? <Link href={linkedDocument.url} target="_blank" rel="noopener noreferrer" sx={{ display: 'inline-block', mt: 0.75 }}>Open {linkedDocument.name || 'document'}</Link> : <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{linkedDocument.name || 'Attached document'}</Typography>)}</Box><Stack direction="row"><IconButton aria-label="Edit emergency item" onClick={() => openEdit(entry)}><EditIcon /></IconButton><IconButton color="error" aria-label="Delete emergency item" onClick={() => { if (window.confirm(`Delete “${entry.title}”?`)) void runWriteOnce(`emergency-delete:${tripId}:${entry.id}`, () => deleteDoc(doc(db, 'trips', tripId, 'emergencyPack', entry.id))); }}><DeleteIcon /></IconButton></Stack></Stack>{entry.conflict && <Alert severity="warning" sx={{ mt: 1 }} action={<Stack direction="row"><Button size="small" onClick={() => void resolveConflict(entry, true)}>Restore earlier</Button><Button size="small" onClick={() => void resolveConflict(entry, false)}>Keep current</Button></Stack>}>Another edit was saved while this item was offline.</Alert>}</Box>;
    })}</Stack></CardContent></Card>)}</Stack>

    <ResponsiveFormDialog open={dialogOpen} onClose={() => setDialogOpen(false)} title={editing ? 'Edit emergency item' : 'Add emergency item'} actions={<><Button onClick={() => setDialogOpen(false)}>Cancel</Button><Button variant="contained" onClick={() => void saveEntry()}>Save</Button></>}><Stack spacing={2}><FormControl fullWidth><InputLabel>Type</InputLabel><Select value={form.category} label="Type" onChange={(event) => setForm((current) => ({ ...current, category: event.target.value as PackCategory }))}>{categoryOrder.map((category) => <MenuItem key={category} value={category}>{categoryLabel[category]}</MenuItem>)}</Select></FormControl><TextField required label="Title" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} inputProps={{ maxLength: 140 }} /><TextField label="Contact or provider" value={form.contactName} onChange={(event) => setForm((current) => ({ ...current, contactName: event.target.value }))} /><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}><TextField fullWidth label="Phone" type="tel" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} /><TextField fullWidth label="Email" type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></Stack><TextField label="Address" value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} /><TextField label="Booking, policy or reference number" value={form.reference} onChange={(event) => setForm((current) => ({ ...current, reference: event.target.value }))} /><FormControl fullWidth><InputLabel>Key trip document</InputLabel><Select value={form.documentId} label="Key trip document" onChange={(event) => setForm((current) => ({ ...current, documentId: event.target.value }))}><MenuItem value="">None</MenuItem>{availableDocuments.map((item) => <MenuItem key={item.id} value={item.id}>{item.name || 'Untitled document'}</MenuItem>)}</Select></FormControl><TextField multiline minRows={3} label="Notes" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} inputProps={{ maxLength: 3000 }} /></Stack></ResponsiveFormDialog>
  </Box>;
};

export default EmergencyPackTab;
