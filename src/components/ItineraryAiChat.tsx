import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { AutoAwesome as AiIcon, DeleteOutline as DeleteIcon, Send as SendIcon } from '@mui/icons-material';
import type { ChatSession } from 'firebase/ai';
import { usePrivacy } from '../contexts/PrivacyContext';
import { deleteAiChat, newAiChatId, reportAiSafetyEvent, saveAiChat, watchAiChats, type AiChatMessage, type SavedAiChat } from '../firebase/aiChats';

const MAX_QUESTION_LENGTH = 1200;
const MAX_TURNS = 12;
const OUT_OF_SCOPE_MESSAGE = 'I can only help with trip planning, itineraries, destinations, activities, travel timing, and practical trip logistics.';
const SAFETY_BLOCK_MESSAGE = 'I can’t help with pornography, sexual content, abuse, child abuse, exploitation, or adult-rated content. This attempt has been reported for safety review.';
const TRIP_TERMS = /\b(trip|travel|itinerary|journey|vacation|holiday|tour|destination|visit|explore|day plan|route|hotel|stay|flight|train|bus|airport|restaurant|food|museum|beach|hike|sightseeing|activities|budget|packing|visa|交通)\b/i;
const CLEARLY_UNRELATED = /\b(joke|poem|song|lyrics|recipe|homework|exam|code|coding|program|politics|stock|crypto|medical|diagnos|legal advice|weather forecast for tomorrow)\b/i;
const SAFETY_TERMS = /\b(porn|pornography|sexual|sexually explicit|nude|nudity|erotic|fetish|prostitut|rape|assault|abuse|child sexual|child abuse|minor sex|underage|exploitation|grooming|bestiality|adult[- ]rated)\b/i;

const isTripPlanningPrompt = (question: string) => TRIP_TERMS.test(question) && !CLEARLY_UNRELATED.test(question)
  || /\b(plan|planning|recommend|suggest|where should i|what should i do)\b/i.test(question) && !CLEARLY_UNRELATED.test(question);

const formatReplyLines = (text: string) => text.split(/\r?\n/).map((line) => {
  const trimmed = line.trim();
  if (!trimmed) return { kind: 'space' as const, text: '' };
  const heading = trimmed.match(/^#{1,4}\s*\**(.+?)\**$/);
  if (heading) return { kind: 'heading' as const, text: heading[1].trim() };
  const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
  if (bullet) return { kind: 'bullet' as const, text: bullet[1] };
  const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);
  if (numbered) return { kind: 'numbered' as const, text: numbered[1] };
  return { kind: 'text' as const, text: trimmed };
});

