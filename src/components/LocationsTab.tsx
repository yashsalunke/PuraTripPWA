/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Avatar, Box, Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { LocationOn as LocationIcon, MyLocation as MyLocationIcon, LocationOff as LocationOffIcon } from '@mui/icons-material';
import { collection, doc, onSnapshot, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

declare global {
  interface Window {
    google?: any;
    initPuraTripGoogleMaps?: () => void;
  }
}

interface UserProfile {
  email: string;
  name: string;
  photoURL?: string;
}

interface SharedLocation {
  id: string;
  lat: number;
  lng: number;
  accuracy?: number;
  displayName?: string;
  photoURL?: string;
  isSharing?: boolean;
  updatedAt?: Timestamp;
}

interface LocationsTabProps {
  tripId: string;
  users: Record<string, UserProfile>;
  getUserName: (email: string) => string;
}

const ACTIVE_LOCATION_MS = 2 * 60 * 1000;
const MIN_LOCATION_WRITE_MS = 10000;
const MIN_LOCATION_MOVE_METERS = 20;
let googleMapsLoader: Promise<void> | null = null;

const getLocationTime = (location: SharedLocation): number => {
  if (!location.updatedAt) return 0;
  return location.updatedAt.toMillis();
};

const getDistanceMeters = (
  from: Pick<GeolocationCoordinates, 'latitude' | 'longitude'>,
  to: Pick<GeolocationCoordinates, 'latitude' | 'longitude'>
): number => {
  const earthRadiusMeters = 6371000;
  const toRadians = (value: number) => value * Math.PI / 180;
  const latDelta = toRadians(to.latitude - from.latitude);
  const lngDelta = toRadians(to.longitude - from.longitude);
  const fromLat = toRadians(from.latitude);
  const toLat = toRadians(to.latitude);
  const haversine = Math.sin(latDelta / 2) ** 2 + Math.cos(fromLat) * Math.cos(toLat) * Math.sin(lngDelta / 2) ** 2;
  return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

const loadGoogleMaps = (apiKey: string): Promise<void> => {
  if (window.google?.maps) return Promise.resolve();
  if (googleMapsLoader) return googleMapsLoader;

  googleMapsLoader = new Promise((resolve, reject) => {
    window.initPuraTripGoogleMaps = () => resolve();
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=initPuraTripGoogleMaps`;
    script.async = true;
    script.defer = true;
    script.onerror = () => reject(new Error('Google Maps could not be loaded.'));
    document.head.appendChild(script);
  });

  return googleMapsLoader;
};

const TripLocationMap: React.FC<{ locations: SharedLocation[]; currentEmail: string; getUserName: (email: string) => string }> = ({ locations, currentEmail, getUserName }) => {
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<Record<string, any>>({});
  const lastLocationIdsRef = useRef('');
  const [mapError, setMapError] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const apiKey = import.meta.env.VITE_GOOGLE_API_KEY?.trim();
  const currentUserLocation = locations.find((location) => location.id === currentEmail);

  useEffect(() => {
    if (!apiKey) {
      setMapError('Add VITE_GOOGLE_API_KEY to enable Google Maps.');
      return;
    }

    let cancelled = false;
    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !mapElementRef.current || mapRef.current) return;
        mapRef.current = new window.google.maps.Map(mapElementRef.current, {
          center: { lat: locations[0]?.lat || 20.5937, lng: locations[0]?.lng || 78.9629 },
          zoom: 15,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          zoomControl: true,
          gestureHandling: 'greedy',
        });
        setMapReady(true);
      })
      .catch((error) => setMapError((error as Error).message));

    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !window.google?.maps) return;

    const activeIds = new Set(locations.map((location) => location.id));
    Object.entries(markersRef.current).forEach(([id, marker]) => {
      if (!activeIds.has(id)) {
        marker.setMap(null);
        delete markersRef.current[id];
      }
    });

    const bounds = new window.google.maps.LatLngBounds();
    locations.forEach((location) => {
      const position = { lat: location.lat, lng: location.lng };
      const title = location.displayName || getUserName(location.id);
      if (!markersRef.current[location.id]) {
        markersRef.current[location.id] = new window.google.maps.Marker({
          map: mapRef.current,
          position,
          title,
          label: title?.toUpperCase(),
        });
      } else {
        markersRef.current[location.id].setPosition(position);
        markersRef.current[location.id].setTitle(title);
      }
      bounds.extend(position);
    });

    const locationIds = locations.map((location) => location.id).sort().join('|');
    if (locationIds === lastLocationIdsRef.current) return;
    lastLocationIdsRef.current = locationIds;

    if (locations.length === 1) {
      mapRef.current.panTo({ lat: locations[0].lat, lng: locations[0].lng });
      mapRef.current.setZoom(16);
    } else if (locations.length > 1) {
      mapRef.current.fitBounds(bounds, 80);
    }
  }, [locations, getUserName, mapReady]);

  const recenterToCurrentUser = () => {
    if (!mapRef.current || !currentUserLocation) return;
    mapRef.current.panTo({ lat: currentUserLocation.lat, lng: currentUserLocation.lng });
    mapRef.current.setZoom(Math.max(mapRef.current.getZoom() || 16, 16));
  };

  if (mapError) return <Alert severity="warning">{mapError}</Alert>;

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" justifyContent="flex-end">
        <Button
          variant="outlined"
          size="small"
          startIcon={<MyLocationIcon />}
          onClick={recenterToCurrentUser}
          disabled={!currentUserLocation}
        >
          Recenter
        </Button>
      </Stack>
      <Box
        ref={mapElementRef}
        sx={{
          width: '100%',
          height: { xs: 380, sm: 520 },
          borderRadius: 1,
          overflow: 'hidden',
          bgcolor: 'action.hover',
        }}
      />
    </Stack>
  );
};

const LocationsTab: React.FC<LocationsTabProps> = ({ tripId, users, getUserName }) => {
  const [locations, setLocations] = useState<SharedLocation[]>([]);
  const [isSharing, setIsSharing] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  const [error, setError] = useState('');
  const watchIdRef = useRef<number | null>(null);
  const lastWriteRef = useRef<{ coords: GeolocationCoordinates; time: number } | null>(null);
  const currentEmail = auth.currentUser?.email || '';

  useEffect(() => {
    const locationsRef = collection(db, 'trips', tripId, 'locations');
    return onSnapshot(locationsRef, (snapshot) => {
      setLocations(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as SharedLocation)));
    });
  }, [tripId]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsSharing(false);
      if (currentEmail) {
        void setDoc(doc(db, 'trips', tripId, 'locations', currentEmail), {
          isSharing: false,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }
    };
  }, [tripId, currentEmail]);

  const activeLocations = useMemo(() => {
    return locations
      .filter((location) => (
        location.isSharing
        && Number.isFinite(location.lat)
        && Number.isFinite(location.lng)
        && (!location.updatedAt || clock - getLocationTime(location) <= ACTIVE_LOCATION_MS)
      ))
      .sort((a, b) => (a.displayName || getUserName(a.id)).localeCompare(b.displayName || getUserName(b.id)));
  }, [locations, clock, getUserName]);

  const stopSharing = async () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setIsSharing(false);
    lastWriteRef.current = null;
    if (currentEmail) {
      await setDoc(doc(db, 'trips', tripId, 'locations', currentEmail), {
        isSharing: false,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    }
  };

  const startSharing = () => {
    setError('');

    if (!currentEmail) {
      setError('Sign in again to share your location.');
      return;
    }

    if (!navigator.geolocation) {
      setError('Location sharing is not supported on this device.');
      return;
    }

    const currentUser = users[currentEmail];
    setIsSharing(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        const now = Date.now();
        const lastWrite = lastWriteRef.current;
        const shouldWrite = !lastWrite
          || now - lastWrite.time >= MIN_LOCATION_WRITE_MS
          || getDistanceMeters(lastWrite.coords, position.coords) >= MIN_LOCATION_MOVE_METERS;

        if (!shouldWrite) return;

        lastWriteRef.current = { coords: position.coords, time: now };
        await setDoc(doc(db, 'trips', tripId, 'locations', currentEmail), {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          displayName: currentUser?.name || currentEmail,
          photoURL: currentUser?.photoURL || auth.currentUser?.photoURL || '',
          isSharing: true,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      },
      (geoError) => {
        setIsSharing(false);
        setError(geoError.message || 'Could not access your location.');
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  };

  return (
    <Box>
      <Box sx={{ mb: { xs: 2, md: 3 } }}>
        <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
          Locations
        </Typography>
        <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: { xs: '1.35rem', sm: '1.5rem' } }}>
          <LocationIcon color="primary" />
          Live Location
        </Typography>
      </Box>

      <Card sx={{ mb: { xs: 2, md: 3 } }}>
        <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }} justifyContent="space-between">
            <Box>
              <Typography variant="h6">Share your location</Typography>
              <Typography variant="body2" color="text.secondary">
                {isSharing ? 'Your trip members can see your current location.' : 'Location is shared only after you turn it on.'}
              </Typography>
            </Box>
            <Button
              variant={isSharing ? 'outlined' : 'contained'}
              color={isSharing ? 'error' : 'primary'}
              startIcon={isSharing ? <LocationOffIcon /> : <MyLocationIcon />}
              onClick={isSharing ? stopSharing : startSharing}
              sx={{ minWidth: 168 }}
            >
              {isSharing ? 'Stop Sharing' : 'Share Location'}
            </Button>
          </Stack>
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </CardContent>
      </Card>

      {activeLocations.length === 0 ? (
        <Alert severity="info" action={<Button color="inherit" size="small" onClick={startSharing}>Share yours</Button>}>No one is sharing location right now. Share yours so the group can coordinate.</Alert>
      ) : (
        <Stack spacing={2}>
          <Card>
            <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
              <TripLocationMap locations={activeLocations} currentEmail={currentEmail} getUserName={getUserName} />
            </CardContent>
          </Card>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: { xs: 1.5, md: 2 } }}>
            {activeLocations.map((location) => (
              <Card key={location.id}>
                <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Avatar src={location.photoURL || users[location.id]?.photoURL}>
                      {getUserName(location.id)[0]?.toUpperCase()}
                    </Avatar>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography variant="h6" sx={{ fontSize: '1rem', wordBreak: 'break-word' }}>
                        {location.displayName || getUserName(location.id)}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Accuracy {Math.round(location.accuracy || 0)} m
                      </Typography>
                    </Box>
                    <Chip label="Live" color="success" size="small" variant="outlined" />
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Box>
        </Stack>
      )}
    </Box>
  );
};

export default LocationsTab;
/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
