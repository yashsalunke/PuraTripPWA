// src/components/ChatTab.tsx
import React, { useState, useEffect, useRef } from 'react';
import { Box, TextField, Button, List, ListItem, ListItemText, Typography, Paper, Popper, ListItemButton, Card, CardContent, Avatar, Stack, Collapse, IconButton, Divider, ToggleButton } from '@mui/material';
import { Send as SendIcon, Chat as ChatIcon, Poll as PollIcon, Add as AddIcon, Check as CheckIcon } from '@mui/icons-material';
import { alpha, useTheme } from '@mui/material/styles';
import { collection, addDoc, onSnapshot, query, orderBy, Timestamp, doc, runTransaction, FieldPath } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { createNotification } from '../utils/notificationManager';
import { runWriteOnce } from '../utils/writeGate';
import { formatUserNameEmail } from '../utils/userDisplay';
import MobilePrimaryAction from './MobilePrimaryAction';

interface Message {
  id: string;
  text: string;
  sender: string;
  timestamp: Timestamp;
  mentions: string[];
  type?: 'message' | 'poll';
  poll?: {
    question: string;
    options: string[];
    allowMultiple?: boolean;
    votes?: Record<string, number | number[]>;
  };
}

interface User {
  email: string;
  name: string;
}

interface ChatTabProps {
  tripId: string;
  users: Record<string, User>;
  getUserName: (email: string) => string;
}

interface MentionOption {
  display: string;
  mention: string;
}

interface RenderPart {
  text: string;
  type: 'text' | 'url' | 'mention';
  display?: string;
}

