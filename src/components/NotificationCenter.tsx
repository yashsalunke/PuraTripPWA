// src/components/NotificationCenter.tsx
import React, { useState, useEffect } from 'react';
import {
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  Box,
  List,
  ListItem,
  ListItemText,
  Button,
  Badge,
  Divider,
  Typography,
} from '@mui/material';
import {
  Notifications as NotificationsIcon,
  Close as CloseIcon,
  DoneAll as DoneAllIcon,
} from '@mui/icons-material';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase/config';
import type { AppNotification } from '../utils/notificationManager';
import { markAllNotificationsAsRead, deleteNotification } from '../utils/notificationManager';
import { toast } from 'react-toastify';
import { onSnapshot, collection, query, where, orderBy } from 'firebase/firestore';
import { db } from '../firebase/config';

interface NotificationCenterProps {
  tripIdFilter?: string;
}

const NotificationCenter: React.FC<NotificationCenterProps> = ({ tripIdFilter }) => {
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // Real-time listener for notifications
  useEffect(() => {
    if (!user?.email) return;

    const constraints = [where('userEmail', '==', user.email), where('read', '==', false), orderBy('createdAt', 'desc')];

    if (tripIdFilter) {
      constraints.push(where('tripId', '==', tripIdFilter));
    }

    const q = query(collection(db, 'notifications'), ...constraints);

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const notifs: AppNotification[] = [];
      snapshot.forEach((doc) => {
        notifs.push({
          id: doc.id,
          ...doc.data(),
          createdAt: doc.data().createdAt.toDate ? doc.data().createdAt.toDate() : doc.data().createdAt,
        } as AppNotification);
      });

      setNotifications(notifs);
      // Since we only listen to unread notifications, count is the length
      setUnreadCount(notifs.length);
    });

    return () => unsubscribe();
  }, [user?.email, tripIdFilter]);

  const handleOpen = () => setOpen(true);
  const handleClose = () => setOpen(false);

  const handleMarkAllAsRead = async () => {
    if (!user?.email) return;
    try {
      await markAllNotificationsAsRead(user.email, tripIdFilter);
      // Optimistically clear local unread notifications so UI updates instantly
      setNotifications([]);
      setUnreadCount(0);
      handleClose();
      try {
        toast.success('All notifications marked as read');
      } catch {
        // Toast rendering must not block the notification update.
      }
    } catch (error) {
      console.error('Error marking all as read:', error);
      try {
        toast.error('Failed to mark notifications as read');
      } catch {
        // Toast rendering must not block error handling.
      }
    }
  };

  const handleDeleteNotification = async (notificationId: string) => {
    try {
      await deleteNotification(notificationId);
    } catch (error) {
      console.error('Error deleting notification:', error);
    }
  };

  const getNotificationIcon = (type: string): string => {
    switch (type) {
      case 'user_added_to_trip':
        return '👤';
      case 'user_joined_trip':
        return '🤝';
      case 'planner_updated':
        return '📝';
      case 'itinerary_reminder':
        return '📅';
      case 'trip_name_changed':
        return '✏️';
      case 'trip_deleted':
        return '🗑️';
      case 'user_removed_from_trip':
        return '👤';
      case 'expense_added':
        return '💰';
      case 'expense_updated':
        return '✏️';
      case 'expense_deleted':
        return '🗑️';
      case 'payment_added':
        return '💳';
      case 'payment_updated':
        return '✏️';
      case 'payment_deleted':
        return '🗑️';
      case 'user_settled':
        return '✅';
      case 'media_uploaded':
        return '📸';
      case 'chat_message':
        return '💬';
      case 'chat_mention':
        return '🔔';
      default:
        return '🔔';
    }
  };

  return (
    <>
      {/* Bell icon with badge */}
      <IconButton
        onClick={handleOpen}
        sx={{ position: 'relative' }}
        color="inherit"
      >
        <Badge badgeContent={unreadCount} color="error">
          <NotificationsIcon />
        </Badge>
      </IconButton>

      {/* Notifications Dialog */}
      <Dialog
        open={open}
        onClose={handleClose}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            maxHeight: '80vh',
          },
        }}
      >
        <DialogTitle
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            pb: 0,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <NotificationsIcon />
            <Typography variant="h6">Notifications</Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            {unreadCount > 0 && (
              <Button
                size="small"
                variant="text"
                startIcon={<DoneAllIcon />}
                onClick={handleMarkAllAsRead}
                sx={{ fontWeight: 600 }}
              >
                Mark All as Read
              </Button>
            )}
            <IconButton size="small" onClick={handleClose}>
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <Divider sx={{ my: 1 }} />
        <DialogContent sx={{ p: 0 }}>
          {notifications.length === 0 ? (
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: '200px',
                color: 'text.secondary',
              }}
            >
              <Typography>No notifications yet</Typography>
            </Box>
          ) : (
            <List sx={{ width: '100%' }}>
              {notifications.map((notif, index) => (
                <React.Fragment key={notif.id}>
                  <ListItem
                    sx={{
                      backgroundColor: notif.type === 'chat_mention' 
                        ? (notif.read ? 'warning.light' : 'warning.main')
                        : (notif.read ? 'transparent' : 'action.hover'),
                      py: 2,
                      px: 2,
                      cursor: 'pointer',
                      '&:hover': {
                        backgroundColor: notif.type === 'chat_mention'
                          ? 'warning.dark'
                          : (notif.read ? 'action.hover' : 'action.selected'),
                      },
                      transition: 'background-color 0.2s',
                      borderLeft: notif.type === 'chat_mention' ? '4px solid' : 'none',
                      borderLeftColor: 'warning.main',
                    }}
                  >
                    <Box sx={{ display: 'flex', width: '100%', gap: 2 }}>
                      <Box sx={{ fontSize: '1.5rem', mt: 0.5 }}>
                        {getNotificationIcon(notif.type)}
                      </Box>
                      <Box sx={{ flex: 1 }}>
                        <ListItemText
                          primary={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography
                                variant="subtitle2"
                                sx={{
                                  fontWeight: notif.read ? 400 : 600,
                                  color: notif.read ? 'text.secondary' : 'text.primary',
                                }}
                              >
                                {notif.title}
                              </Typography>
                              {!notif.read && (
                                <Box
                                  sx={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: '50%',
                                    backgroundColor: 'primary.main',
                                  }}
                                />
                              )}
                            </Box>
                          }
                          secondary={
                            <Box>
                              <Typography
                                variant="body2"
                                sx={{
                                  color: 'text.secondary',
                                  mt: 0.5,
                                  lineHeight: 1.5,
                                }}
                              >
                                {notif.message}
                              </Typography>
                              <Typography
                                variant="caption"
                                sx={{
                                  color: 'text.disabled',
                                  display: 'block',
                                  mt: 0.5,
                                }}
                              >
                                {notif.createdAt instanceof Date
                                  ? notif.createdAt.toLocaleString()
                                  : new Date(notif.createdAt?.seconds * 1000).toLocaleString()}
                              </Typography>
                            </Box>
                          }
                        />
                      </Box>
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNotification(notif.id);
                        }}
                        sx={{ mt: 0.5 }}
                      >
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </ListItem>
                  {index < notifications.length - 1 && <Divider />}
                </React.Fragment>
              ))}
            </List>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default NotificationCenter;
