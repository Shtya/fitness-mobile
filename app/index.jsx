import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, Image } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import AppNavigator from '../screens/AppNavigator';
import { GlobalProvider } from '../components/atoms/GlobalProvider';
import SecureStore from '../helpers/secureStore';
import apiClient from '../helpers/apiClient';
import { COLORS } from '../helpers/theme';
import { BRAND_APP_ICON } from '../helpers/brandAssets';

const TENANT_KEY = '@so7bafit_tenant_branding_v1';

/**
 * Cold-start gate:
 * 1) Tokens + online → validate /auth/me (invalid session → Auth)
 * 2) Tokens + offline → allow into app (cache / later 401)
 * 3) No session + tenant cache → AuthScreen
 * 4) No session + no tenant → Tenant Discovery
 */
export default function IndexPage() {
	const [bootDone, setBootDone] = useState(false);
	const [isAuthed, setIsAuthed] = useState(false);

	useEffect(() => {
		let mounted = true;
		(async () => {
			try {
				const tenantRaw = await AsyncStorage.getItem(TENANT_KEY);
				const { accessToken, refreshToken } = await SecureStore.getTokens();
				if (!mounted) return;

				if (accessToken && refreshToken) {
					const net = await NetInfo.fetch();
					const online = !!net.isConnected && net.isInternetReachable !== false;

					if (online) {
						try {
							await apiClient.get('/auth/me', { silentErrors: true });
							if (!mounted) return;
							setIsAuthed(true);
							return;
						} catch {
							// forceLogout may already have cleared tokens; fall through to auth.
							if (!mounted) return;
							setIsAuthed(false);
							router.replace(tenantRaw ? '/AuthScreen' : '/TenantDiscoveryScreen');
							return;
						}
					}

					setIsAuthed(true);
					return;
				}

				if (accessToken) await SecureStore.clearTokens();
				if (!mounted) return;

				setIsAuthed(false);
				router.replace(tenantRaw ? '/AuthScreen' : '/TenantDiscoveryScreen');
			} catch {
				if (mounted) {
					setIsAuthed(false);
					router.replace('/TenantDiscoveryScreen');
				}
			} finally {
				if (mounted) setBootDone(true);
			}
		})();
		return () => {
			mounted = false;
		};
	}, []);

	if (!bootDone || !isAuthed) {
		return (
			<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }}>
				<Image source={BRAND_APP_ICON} style={{ width: 112, height: 112, borderRadius: 24 }} resizeMode="contain" />
				<ActivityIndicator size="large" color={COLORS.primary[600]} style={{ marginTop: 28 }} />
			</View>
		);
	}

	return (
		<GlobalProvider>
			<AppNavigator />
		</GlobalProvider>
	);
}
