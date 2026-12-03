import React, { useState } from 'react';
import { Avatar, Box, Card, CardContent, Collapse, IconButton, Stack, Typography } from '@mui/material';
import {
  AttachMoney as ExpenseIcon,
  Payment as PaymentIcon,
  PhotoLibrary as MediaIcon,
  Description as DocumentIcon,
  Timeline as TimelineIcon,
  ExpandMore as ExpandMoreIcon,
  EditOutlined as EditIcon,
  DeleteOutline as DeleteIcon,
  DriveFileRenameOutline as RenameIcon,
} from '@mui/icons-material';
import type { TimestampLike, TripActivity } from '../utils/transactionActivity';
import { describeTransactionActivity } from '../utils/transactionActivityDisplay';
import { formatExpensePayers, type ExpenseFunding } from '../utils/tripUtils';

interface TimelineItem {
  id: string;
  title: string;
  subtitle: string;
  date: TimestampLike;
  icon: React.ReactNode;
  color: 'primary.main' | 'secondary.main' | 'success.main' | 'warning.main' | 'error.main';
  changes?: string[];
  children?: TimelineChild[];
}

interface TimelineChild {
  id: string;
  title: string;
  subtitle: string;
  date: TimestampLike;
}

interface TripTimelineTabProps {
  expenses: Array<ExpenseFunding & { id: string; description: string; timestamp?: TimestampLike }>;
  payments: Array<{ id: string; fromUser: string; toUser: string; amount: number; timestamp?: TimestampLike }>;
  activities: TripActivity[];
  photos: Array<{ id: string; name?: string; uploadedBy: string; uploadedAt?: TimestampLike; type?: string }>;
  documents: Array<{ id: string; name?: string; uploadedBy?: string | null; uploadedAt?: TimestampLike }>;
  getUserName: (email: string) => string;
  mediaAuditLogs?: Array<{ id: string; action: string; count?: number; actor?: string; createdAt?: TimestampLike }>;
}

const toDate = (value: TimestampLike) => {
  if (!value) return new Date(0);
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') return new Date(value);
  return value.toDate ? value.toDate() : new Date(0);
};

const formatDate = (value: TimestampLike) => toDate(value).getTime() ? toDate(value).toLocaleString() : 'Recently';

const pluralize = (count: number, singular: string, plural = `${singular}s`) => count === 1 ? singular : plural;

