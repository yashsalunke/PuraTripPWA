// src/components/ChatTab.tsx
import React, { useState, useEffect, useRef } from 'react';
import { Box, TextField, Button, List, ListItem, ListItemText, Typography, Paper, Popper, ListItemButton } from '@mui/material';
import { Send as SendIcon } from '@mui/icons-material';
import { collection, addDoc, onSnapshot, query, orderBy, Timestamp } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { createNotification } from '../utils/notificationManager';

interface Message {
  id: string;
  text: string;
  sender: string;
  timestamp: Timestamp;
  mentions: string[];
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

const ChatTab: React.FC<ChatTabProps> = ({ tripId, users, getUserName }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [mentionOptions, setMentionOptions] = useState<MentionOption[]>([]);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionStart, setMentionStart] = useState(-1);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const userEmails = Object.keys(users);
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
    const newText = beforeAt + '@' + option.mention + ' ' + afterMention;
    setNewMessage(newText);
    setShowMentions(false);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const getMentionTargets = (message: string, candidateEmails: string[]) => {
    const hasEveryoneMention = /(^|\s)@everyone(?=\s|$)/i.test(message);
    if (hasEveryoneMention) {
      return { hasEveryoneMention, mentionedUsers: candidateEmails };
    }

    const mentionedUsers = candidateEmails.filter((email) => message.includes(`@${email}`));
    return { hasEveryoneMention, mentionedUsers };
  };

  const sendMessage = async () => {
    if (!newMessage.trim()) return;

    const currentUserEmail = auth.currentUser?.email;
    if (!currentUserEmail) return;

    const otherUsers = Object.keys(users).filter(email => email !== currentUserEmail);
    const { hasEveryoneMention, mentionedUsers } = getMentionTargets(newMessage, otherUsers);
    const mentions = hasEveryoneMention ? ['everyone'] : mentionedUsers;

    await addDoc(collection(db, 'trips', tripId, 'messages'), {
      text: newMessage,
      sender: currentUserEmail,
      timestamp: Timestamp.now(),
      mentions,
    });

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
          `${getUserName(currentUserEmail)} ${isMentioned ? 'mentioned you' : 'sent a message'}${mentionText}: "${newMessage.length > 50 ? newMessage.substring(0, 50) + '...' : newMessage}"`,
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

  const renderMessageText = (text: string) => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const mentionRegex = /@([^@\s]+)/g;

    const parts: { text: string; type: 'text' | 'url' | 'mention'; mention?: string }[] = [];

    // Find all matches
    const matches: { index: number; match: string; type: 'url' | 'mention'; mention?: string }[] = [];

    let match;
    while ((match = urlRegex.exec(text)) !== null) {
      matches.push({ index: match.index, match: match[0], type: 'url' });
    }
    urlRegex.lastIndex = 0;

    while ((match = mentionRegex.exec(text)) !== null) {
      matches.push({ index: match.index, match: match[0], type: 'mention', mention: match[1] });
    }

    matches.sort((a, b) => a.index - b.index);

    let lastIndex = 0;
    for (const m of matches) {
      if (m.index > lastIndex) {
        parts.push({ text: text.substring(lastIndex, m.index), type: 'text' });
      }
      parts.push({ text: m.match, type: m.type, mention: m.mention });
      lastIndex = m.index + m.match.length;
    }

    if (lastIndex < text.length) {
      parts.push({ text: text.substring(lastIndex), type: 'text' });
    }

    return parts.map((part, index) => {
      if (part.type === 'url') {
        return <a key={index} href={part.text} target="_blank" rel="noopener noreferrer" style={{ color: '#1976d2', textDecoration: 'underline' }}>{part.text}</a>;
      } else if (part.type === 'mention') {
        const display = part.mention === 'everyone' ? 'everyone' : getUserName(part.mention!);
        return <span key={index} style={{ fontWeight: 'bold', color: '#1976d2' }}>@{display}</span>;
      } else {
        return <span key={index}>{part.text}</span>;
      }
    });
  };

  return (
    <Box sx={{ height: '70vh', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ flexGrow: 1, overflowY: 'auto', mb: 2 }}>
        <List>
          {messages.map((msg) => (
            <ListItem key={msg.id} sx={{ px: 0 }}>
              <Paper sx={{ p: 2, width: '100%' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                  {getUserName(msg.sender)}
                </Typography>
                <Typography variant="body1">
                  {renderMessageText(msg.text)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {msg.timestamp.toDate().toLocaleString()}
                </Typography>
              </Paper>
            </ListItem>
          ))}
        </List>
        <div ref={messagesEndRef} />
      </Box>

      <Box sx={{ display: 'flex', position: 'relative' }}>
        <TextField
          fullWidth
          variant="outlined"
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
            <Paper sx={{ maxHeight: 200, overflowY: 'auto', width: 200 }}>
              <List>
                {mentionOptions.map((option) => (
                  <ListItemButton key={option.mention} onClick={() => handleMentionSelect(option)}>
                    <ListItemText primary={`@${option.display}`} />
                  </ListItemButton>
                ))}
              </List>
            </Paper>
          </Popper>
        )}
        <Button variant="contained" onClick={sendMessage} sx={{ ml: 1 }}>
          <SendIcon />
        </Button>
      </Box>
    </Box>
  );
};

export default ChatTab;