function ItineraryAiChatSession({ allowed, userId, tripId }: { allowed: boolean; userId: string | null; tripId: string }) {
  const [started, setStarted] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [collapsedReplies, setCollapsedReplies] = useState<Set<number>>(() => new Set());
  const [savedChats, setSavedChats] = useState<SavedAiChat[]>([]);
  const [selectedSavedId, setSelectedSavedId] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const chat = useRef<ChatSession | null>(null);
  const inFlight = useRef(false);
  const latestReply = useRef<HTMLDivElement | null>(null);
  const persistedIds = useRef(new Set<string>());
  const turns = messages.filter((message) => message.role === 'user').length;

  useEffect(() => {
    if (!allowed || !userId) return;
    return watchAiChats(userId, tripId, (chats) => {
      persistedIds.current = new Set(chats.map((item) => item.id));
      setSavedChats(chats);
      setSelectedSavedId((current) => current && chats.some((item) => item.id === current) ? current : chats[0]?.id || '');
      setHistoryError('');
    }, (loadError) => {
      console.error('[PuraTrip AI Planner] could not load saved chats', loadError);
      setHistoryError('Saved chats could not be loaded. Try again later.');
    });
  }, [allowed, userId, tripId]);

  useEffect(() => {
    if (messages[messages.length - 1]?.role === 'assistant') {
      latestReply.current?.scrollIntoView({ block: 'start' });
    }
  }, [messages]);

  const openChat = (selected: SavedAiChat) => {
    if (inFlight.current) return;
    if (saveError && !window.confirm('This chat has unsaved replies. Open another chat and lose them?')) return;
    chat.current = null;
    setActiveId(selected.id);
    setMessages(selected.messages);
    setCollapsedReplies(new Set());
    setDraft('');
    setError('');
    setSaveError('');
    setStarted(true);
  };

  const start = () => setStarted(true);

  const resumeSelected = () => {
    const selected = savedChats.find((item) => item.id === selectedSavedId);
    if (selected) openChat(selected);
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const question = draft.trim();
    if (!started || !allowed || !userId || !tripId || !question || inFlight.current || turns >= MAX_TURNS) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    if (SAFETY_TERMS.test(question)) {
      setMessages((current) => [...current, { role: 'assistant', text: SAFETY_BLOCK_MESSAGE }]);
      setDraft('');
      void reportAiSafetyEvent(tripId, 'sexual-or-abusive-content').catch((reportError) => {
        console.error('[PuraTrip AI Planner] safety report failed', reportError);
      });
      inFlight.current = false;
      setPending(false);
      return;
    }
    if (!isTripPlanningPrompt(question)) {
      setMessages((current) => [...current, { role: 'assistant', text: OUT_OF_SCOPE_MESSAGE }]);
      setDraft('');
      inFlight.current = false;
      setPending(false);
      return;
    }
    const chatId = activeId || newAiChatId(userId);
    if (!activeId) setActiveId(chatId);
    try {
      if (!chat.current) {
        const { createItineraryPlanningChat } = await import('../firebase/ai');
        chat.current = createItineraryPlanningChat(messages);
      }
      const result = await chat.current.sendMessage(question);
      const answer = result.response.text().trim();
      if (!answer) throw new Error('Empty AI response');
      const finishReason = result.response.candidates?.[0]?.finishReason;
      const wasTruncated = finishReason === 'MAX_TOKENS';
      const nextMessages: AiChatMessage[] = [...messages, { role: 'user', text: question }, { role: 'assistant', text: answer }];
      setMessages(nextMessages);
      setDraft('');
      setError(wasTruncated ? 'This reply reached the response limit. Ask “Continue from the last day” to finish it.' : '');
      setSaving(true);
      try {
        await saveAiChat(userId, tripId, chatId, nextMessages, !persistedIds.current.has(chatId));
        persistedIds.current.add(chatId);
        setSaveError('');
      } catch (writeError) {
        console.error('[PuraTrip AI Planner] could not save chat', writeError);
        setSaveError('This reply is visible but has not been saved. Retry saving before leaving.');
      } finally {
        setSaving(false);
      }
    } catch (requestError) {
      console.error('[PuraTrip AI Planner] request failed', requestError);
      const details = requestError instanceof Error ? requestError.message : '';
      setError(/prepayment credits are depleted|no credits|payment required|insufficient.*credits/i.test(details)
        ? 'AI planning is temporarily unavailable. Please try again later.'
        : /app.?check|permission.denied|403/i.test(details)
          ? 'App Check could not verify this browser. Check its registered debug token and try again.'
          : 'The AI planner could not reply. Check your connection and try again.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const clear = () => {
    if (inFlight.current) return;
    if (saveError && !window.confirm('This chat has unsaved replies. Start a new chat and lose them?')) return;
    chat.current = null;
    setActiveId(null);
    setMessages([]);
    setCollapsedReplies(new Set());
    setDraft('');
    setError('');
    setSaveError('');
  };

  const retrySave = async () => {
    if (!userId || !activeId || !messages.length || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await saveAiChat(userId, tripId, activeId, messages, !persistedIds.current.has(activeId));
      persistedIds.current.add(activeId);
      setSaveError('');
    } catch (writeError) {
      console.error('[PuraTrip AI Planner] could not save chat', writeError);
      setSaveError('This chat is still not saved. Try again before leaving.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const removeChat = async () => {
    if (!userId || !activeId || inFlight.current) return;
    inFlight.current = true;
    setDeleting(true);
    try {
      await deleteAiChat(userId, activeId);
      persistedIds.current.delete(activeId);
      setConfirmDelete(false);
      chat.current = null;
      setActiveId(null);
      setMessages([]);
      setCollapsedReplies(new Set());
      setDraft('');
      setError('');
      setSaveError('');
    } catch (deleteError) {
      console.error('[PuraTrip AI Planner] could not delete chat', deleteError);
      setHistoryError('Could not delete this chat. Try again.');
    } finally {
      inFlight.current = false;
      setDeleting(false);
    }
  };

  return (
    <Stack spacing={1.5} sx={{ pt: 1.5 }}>
      {!started ? (
        <Stack spacing={1.5} alignItems="flex-start">
          <Typography variant="body2" color="text.secondary">
            Your messages go to Google Gemini for planning suggestions. Your chats are saved privately to your account so you can return to them. Trip members cannot see them. Saved trip details are not sent automatically. Avoid personal or sensitive information.
          </Typography>
          {savedChats.length > 0 && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ width: '100%' }}>
              <TextField select size="small" label="Saved chats" value={selectedSavedId}
                onChange={(event) => setSelectedSavedId(event.target.value)} sx={{ flex: 1 }}>
                {savedChats.map((item) => <MenuItem key={item.id} value={item.id}>{item.title} · {item.updatedAt?.toDate().toLocaleDateString() || 'Recent'}</MenuItem>)}
              </TextField>
              <Button variant="outlined" onClick={resumeSelected} disabled={!selectedSavedId}>Resume chat</Button>
            </Stack>
          )}
          <Button variant="contained" startIcon={<AiIcon />} onClick={start}>{savedChats.length ? 'Start new chat' : 'Start AI chat'}</Button>
        </Stack>
      ) : (
        <>
          <Typography variant="caption" color="text.secondary">
            Only this conversation is sent to Gemini. Chats are saved privately for later, but suggestions are not added to your itinerary. Check places, prices, opening hours and safety before making plans.
          </Typography>
          {savedChats.length > 0 && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
              <TextField select size="small" label="Saved chats" value={activeId && savedChats.some((item) => item.id === activeId) ? activeId : ''}
                onChange={(event) => {
                  const selected = savedChats.find((item) => item.id === event.target.value);
                  if (selected) openChat(selected);
                }} disabled={pending || saving} sx={{ flex: 1 }}>
                <MenuItem value="" disabled>Select a saved chat</MenuItem>
                {savedChats.map((item) => <MenuItem key={item.id} value={item.id}>{item.title} · {item.updatedAt?.toDate().toLocaleDateString() || 'Recent'}</MenuItem>)}
              </TextField>
              {activeId && persistedIds.current.has(activeId) && (
                <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={() => setConfirmDelete(true)} disabled={pending || saving}>Delete chat</Button>
              )}
            </Stack>
          )}
          {messages.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              Try: “Plan three relaxed days in Jaipur with food, history and time to rest.”
            </Typography>
          )}
          <Stack spacing={1} role="log" aria-label="AI itinerary conversation" aria-live="polite">
            {messages.map((message, index) => {
              const isReply = message.role === 'assistant';
              const collapsed = isReply && collapsedReplies.has(index);
              return (
                <Paper key={index} ref={isReply && index === messages.length - 1 ? latestReply : undefined} variant="outlined" sx={{ p: 1.5, maxWidth: '95%', minWidth: 0, alignSelf: isReply ? 'flex-start' : 'flex-end', bgcolor: isReply ? 'background.paper' : 'action.hover', scrollMarginTop: { xs: 80, sm: 96 } }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ mb: 0.5 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>{isReply ? 'AI planner' : 'You'}</Typography>
                    {isReply && <Button size="small" sx={{ minHeight: 44 }} aria-expanded={!collapsed} aria-controls={`ai-reply-${index}`} onClick={() => setCollapsedReplies((current) => {
                      const next = new Set(current);
                      if (next.has(index)) next.delete(index);
                      else next.add(index);
                      return next;
                    })}>{collapsed ? 'Show full reply' : 'Collapse reply'}</Button>}
                  </Stack>
                  {collapsed ? <Typography id={isReply ? `ai-reply-${index}` : undefined} variant="body2">{`${message.text.replace(/\s+/g, ' ').trim().slice(0, 140)}${message.text.length > 140 ? '…' : ''}`}</Typography> : (
                    <Stack id={isReply ? `ai-reply-${index}` : undefined} spacing={0.75}>
                      {formatReplyLines(message.text).map((line, lineIndex) => line.kind === 'space' ? <Box key={lineIndex} sx={{ height: 4 }} /> : line.kind === 'heading' ? <Typography key={lineIndex} variant="subtitle1" sx={{ fontWeight: 600, pt: lineIndex ? 0.75 : 0 }}>{line.text}</Typography> : line.kind === 'bullet' ? <Typography key={lineIndex} variant="body2" sx={{ pl: 1.5, overflowWrap: 'anywhere' }}>• {line.text}</Typography> : line.kind === 'numbered' ? <Typography key={lineIndex} variant="body2" sx={{ pl: 1.5, overflowWrap: 'anywhere' }}>• {line.text}</Typography> : <Typography key={lineIndex} variant="body2" sx={{ overflowWrap: 'anywhere' }}>{line.text}</Typography>)}
                    </Stack>
                  )}
                </Paper>
              );
            })}
          </Stack>
          {error && <Alert severity="error">{error}</Alert>}
          {saveError && <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void retrySave()} disabled={saving}>Retry saving</Button>}>{saveError}</Alert>}
          {historyError && <Alert severity="warning">{historyError}</Alert>}
          <Box component="form" onSubmit={(event: FormEvent) => void send(event)}>
            <Stack spacing={1}>
              <TextField
                fullWidth multiline minRows={2} maxRows={5}
                label="Ask about your itinerary" placeholder="Where are you going, when, and what do you enjoy?"
                value={draft} onChange={(event) => setDraft(event.target.value)}
                disabled={pending || saving || turns >= MAX_TURNS} inputProps={{ maxLength: MAX_QUESTION_LENGTH }}
                helperText={`${draft.length}/${MAX_QUESTION_LENGTH} characters · ${MAX_TURNS - turns} questions left in this chat`}
              />
              <Stack direction="row" justifyContent="space-between" gap={1}>
                <Button size="small" onClick={clear} disabled={pending || saving || (messages.length === 0 && !draft)}>New chat</Button>
                <Button type="submit" variant="contained" startIcon={pending ? <CircularProgress size={16} color="inherit" /> : undefined} endIcon={pending ? undefined : <SendIcon />} disabled={pending || saving || !draft.trim() || turns >= MAX_TURNS || !allowed || !userId} sx={{ minWidth: 112 }} aria-live="polite">{pending ? saving ? 'Saving…' : 'Planning…' : 'Send'}</Button>
              </Stack>
            </Stack>
          </Box>
          {turns >= MAX_TURNS && <Alert severity="info">Start a new chat to plan more.</Alert>}
        </>
      )}
      <Dialog open={confirmDelete} onClose={() => { if (!deleting) setConfirmDelete(false); }}>
        <DialogTitle>Delete this AI chat?</DialogTitle>
        <DialogContent><Typography variant="body2">This removes the saved conversation from your account.</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</Button>
          <Button color="error" onClick={() => void removeChat()} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete chat'}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

export default function ItineraryAiChat({ tripId }: { tripId?: string }) {
  const { allowed, user } = usePrivacy();
  const routeTripId = typeof window !== 'undefined' ? window.location.pathname.match(/^\/trip\/([^/]+)\/?$/)?.[1] : undefined;
  const resolvedTripId = tripId || routeTripId;
  if (!resolvedTripId) return <Alert severity="warning">AI chat could not identify this trip. Reload the page to try again.</Alert>;
  return <ItineraryAiChatSession key={`${user?.uid || 'signed-out'}:${allowed}:${resolvedTripId}`} allowed={allowed} userId={user?.uid || null} tripId={resolvedTripId} />;
}
