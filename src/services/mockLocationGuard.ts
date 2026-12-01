import Geolocation from '@react-native-community/geolocation';
import { PermissionsAndroid, Platform } from 'react-native';

/**
 * Fake GPS / mock location detection.
 *
 * @react-native-community/geolocation exposes a `mocked` flag on every position:
 *  - Android: Location.isFromMockProvider() (set by "Fake GPS" apps chosen as the
 *    mock location app in Developer options)
 *  - iOS 15+: CLLocation.sourceInformation.isSimulatedBySoftware
 *
 * Any place in the app that receives a position can call `reportPosition` so the
 * blocking popup shows as soon as a mocked fix is seen anywhere.
 */

type Listener = (mocked: boolean) => void;

let mockDetected = false;
const listeners = new Set<Listener>();

const setMockDetected = (value: boolean) => {
  if (mockDetected === value) return;
  mockDetected = value;
  listeners.forEach(listener => listener(value));
};

export const isMockLocationDetected = () => mockDetected;

export const subscribeToMockLocation = (listener: Listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const isPositionMocked = (position: any): boolean =>
  Boolean(position?.mocked ?? position?.coords?.mocked);

/** Feed a position received elsewhere in the app; flags the device if it is mocked. */
export const reportPosition = (position: any) => {
  if (isPositionMocked(position)) {
    setMockDetected(true);
  }
};

const hasLocationPermission = async () => {
  if (Platform.OS !== 'android') return true;
  try {
    return (
      (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION)) ||
      (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION))
    );
  } catch {
    return false;
  }
};

let checking: Promise<boolean> | null = null;

/**
 * Takes a fresh (non-cached) fix and updates the detected state.
 * Resolves true when the location is mocked. Errors (no permission, GPS off,
 * timeout) never block the user — they resolve with the last known state.
 */
export const checkMockLocation = (): Promise<boolean> => {
  if (checking) return checking;

  checking = (async () => {
    if (!(await hasLocationPermission())) return mockDetected;

    return new Promise<boolean>(resolve => {
      Geolocation.getCurrentPosition(
        position => {
          const mocked = isPositionMocked(position);
          setMockDetected(mocked);
          resolve(mocked);
        },
        () => resolve(mockDetected),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
      );
    });
  })().finally(() => {
    checking = null;
  });

  return checking;
};
