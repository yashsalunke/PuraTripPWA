import React from 'react';
import { AppBar, Toolbar, Typography, Button, IconButton, Menu, MenuItem, Divider } from '@mui/material';
import { ArrowBack as ArrowBackIcon, Share as ShareIcon, MoreVert as MoreVertIcon, Receipt as ReceiptIcon, AttachMoney as AttachMoneyIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { auth } from '../firebase/config';

interface TripHeaderProps {
  tripName: string;
  onShare: () => void;
  onOpenAddExpense: () => void;
  onOpenAddPayment: () => void;
  onEditTripName: () => void;
  menuAnchor: null | HTMLElement;
  onMenuOpen: (event: React.MouseEvent<HTMLElement>) => void;
  onMenuClose: () => void;
  tripCreatedBy: string;
}

const TripHeader: React.FC<TripHeaderProps> = ({
  tripName,
  onShare,
  onOpenAddExpense,
  onOpenAddPayment,
  onEditTripName,
  menuAnchor,
  onMenuOpen,
  onMenuClose,
  tripCreatedBy,
}) => {
  const navigate = useNavigate();

  return (
    <>
      <AppBar
        position="fixed"
        elevation={4}
        sx={{
          background: 'linear-gradient(45deg, #E3F2FD 30%, #BBDEFB 90%)',
          color: '#1565C0',
          width: '100%',
          left: 0,
          right: 0,
          zIndex: 1100
        }}
      >
        <Toolbar sx={{ px: { xs: 2, md: 4 } }}>
          <IconButton edge="start" color="inherit" onClick={() => navigate('/')}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 'bold' }}>
            {tripName}
          </Typography>
          <Button
            color="inherit"
            startIcon={<ReceiptIcon />}
            onClick={onOpenAddExpense}
            sx={{ mr: 1, display: { xs: 'none', sm: 'flex' } }}
          >
            Add Expense
          </Button>
          <Button
            color="inherit"
            startIcon={<AttachMoneyIcon />}
            onClick={onOpenAddPayment}
            sx={{ mr: 1, display: { xs: 'none', sm: 'flex' } }}
          >
            Add Payment
          </Button>
          <IconButton color="inherit" onClick={onShare}>
            <ShareIcon />
          </IconButton>
          <IconButton color="inherit" onClick={onMenuOpen}>
            <MoreVertIcon />
          </IconButton>
        </Toolbar>
      </AppBar>

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={onMenuClose}>
        <MenuItem onClick={() => { onOpenAddExpense(); onMenuClose(); }}>
          <ReceiptIcon sx={{ mr: 1 }} /> Add Expense
        </MenuItem>
        <MenuItem onClick={() => { onOpenAddPayment(); onMenuClose(); }}>
          <AttachMoneyIcon sx={{ mr: 1 }} /> Add Payment
        </MenuItem>
        <Divider />
        <MenuItem onClick={onEditTripName}>Edit Trip Name</MenuItem>
        <MenuItem onClick={onMenuClose}>Leave Trip</MenuItem>
        {tripCreatedBy === auth.currentUser?.email && (
          <MenuItem onClick={onMenuClose}>Delete Trip</MenuItem>
        )}
      </Menu>
    </>
  );
};

export default TripHeader;