import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { colors } from '../../utils/Colors';
import {
  checkMockLocation,
  isMockLocationDetected,
  subscribeToMockLocation,
} from '../../services/mockLocationGuard';

const RECHECK_INTERVAL_MS = 30000;

const openDeveloperSettings = async () => {
  if (Platform.OS === 'android') {
    try {
      await Linking.sendIntent('android.settings.APPLICATION_DEVELOPMENT_SETTINGS');
      return;
    } catch {
      // fall through to app settings
    }
  }
  Linking.openSettings();
};

/**
 * Blocks the whole app with a non-dismissable popup while a fake / mock GPS
 * location is detected. The popup only goes away once a fresh real fix is read.
 */
const MockLocationGuard = () => {
  const [mocked, setMocked] = useState(isMockLocationDetected());
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToMockLocation(setMocked);
    void checkMockLocation();

    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active') void checkMockLocation();
    });

    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void checkMockLocation();
    }, RECHECK_INTERVAL_MS);

    return () => {
      unsubscribe();
      appStateSub.remove();
      clearInterval(interval);
    };
  }, []);

  const recheck = async () => {
    setChecking(true);
    try {
      await checkMockLocation();
    } finally {
      setChecking(false);
    }
  };

  return (
    <Modal
      visible={mocked}
      transparent
      animationType="fade"
      statusBarTranslucent
      // Hardware back must not dismiss the popup; it closes the app instead.
      onRequestClose={() => {
        if (Platform.OS === 'android') BackHandler.exitApp();
      }}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.icon}>⚠️</Text>
          <Text style={styles.title}>Fake Location Detected</Text>
          <Text style={styles.message}>
            Your device is using a fake / mock GPS location. Please turn off the fake GPS app
            {Platform.OS === 'android'
              ? ' and set "Select mock location app" to "Nothing" in Developer options'
              : ''}
            , then tap "I've turned it off" to continue using the app.
          </Text>

          <TouchableOpacity
            style={[styles.button, styles.primary]}
            onPress={recheck}
            disabled={checking}
            activeOpacity={0.8}>
            {checking ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryText}>I've turned it off</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.secondary]}
            onPress={openDeveloperSettings}
            activeOpacity={0.8}>
            <Text style={styles.secondaryText}>Open Settings</Text>
          </TouchableOpacity>

          {Platform.OS === 'android' && (
            <TouchableOpacity onPress={() => BackHandler.exitApp()} style={styles.exit}>
              <Text style={styles.exitText}>Exit App</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  icon: { fontSize: 40, marginBottom: 8 },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#C62828',
    marginBottom: 12,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: '#333',
    textAlign: 'center',
    marginBottom: 20,
  },
  button: {
    width: '100%',
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  primary: { backgroundColor: colors.blue },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  secondary: { borderWidth: 1, borderColor: colors.blue },
  secondaryText: { color: colors.blue, fontSize: 15, fontWeight: '600' },
  exit: { marginTop: 14, padding: 6 },
  exitText: { color: '#777', fontSize: 14 },
});

export default MockLocationGuard;