const TripTimelineTab: React.FC<TripTimelineTabProps> = ({ expenses, payments, activities, photos, documents, getUserName, mediaAuditLogs = [] }) => {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const groupedMedia = Object.values(
    photos.reduce<Record<string, { uploadedBy: string; type: string; items: typeof photos }>>((acc, photo) => {
      const mediaType = photo.type === 'video' ? 'video' : 'photo';
      const key = `${photo.uploadedBy}-${mediaType}`;
      acc[key] = acc[key] || { uploadedBy: photo.uploadedBy, type: mediaType, items: [] };
      acc[key].items.push(photo);
      return acc;
    }, {})
  ).map((group) => {
    const sortedItems = [...group.items].sort((a, b) => toDate(b.uploadedAt).getTime() - toDate(a.uploadedAt).getTime());
    const count = sortedItems.length;
    const noun = pluralize(count, group.type, group.type === 'photo' ? 'photos' : 'videos');

    return {
      id: `media-group-${group.uploadedBy}-${group.type}`,
      title: `${getUserName(group.uploadedBy)} added ${count} ${noun}`,
      subtitle: 'Tap to view uploads',
      date: sortedItems[0]?.uploadedAt,
      icon: <MediaIcon />,
      color: 'secondary.main' as const,
      children: sortedItems.map((photo) => ({
        id: `media-${photo.id}`,
        title: photo.name || (photo.type === 'video' ? 'Video uploaded' : 'Photo uploaded'),
        subtitle: formatDate(photo.uploadedAt),
        date: photo.uploadedAt,
      })),
    };
  });

  const groupedDocuments = Object.values(
    documents.reduce<Record<string, { uploadedBy: string; items: typeof documents }>>((acc, documentItem) => {
      const uploadedBy = documentItem.uploadedBy || 'unknown';
      acc[uploadedBy] = acc[uploadedBy] || { uploadedBy, items: [] };
      acc[uploadedBy].items.push(documentItem);
      return acc;
    }, {})
  ).map((group) => {
    const sortedItems = [...group.items].sort((a, b) => toDate(b.uploadedAt).getTime() - toDate(a.uploadedAt).getTime());
    const count = sortedItems.length;
    const userName = group.uploadedBy === 'unknown' ? 'Someone' : getUserName(group.uploadedBy);

    return {
      id: `document-group-${group.uploadedBy}`,
      title: `${userName} added ${count} ${pluralize(count, 'document')}`,
      subtitle: 'Tap to view documents',
      date: sortedItems[0]?.uploadedAt,
      icon: <DocumentIcon />,
      color: 'warning.main' as const,
      children: sortedItems.map((documentItem) => ({
        id: `document-${documentItem.id}`,
        title: documentItem.name || 'Document uploaded',
        subtitle: formatDate(documentItem.uploadedAt),
        date: documentItem.uploadedAt,
      })),
    };
  });

  const items: TimelineItem[] = [
    ...mediaAuditLogs.map((log) => {
      const count = Number(log.count) || 1;
      const noun = pluralize(count, 'media item');
      const action = log.action === 'bulk_delete' ? 'moved' : log.action === 'bulk_restore' ? 'restored' : log.action === 'permanent_delete' ? 'permanently deleted' : 'updated';
      return {
        id: `media-audit-${log.id}`,
        title: `${getUserName(log.actor || 'unknown')} ${action} ${count} ${noun}`,
        subtitle: log.action === 'bulk_delete' ? 'Moved to recycle bin' : log.action === 'bulk_restore' ? 'Restored from recycle bin' : log.action === 'permanent_delete' ? 'Deleted from the recycle bin' : 'Media updated',
        date: log.createdAt,
        icon: <MediaIcon />,
        color: log.action === 'permanent_delete' ? 'error.main' as const : 'secondary.main' as const,
      };
    }),
    ...expenses.map((expense) => ({
      id: `expense-${expense.id}`,
      title: expense.description,
      subtitle: `₹${Math.round(expense.amount).toLocaleString('en-IN')} · Paid by ${formatExpensePayers(expense, getUserName, (amount) => `₹${Math.round(amount).toLocaleString('en-IN')}`)}`,
      date: expense.timestamp,
      icon: <ExpenseIcon />,
      color: 'primary.main' as const,
    })),
    ...payments.map((payment) => ({
      id: `payment-${payment.id}`,
      title: `₹${Math.round(payment.amount).toLocaleString('en-IN')} payment`,
      subtitle: `${getUserName(payment.fromUser)} paid ${getUserName(payment.toUser)}`,
      date: payment.timestamp,
      icon: <PaymentIcon />,
      color: 'success.main' as const,
    })),
    ...activities.map((activity) => {
      if ('activityType' in activity) {
        return {
          id: `trip-name-activity-${activity.id}`,
          title: `${getUserName(activity.actor)} renamed the trip`,
          subtitle: `“${activity.beforeName}” → “${activity.afterName}”`,
          date: activity.timestamp,
          icon: <RenameIcon />,
          color: 'secondary.main' as const,
        };
      }

      return {
        id: `transaction-activity-${activity.id}`,
        ...describeTransactionActivity(activity, getUserName),
        date: activity.timestamp,
        icon: activity.action === 'deleted' ? <DeleteIcon /> : <EditIcon />,
        color: activity.action === 'deleted' ? 'error.main' as const : 'primary.main' as const,
      };
    }),
    ...groupedMedia,
    ...groupedDocuments,
  ].sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());

  return (
    <Box>
      <Box sx={{ mb: { xs: 2, md: 3 } }}>
        <Typography variant="overline" color="primary" sx={{ fontWeight: 600 }}>
          Activity
        </Typography>
        <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TimelineIcon color="primary" />
          Trip Timeline
        </Typography>
      </Box>

      {items.length === 0 ? (
        <Card>
          <CardContent sx={{ p: { xs: 3, md: 5 }, textAlign: 'center' }}>
            <TimelineIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1 }} />
            <Typography variant="h6" color="text.secondary">No activity yet</Typography>
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={1.5}>
          {items.map((item) => (
            <Card key={item.id}>
              <CardContent sx={{ p: { xs: 1.75, sm: 2.25 }, '&:last-child': { pb: { xs: 1.75, sm: 2.25 } } }}>
                <Stack
                  direction="row"
                  spacing={1.5}
                  alignItems="center"
                  onClick={() => item.children && toggleGroup(item.id)}
                  sx={{ cursor: item.children ? 'pointer' : 'default' }}
                >
                  <Avatar sx={{ bgcolor: item.color }}>{item.icon}</Avatar>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
                      {item.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                      {item.subtitle}
                    </Typography>
                    {item.changes?.map((change) => (
                      <Typography key={change} variant="body2" color="text.secondary" sx={{ mt: 0.5, wordBreak: 'break-word' }}>
                        {change}
                      </Typography>
                    ))}
                    <Typography variant="caption" color="text.secondary">
                      {formatDate(item.date)}
                    </Typography>
                  </Box>
                  {item.children && (
                    <IconButton
                      size="small"
                      aria-label={expandedGroups.has(item.id) ? 'Collapse uploads' : 'Expand uploads'}
                      sx={{
                        transform: expandedGroups.has(item.id) ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 160ms ease',
                      }}
                    >
                      <ExpandMoreIcon />
                    </IconButton>
                  )}
                </Stack>
                {item.children && (
                  <Collapse in={expandedGroups.has(item.id)} timeout="auto" unmountOnExit>
                    <Stack spacing={1} sx={{ mt: 1.5, pl: { xs: 0, sm: 7 } }}>
                      {item.children.map((child) => (
                        <Box key={child.id} sx={{ p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
                            {child.title}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {child.subtitle}
                          </Typography>
                        </Box>
                      ))}
                    </Stack>
                  </Collapse>
                )}
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
    </Box>
  );
};

export default TripTimelineTab;
