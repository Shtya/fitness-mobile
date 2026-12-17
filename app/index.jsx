import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import AppNavigator from '../screens/AppNavigator';
import { GlobalProvider } from '../components/atoms/GlobalProvider';
import SecureStore from '../helpers/secureStore';
import { fetchCurrentUser } from '../helpers/currentUser';
import BarbellLoader from '../components/startup/BarbellLoader';
import { PLATFORM_HEADER } from '../helpers/brandTheme';
import { UI } from '../helpers/theme';
import { useTenantTheme } from '../context/TenantThemeContext';

/** Past this, the opening screen offers a retry instead of looping on. */
const STALL_MS = 10000;
/** The logo's animation has started by then; building the email step does not hold it up. */
const PREPARE_MS = 250;

/**
 * Cold-start gate, behind the opening animation:
 * 1) Tokens + online → validate /auth/me (session rejected → email step)
 * 2) Tokens + offline, or server unreachable → allow into app (cache / later 401)
 * 3) No session → email step, always in the platform blue
 */
export default function IndexPage() {
	const { themeKey, assets } = useTenantTheme();
	const [hasSession, setHasSession] = useState(null);
	const [target, setTarget] = useState(null); // 'app' | 'auth'
	const [stalled, setStalled] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [revealed, setRevealed] = useState(false);
	const [lifted, setLifted] = useState(false);
	const [mountApp, setMountApp] = useState(false);
	const [appDrawn, setAppDrawn] = useState(false);

	useEffect(() => {
		let mounted = true;
		const stall = setTimeout(() => mounted && setStalled(true), STALL_MS);
		const finish = next => {
			if (!mounted) return;
			clearTimeout(stall);
			setStalled(false);
			setTarget(next);
		};
		(async () => {
			try {
				const { accessToken, refreshToken } = await SecureStore.getTokens();
				if (!mounted) return;
				const signedIn = !!(accessToken && refreshToken);
				setHasSession(signedIn);

				if (signedIn) {
					const net = await NetInfo.fetch();
					const online = !!net.isConnected && net.isInternetReachable !== false;
					if (online) {
						try {
							await fetchCurrentUser({ silentErrors: true });
							finish('app');
						} catch {
							// A rejected session clears its tokens; anything else is a connection problem.
							const left = await SecureStore.getTokens();
							finish(left.accessToken && left.refreshToken ? 'app' : 'auth');
						}
						return;
					}
					finish('app');
					return;
				}

				if (accessToken) await SecureStore.clearTokens();
				finish('auth');
			} catch {
				setHasSession(current => current ?? false);
				finish('auth');
			}
		})();
		return () => {
			mounted = false;
			clearTimeout(stall);
		};
	}, [attempt]);

	const onLifted = useCallback(() => setLifted(true), []);
	const onDone = useCallback(() => setRevealed(true), []);
	const onAppDrawn = useCallback(() => setAppDrawn(true), []);

	// The email step is built behind the logo, so it is there the moment the bar is off.
	useEffect(() => {
		if (target !== 'auth') return undefined;
		const timer = setTimeout(() => router.prefetch('/TenantDiscoveryScreen'), PREPARE_MS);
		return () => clearTimeout(timer);
	}, [target]);

	// The email step is on the same blue: it takes over as soon as the bar is off.
	useEffect(() => {
		if (lifted && target === 'auth') router.replace('/TenantDiscoveryScreen');
	}, [lifted, target]);

	// Building the app is heavy; start it a moment after "ready", so the lift has begun first.
	useEffect(() => {
		if (target !== 'app') return undefined;
		const timer = setTimeout(() => setMountApp(true), 120);
		return () => clearTimeout(timer);
	}, [target]);

	const retry = useCallback(() => {
		setStalled(false);
		setAttempt(n => n + 1);
	}, []);

	// The coach's look only for someone signed in; a first open and the email step stay platform blue.
	const branded = hasSession === true;
	const loader = (
		<BarbellLoader
			known={hasSession !== null}
			colors={branded ? UI.headerColors : PLATFORM_HEADER}
			ink={branded ? UI.onHeader : '#ffffff'}
			logo={branded && (!assets.isPlatformBrand || !!assets.loadingLogo)}
			logoUri={branded ? assets.loadingLogo : undefined}
			ready={!!target}
			stalled={stalled}
			onRetry={retry}
			onLifted={onLifted}
			fadeOut={appDrawn}
			onDone={onDone}
		/>
	);

	// One tree for every phase, so the animation is never remounted mid-way.
	// The app is drawn under the gradient, which fades only once it has been drawn: no empty frame.
	return (
		<View style={{ flex: 1, backgroundColor: target === 'app' ? undefined : PLATFORM_HEADER[1] }}>
			{mountApp ? (
				<GlobalProvider>
					{/* Keyed so every screen is redrawn when the organization's look changes. */}
					<AppNavigator key={themeKey} barReady={revealed} />
					<Drawn onDrawn={onAppDrawn} />
				</GlobalProvider>
			) : null}
			{/* Above everything: on Android an elevated tab bar would otherwise draw through it. */}
			{target === 'app' && revealed ? null : <View style={[StyleSheet.absoluteFill, { zIndex: 100, elevation: 100 }]}>{loader}</View>}
		</View>
	);
}

/** Its effect runs once everything before it has been committed: the app is on screen. */
function Drawn({ onDrawn }) {
	useEffect(() => {
		const frame = requestAnimationFrame(onDrawn);
		return () => cancelAnimationFrame(frame);
	}, [onDrawn]);
	return null;
}
