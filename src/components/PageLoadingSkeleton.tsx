import { Box, Card, CardContent, Skeleton, Stack } from '@mui/material';

const PageLoadingSkeleton = () => <Box sx={{ minHeight: '60vh', p: { xs: 2, sm: 4 } }} role="status" aria-label="Loading content"><Stack spacing={2} sx={{ maxWidth: 900, mx: 'auto' }}><Skeleton variant="text" width="35%" height={32} /><Skeleton variant="text" width="60%" height={48} /><Card><CardContent><Skeleton variant="rounded" height={120} /><Skeleton variant="text" width="70%" /><Skeleton variant="text" width="48%" /></CardContent></Card><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' }, gap: 2 }}><Card><CardContent><Skeleton height={90} /></CardContent></Card><Card><CardContent><Skeleton height={90} /></CardContent></Card></Box></Stack></Box>;

export default PageLoadingSkeleton;