const ChatTab: React.FC<ChatTabProps> = ({ tripId, users, getUserName }) => {
  const theme = useTheme();
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [mentionOptions, setMentionOptions] = useState<MentionOption[]>([]);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionStart, setMentionStart] = useState(-1);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const userEmails = Object.keys(users);
  const getUserLabel = (email: string) => formatUserNameEmail(email, getUserName);
  const mentionOpts: MentionOption[] = [
    { display: 'everyone', mention: 'everyone' },
    ...userEmails.map(email => ({ display: getUserName(email), mention: email })).sort((a, b) => a.display.localeCompare(b.display))
  ];

  useEffect(() => {
    const q = query(collection(db, 'trips', tripId, 'messages'), orderBy('timestamp', 'asc'));
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const msgs: Message[] = [];
      querySnapshot.forEach((doc) => {
        msgs.push({ id: doc.id, ...doc.data() } as Message);
      });
      setMessages(msgs);
    });
    return unsubscribe;
  }, [tripId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setNewMessage(value);

    const cursorPos = e.target.selectionStart || 0;
    const textBeforeCursor = value.substring(0, cursorPos);
    const atIndex = textBeforeCursor.lastIndexOf('@');

    if (atIndex !== -1 && (atIndex === 0 || textBeforeCursor[atIndex - 1] === ' ')) {
      const afterAt = textBeforeCursor.substring(atIndex + 1);
      if (!afterAt.includes(' ')) {
        setMentionStart(atIndex);
        setShowMentions(true);
        const filtered = mentionOpts.filter(opt =>
          opt.display.toLowerCase().startsWith(afterAt.toLowerCase())
        );
        setMentionOptions(filtered);
      } else {
        setShowMentions(false);
      }
    } else {
      setShowMentions(false);
    }
  };

  const handleMentionSelect = (option: MentionOption) => {
    const beforeAt = newMessage.substring(0, mentionStart);
    const afterAt = newMessage.substring(mentionStart);
    const spaceIndex = afterAt.indexOf(' ');
    const afterMention = spaceIndex !== -1 ? afterAt.substring(spaceIndex) : '';
    const newText = beforeAt + '@' + option.display + ' ' + afterMention;
    setNewMessage(newText);
    setShowMentions(false);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const focusMessageInput = () => {
    inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    inputRef.current?.focus({ preventScroll: true });
  };

  const mentionExistsInMessage = (message: string, email: string) => {
    const lowerMessage = message.toLowerCase();
    const displayName = getUserName(email);
    return (
      lowerMessage.includes(`@${email.toLowerCase()}`) ||
      lowerMessage.includes(`@${displayName.toLowerCase()}`)
    );
  };

  const getMentionTargets = (message: string, candidateEmails: string[]) => {
    const hasEveryoneMention = /(^|\s)@everyone(?=\s|$)/i.test(message);
    if (hasEveryoneMention) {
      return { hasEveryoneMention, mentionedUsers: candidateEmails };
    }

    const mentionedUsers = candidateEmails.filter((email) => mentionExistsInMessage(message, email));
    return { hasEveryoneMention, mentionedUsers };
  };

  const sendMessage = async () => {
    if (!newMessage.trim()) return;

    const currentUserEmail = auth.currentUser?.email;
    if (!currentUserEmail) return;

    const otherUsers = Object.keys(users).filter(email => email !== currentUserEmail);
    const { hasEveryoneMention, mentionedUsers } = getMentionTargets(newMessage, otherUsers);
    const mentions = hasEveryoneMention ? ['everyone'] : mentionedUsers;

    const messageWrite = await runWriteOnce(`chat-message:${tripId}:${currentUserEmail}:${newMessage.trim()}`, () => addDoc(collection(db, 'trips', tripId, 'messages'), {
      text: newMessage,
      sender: currentUserEmail,
      timestamp: Timestamp.now(),
      mentions,
    }));
    if (messageWrite === undefined) return;

    // Create notifications for everyone on normal messages, only mentioned people on direct mentions,
    // and everyone on @everyone.
    const notificationPromises = [];
    const notifyUsers = hasEveryoneMention || mentionedUsers.length === 0 ? otherUsers : mentionedUsers;

    for (const userEmail of notifyUsers) {
      const isMentioned = hasEveryoneMention || mentionedUsers.includes(userEmail);
      const notificationType = isMentioned ? 'chat_mention' : 'chat_message';
      const title = isMentioned ? 'You were mentioned in chat' : 'New message in chat';
      const mentionText = hasEveryoneMention ? ' (@everyone)' : '';
      
      notificationPromises.push(
        createNotification(
          userEmail,
          tripId,
          notificationType,
          title,
          `${getUserLabel(currentUserEmail)} ${isMentioned ? 'mentioned you' : 'sent a message'}${mentionText}: "${newMessage.length > 50 ? newMessage.substring(0, 50) + '...' : newMessage}"`,
          { relatedUser: currentUserEmail }
        )
      );
    }

    // Send all notifications
    try {
      await Promise.all(notificationPromises);
    } catch (error) {
      console.error('Error creating notifications:', error);
    }

    setNewMessage('');
  };

  const findMentionAt = (text: string, startIndex: number) => {
    const mentionCandidates = [
      { marker: 'everyone', display: 'everyone' },
      ...userEmails.flatMap((email) => {
        const displayName = getUserName(email);
        return [
          { marker: email, display: displayName },
          { marker: displayName, display: displayName },
        ];
      }),
    ]
      .filter((candidate, index, all) =>
        candidate.marker &&
        all.findIndex((item) => item.marker.toLowerCase() === candidate.marker.toLowerCase()) === index
      )
      .sort((a, b) => b.marker.length - a.marker.length);

    const remaining = text.substring(startIndex + 1).toLowerCase();
    for (const candidate of mentionCandidates) {
      const marker = candidate.marker.toLowerCase();
      if (!remaining.startsWith(marker)) continue;

      const endIndex = startIndex + 1 + candidate.marker.length;
      const nextChar = text[endIndex];
      const hasBoundary = !nextChar || /[\s.,!?;:()[\]{}"']/u.test(nextChar);
      if (hasBoundary) {
        return {
          endIndex,
          display: candidate.display,
        };
      }
    }

    return null;
  };

  const sendPoll = async () => {
    const currentUserEmail = auth.currentUser?.email;
    const options = pollOptions.map((option) => option.trim()).filter(Boolean);
    if (!currentUserEmail || !pollQuestion.trim() || options.length < 2) return;

    const pollWrite = await runWriteOnce(`chat-poll:${tripId}:${currentUserEmail}:${pollQuestion.trim()}:${options.join('|')}`, () => addDoc(collection(db, 'trips', tripId, 'messages'), {
      text: pollQuestion.trim(),
      sender: currentUserEmail,
      timestamp: Timestamp.now(),
      mentions: [],
      type: 'poll',
      poll: {
        question: pollQuestion.trim(),
        options,
        allowMultiple: pollAllowMultiple,
        votes: {},
      },
    }));
    if (pollWrite === undefined) return;

    setPollQuestion('');
    setPollOptions(['', '']);
    setPollAllowMultiple(false);
    setPollOpen(false);
  };

  const votePoll = async (message: Message, optionIndex: number) => {
    const currentUserEmail = auth.currentUser?.email;
    if (!currentUserEmail || !message.poll) return;
    const messageRef = doc(db, 'trips', tripId, 'messages', message.id);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(messageRef);
      const latestPoll = snapshot.data()?.poll;
      if (!latestPoll) return;
      const currentVote = latestPoll.votes?.[currentUserEmail];
      const nextVote = latestPoll.allowMultiple
        ? (Array.isArray(currentVote)
            ? (currentVote.includes(optionIndex)
                ? currentVote.filter((vote: number) => vote !== optionIndex)
                : [...currentVote, optionIndex])
            : [optionIndex])
        : optionIndex;

      transaction.update(messageRef, new FieldPath('poll', 'votes', currentUserEmail), nextVote);
    });
  };

  const renderPoll = (msg: Message, isCurrentUser: boolean) => {
    const poll = msg.poll;
    if (!poll) return null;

    const votes = poll.votes || {};
    const currentVote = auth.currentUser?.email ? votes[auth.currentUser.email] : undefined;
    const counts = poll.options.map((_, index) => Object.values(votes).filter((vote) => Array.isArray(vote) ? vote.includes(index) : vote === index).length);
    const totalVotes = Math.max(1, Object.keys(votes).length);

    return (
      <Box sx={{ mt: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {poll.question}
        </Typography>
        <Stack spacing={1} sx={{ mt: 1 }}>
          {poll.options.map((option, index) => {
            const selected = Array.isArray(currentVote) ? currentVote.includes(index) : currentVote === index;
            return (
              <ToggleButton
                key={`${option}-${index}`}
                value={index}
                selected={selected}
                onClick={() => votePoll(msg, index)}
                sx={{
                  justifyContent: 'space-between',
                  gap: 1,
                  textTransform: 'none',
                  fontWeight: 700,
                  color: selected ? 'secondary.contrastText' : isCurrentUser ? 'primary.contrastText' : 'text.primary',
                  bgcolor: selected ? 'secondary.main' : 'transparent',
                  borderColor: isCurrentUser && !selected ? 'rgba(255,255,255,0.55)' : undefined,
                  '&.Mui-selected, &.Mui-selected:hover': {
                    bgcolor: 'secondary.main',
                    color: 'secondary.contrastText',
                  },
                }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                  {selected && <CheckIcon fontSize="small" />}
                  <span style={{ overflowWrap: 'anywhere' }}>{option}</span>
                </Stack>
                <span>{Math.round((counts[index] / totalVotes) * 100)}%</span>
              </ToggleButton>
            );
          })}
        </Stack>
        <Typography variant="caption" sx={{ display: 'block', mt: 0.75, color: isCurrentUser ? 'rgba(255,255,255,0.75)' : 'text.secondary' }}>
          {Object.keys(votes).length} votes{poll.allowMultiple ? ' · multiple selections allowed' : ''}
        </Typography>
      </Box>
    );
  };

  const renderMessageText = (text: string, isCurrentUser: boolean) => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts: RenderPart[] = [];
    const urlMatches: { index: number; match: string }[] = [];
    let match: RegExpExecArray | null;
    while ((match = urlRegex.exec(text)) !== null) {
      urlMatches.push({ index: match.index, match: match[0] });
    }

    let index = 0;
    while (index < text.length) {
      const urlMatch = urlMatches.find((item) => item.index === index);
      if (urlMatch) {
        parts.push({ text: urlMatch.match, type: 'url' });
        index += urlMatch.match.length;
        continue;
      }

      if (text[index] === '@') {
        const mentionMatch = findMentionAt(text, index);
        if (mentionMatch) {
          parts.push({
            text: text.substring(index, mentionMatch.endIndex),
            type: 'mention',
            display: mentionMatch.display,
          });
          index = mentionMatch.endIndex;
          continue;
        }
      }

      const nextUrlIndex = urlMatches.find((item) => item.index > index)?.index ?? text.length;
      const nextAtIndex = text.indexOf('@', index + 1);
      const nextSpecialIndex = Math.min(
        nextUrlIndex,
        nextAtIndex === -1 ? text.length : nextAtIndex
      );
      const endIndex = nextSpecialIndex > index ? nextSpecialIndex : index + 1;
      parts.push({ text: text.substring(index, endIndex), type: 'text' });
      index = endIndex;
    }

    return parts.map((part, index) => {
      if (part.type === 'url') {
        return (
          <a
            key={index}
            href={part.text}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: isCurrentUser ? 'inherit' : theme.palette.primary.main,
              fontWeight: isCurrentUser ? 700 : undefined,
              textDecoration: 'underline',
            }}
          >
            {part.text}
          </a>
        );
      } else if (part.type === 'mention') {
        return (
          <span
            key={index}
            style={{
              fontWeight: 'bold',
              color: isCurrentUser ? 'inherit' : theme.palette.primary.main,
              backgroundColor: isCurrentUser ? 'rgba(255,255,255,0.18)' : alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.22 : 0.12),
              borderRadius: 4,
              padding: '0 3px',
            }}
          >
            @{part.display}
          </span>
        );
      } else {
        return <span key={index}>{part.text}</span>;
      }
    });
  };

  return (
    <Box sx={{ pb: { xs: 12, md: 0 } }}>
      <Box sx={{ mb: { xs: 2, md: 3 } }}>
        <Typography variant="overline" color="primary" sx={{ fontWeight: 600 }}>
          Conversation
        </Typography>
        <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: { xs: '1.35rem', sm: '1.5rem' } }}>
          <ChatIcon color="primary" />
          Trip Chat
        </Typography>
      </Box>

      <Card>
        <CardContent sx={{ p: { xs: 1.25, sm: 2, md: 3 }, '&:last-child': { pb: { xs: 1.25, sm: 2, md: 3 } } }}>
          <Box sx={{ height: { xs: 'calc(100dvh - 250px)', sm: '58vh', md: '64vh' }, minHeight: { xs: 420, sm: 480 }, display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ flexGrow: 1, overflowY: 'auto', mb: 2, pr: { xs: 0, sm: 1 } }}>
              {messages.length === 0 ? (
                <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, textAlign: 'center', border: 1, borderColor: 'divider', borderRadius: 2 }}>
                  <ChatIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1 }} />
                  <Typography variant="h6" color="text.secondary">No messages yet</Typography>
                  <Typography variant="body2" color="text.secondary">Start the conversation with your trip group.</Typography>
                  <Button variant="contained" startIcon={<ChatIcon />} onClick={focusMessageInput} sx={{ mt: 2 }}>Write the first message</Button>
                </Paper>
              ) : (
                <List disablePadding>
                  {messages.map((msg) => {
                    const isCurrentUser = msg.sender === auth.currentUser?.email;
                    return (
                      <ListItem key={msg.id} sx={{ px: 0, py: { xs: 0.75, sm: 1 }, justifyContent: isCurrentUser ? 'flex-end' : 'flex-start' }}>
                        <Stack direction="row" spacing={{ xs: 1, sm: 1.5 }} alignItems="flex-start" sx={{ maxWidth: { xs: '100%', md: '78%' }, flexDirection: isCurrentUser ? 'row-reverse' : 'row' }}>
                          <Avatar sx={{ width: { xs: 30, sm: 34 }, height: { xs: 30, sm: 34 }, bgcolor: isCurrentUser ? 'primary.main' : 'secondary.main', fontSize: '0.875rem' }}>
                            {getUserName(msg.sender)[0]?.toUpperCase()}
                          </Avatar>
                          <Paper
                            elevation={0}
                            sx={{
                              p: { xs: 1.4, sm: 2 },
                              borderRadius: 2,
                              border: 1,
                              borderColor: 'divider',
                              bgcolor: isCurrentUser ? 'primary.main' : 'background.default',
                              color: isCurrentUser ? 'primary.contrastText' : 'text.primary',
                            }}
                          >
                            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                              {getUserName(msg.sender)}
                            </Typography>
                            {msg.type === 'poll' ? (
                              renderPoll(msg, isCurrentUser)
                            ) : (
                              <Typography variant="body1" sx={{ wordBreak: 'break-word', fontSize: { xs: '0.95rem', sm: '1rem' } }}>
                                {renderMessageText(msg.text, isCurrentUser)}
                              </Typography>
                            )}
                            <Typography variant="caption" sx={{ color: isCurrentUser ? 'rgba(255,255,255,0.75)' : 'text.secondary' }}>
                              {msg.timestamp.toDate().toLocaleString()}
                            </Typography>
                          </Paper>
                        </Stack>
                      </ListItem>
                    );
                  })}
                </List>
              )}
              <div ref={messagesEndRef} />
            </Box>

            <Collapse in={pollOpen} unmountOnExit sx={{ flexShrink: 0 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 1.5,
                  mb: 1.5,
                  border: 1,
                  borderColor: 'divider',
                  maxHeight: { xs: 260, sm: 320 },
                  overflowY: 'auto',
                }}
              >
                <Stack spacing={1} sx={{ minWidth: 0 }}>
                  <TextField size="small" label="Poll question" value={pollQuestion} onChange={(event) => setPollQuestion(event.target.value)} />
                  {pollOptions.map((option, index) => (
                    <TextField
                      key={index}
                      size="small"
                      label={`Option ${index + 1}`}
                      value={option}
                      onChange={(event) => setPollOptions((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))}
                    />
                  ))}
                  <ToggleButton
                    value="multiple"
                    selected={pollAllowMultiple}
                    onChange={() => setPollAllowMultiple((current) => !current)}
                    sx={{ alignSelf: { xs: 'stretch', sm: 'flex-start' } }}
                  >
                    Multiple selections
                  </ToggleButton>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1}
                    justifyContent="space-between"
                    sx={{
                      position: 'sticky',
                      bottom: -12,
                      bgcolor: 'background.paper',
                      pt: 1,
                      pb: 0.5,
                      zIndex: 1,
                      '& .MuiButton-root': {
                        width: { xs: '100%', sm: 'auto' },
                      },
                    }}
                  >
                    <Button startIcon={<AddIcon />} onClick={() => setPollOptions((current) => [...current, ''])} disabled={pollOptions.length >= 5}>
                      Option
                    </Button>
                    <Button variant="contained" startIcon={<PollIcon />} onClick={sendPoll}>
                      Create Poll
                    </Button>
                  </Stack>
                </Stack>
              </Paper>
            </Collapse>

            <Divider sx={{ mb: 1.5, display: pollOpen ? 'none' : 'block' }} />

            <Box sx={{ display: 'flex', position: 'relative', gap: 1, alignItems: 'stretch' }}>
              <IconButton onClick={() => setPollOpen((open) => !open)} color={pollOpen ? 'primary' : 'default'} sx={{ width: 48 }}>
                <PollIcon />
              </IconButton>
              <TextField
                fullWidth
                placeholder="Type a message..."
                value={newMessage}
                onChange={handleInputChange}
                onKeyPress={(e) => {
                  if (e.key === 'Enter' && !showMentions) {
                    sendMessage();
                  }
                }}
                inputRef={(el) => {
                  inputRef.current = el;
                  setAnchorEl(el);
                }}
              />
              {showMentions && (
                <Popper open={showMentions} anchorEl={anchorEl} placement="top-start">
                  <Paper sx={{ maxHeight: 220, overflowY: 'auto', width: 240, border: 1, borderColor: 'divider' }}>
                    <List dense>
                      {mentionOptions.map((option) => (
                        <ListItemButton key={option.mention} onClick={() => handleMentionSelect(option)}>
                          <ListItemText primary={`@${option.display}`} />
                        </ListItemButton>
                      ))}
                    </List>
                  </Paper>
                </Popper>
              )}
              <Button variant="contained" onClick={sendMessage} sx={{ minWidth: { xs: 48, sm: 56 }, px: { xs: 1.25, sm: 2 } }}>
                <SendIcon />
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>
      <MobilePrimaryAction label="Write Message" icon={<ChatIcon sx={{ mr: 1 }} />} onClick={focusMessageInput} hidden={pollOpen} />
    </Box>
  );
};

export default ChatTab;
