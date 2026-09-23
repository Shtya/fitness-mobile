import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
	View,
	Text,
	TextInput,
	TouchableOpacity,
	KeyboardAvoidingView,
	Keyboard,
	Platform,
	ScrollView,
	ActivityIndicator,
	StatusBar,
	AppState,
	Alert,
	Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import Animated, {
	useSharedValue,
	useAnimatedStyle,
	withSpring,
	withTiming,
	withSequence,
	withRepeat,
	withDelay,
	FadeInDown,
	Easing as RE,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import {
	Mail,
	Lock,
	Eye,
	EyeOff,
	ArrowRight,
	ArrowLeft,
	WifiOff,
	AlertCircle,
	Apple,
	Dumbbell,
	Users,
	ChevronLeft,
	ChevronRight,
	Shield,
} from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import apiClient from '../helpers/apiClient';
import SecureStore from '../helpers/secureStore';
import CacheManager from '../helpers/cacheManager';
import { saveUser } from '../screens/workouts/useUser';
import { useTranslation } from '../helpers/i18n';
import { SPACING, getFontObject } from '../helpers/theme';
import { discoverTenantByEmail, useTenantTheme } from '../context/TenantThemeContext';
import { buildAuthTokens } from '../helpers/brandTokens';
import BrandLogo from '../components/atoms/BrandLogo';
import { privacyPolicyUrl, termsOfServiceUrl } from '../helpers/legal';

/**
 * Brand tokens for auth UI. Replaced (never mutated) when tenant branding loads.
 */
let T = buildAuthTokens();

const SCREEN_BG = '#F7F9FC';
const SHEET_BG = '#F7F9FC';

const AuthAPI = {
	async login(email, password, extra = {}) {
		const { data } = await apiClient.post('/auth/login', { email, password, ...extra }, { silentErrors: true });
		return data;
	},
	async getMe() {
		const { data } = await apiClient.get('/auth/me');
		return data;
	},
};

function validate(email, password, t) {
	const e = {};
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || '').trim())) e.email = t('auth.errors.invalidEmail');
	if (!(password || '').trim()) e.password = t('auth.errors.passwordRequired');
	return e;
}

function getPostLoginPath(role) {
	const r = (role || '').toString().toLowerCase();
	if (r === 'admin' || r === 'coach' || r === 'client') return '/';
	return '/';
}

function useShake() {
	const x = useSharedValue(0);
	const shake = useCallback(() => {
		x.value = withSequence(
			withTiming(10, { duration: 48 }),
			withTiming(-10, { duration: 48 }),
			withTiming(6, { duration: 48 }),
			withTiming(-4, { duration: 48 }),
			withTiming(0, { duration: 48 }),
		);
	}, [x]);
	return { shake, shakeStyle: useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] })) };
}

function SkeletonBone({ w, h, r = 8, mt = 0 }) {
	const o = useSharedValue(0.25);
	useEffect(() => {
		o.value = withRepeat(withSequence(withTiming(0.65, { duration: 750 }), withTiming(0.25, { duration: 750 })), -1);
	}, []);
	return (
		<Animated.View
			style={[{ width: w, height: h, borderRadius: r, backgroundColor: 'rgba(255,255,255,0.22)', marginTop: mt }, useAnimatedStyle(() => ({ opacity: o.value }))]}
		/>
	);
}

function LoadingScreen({ isRTL, topH }) {
	const dir = isRTL ? 'row-reverse' : 'row';
	return (
		<View style={{ flex: 1, backgroundColor: SCREEN_BG }}>
			<LinearGradient colors={['#2F55D4', '#2748B8', '#1A3591']} style={{ height: topH || 360, padding: 24, paddingTop: 56, justifyContent: 'space-between' }}>
				<View style={{ flexDirection: dir, alignItems: 'center', gap: 12 }}>
					<SkeletonBone w={50} h={50} r={25} />
					<View style={{ flex: 1, gap: 8, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
						<SkeletonBone w={140} h={16} r={8} />
						<SkeletonBone w={100} h={10} r={5} />
					</View>
					<SkeletonBone w={38} h={38} r={12} />
				</View>
				<View style={{ gap: 10 }}>
					<SkeletonBone w={90} h={12} r={6} />
					<SkeletonBone w='78%' h={28} r={8} />
					<SkeletonBone w='55%' h={14} r={6} />
					<View style={{ flexDirection: dir, gap: 10, marginTop: 8 }}>
						{[0, 1, 2].map(i => (
							<SkeletonBone key={i} w='30%' h={78} r={16} />
						))}
					</View>
				</View>
			</LinearGradient>
			<View style={{ marginTop: -12, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: SHEET_BG, padding: 24, flex: 1 }}>
				<View style={{ flexDirection: dir, justifyContent: 'space-between', marginBottom: 20 }}>
					<View style={{ gap: 8, flex: 1, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
						<SkeletonBone w={140} h={24} r={8} />
						<SkeletonBone w={180} h={12} r={5} />
					</View>
					<SkeletonBone w={90} h={34} r={10} />
				</View>
				<SkeletonBone w='100%' h={50} r={14} mt={8} />
				<SkeletonBone w='100%' h={50} r={14} mt={16} />
				<SkeletonBone w='100%' h={54} r={16} mt={22} />
			</View>
		</View>
	);
}

function StatCard({ icon: Icon, value, label, isRTL }) {
	return (
		<View
			style={{
				flex: 1,
				minWidth: 0,
				borderRadius: 16,
				borderWidth: 1,
				borderColor: 'rgba(255,255,255,0.22)',
				backgroundColor: 'rgba(255,255,255,0.16)',
				paddingTop: 14,
				paddingBottom: 13,
				paddingHorizontal: 8,
				alignItems: 'center',
				minHeight: 92,
				justifyContent: 'center',
			}}>
			<Icon size={18} color='#BFE0FF' strokeWidth={2.2} style={{ marginBottom: 8 }} />
			<Text
				style={[
					getFontObject('800', isRTL),
					{
						fontSize: 20,
						color: '#fff',
						lineHeight: 24,
						letterSpacing: -0.3,
						textAlign: 'center',
					},
				]}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.75}>
				{value}
			</Text>
			<Text
				style={[
					getFontObject('600', isRTL),
					{
						fontSize: 11,
						color: '#C8DBFF',
						marginTop: 4,
						textAlign: 'center',
					},
				]}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.8}>
				{label}
			</Text>
		</View>
	);
}

function AuthBrandAvatar({ name, size = 46, logoUri = null }) {
	const ringPad = Math.max(3, Math.round(size * 0.09));

	return (
		<View style={{ position: 'relative', flexShrink: 0 }}>
			<View
				style={{
					padding: ringPad,
					backgroundColor: 'rgba(255,255,255,0.16)',
					borderRadius: 999,
					borderWidth: 1.3,
					borderTopColor: 'rgba(255,255,255,0.5)',
					borderStartColor: 'rgba(255,255,255,0.38)',
					borderBottomColor: 'rgba(15,48,120,0.4)',
					borderEndColor: 'rgba(15,48,120,0.3)',
					shadowColor: T.blueDeep || '#1A3591',
					shadowOpacity: 0.4,
					shadowRadius: 6,
					shadowOffset: { width: 2, height: 3 },
					elevation: 6,
				}}>
				<BrandLogo
					uri={logoUri}
					size={size}
					borderRadius={size / 2}
					fallbackName={name}
					showFallbackInitial={false}
				/>
			</View>
			<View
				style={{
					position: 'absolute',
					bottom: 1,
					end: 1,
					width: Math.round(size * 0.28),
					height: Math.round(size * 0.28),
					borderRadius: 99,
					backgroundColor: '#A3E635',
					borderWidth: 2,
					borderColor: '#fff',
				}}
			/>
		</View>
	);
}

function TopPanel({ isRTL, t, insets, appName = 'So7baFit', logoUri = null, onBack }) {
	const waveY = useSharedValue(0);
	const logoO = useSharedValue(0);

	useEffect(() => {
		logoO.value = withTiming(1, { duration: 360 });
		waveY.value = withRepeat(
			withSequence(withTiming(-4, { duration: 2800, easing: RE.inOut(RE.ease) }), withTiming(0, { duration: 2800, easing: RE.inOut(RE.ease) })),
			-1,
		);
	}, []);

	const logoStyle = useAnimatedStyle(() => ({ opacity: logoO.value }));
	const waveStyle = useAnimatedStyle(() => ({ transform: [{ translateY: waveY.value }] }));

	const heroColors = [T.blue || '#2F55D4', T.blueDark || '#2748B8', T.blueDeep || '#1A3591'];

	return (
		<View style={{ flex: 1, minHeight: 300, overflow: 'hidden' }}>
			<LinearGradient colors={heroColors} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 }} />

			{/* Soft radial washes */}
			<View
				style={{
					position: 'absolute',
					width: 280,
					height: 220,
					top: -40,
					start: -40,
					borderRadius: 140,
					backgroundColor: 'rgba(96,198,249,0.35)',
				}}
			/>
			<View
				style={{
					position: 'absolute',
					width: 260,
					height: 260,
					top: -60,
					end: -80,
					borderRadius: 130,
					backgroundColor: 'rgba(255,255,255,0.16)',
				}}
			/>

			{/* Subtle grid dots */}
			{Array.from({ length: 18 }).map((_, i) => (
				<View
					key={i}
					style={{
						position: 'absolute',
						top: 48 + (i % 6) * 28,
						start: 20 + Math.floor(i / 6) * 28,
						width: 1.5,
						height: 1.5,
						borderRadius: 1,
						backgroundColor: 'rgba(255,255,255,0.22)',
						opacity: 0.7,
					}}
				/>
			))}

			{/* Top cluster (coach + headline) · Stats — space-between fills remaining hero height */}
			<View
				style={{
					flex: 1,
					paddingTop: Math.max(insets.top, 12) + 10,
					paddingHorizontal: 22,
					paddingBottom: 32,
					justifyContent: 'space-between',
				}}>
				{/* Top: coach + "Achieve your goals" pulled up together */}
				<View>
					<Animated.View
						style={[
							logoStyle,
							{
								flexDirection: isRTL ? 'row-reverse' : 'row',
								alignItems: 'center',
								justifyContent: 'space-between',
							},
						]}>
						<View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
							<AuthBrandAvatar name={appName} size={46} logoUri={logoUri} />

							<View style={{ flex: 1, minWidth: 0 }}>
								<Text
									style={[
										getFontObject('700', isRTL),
										{ fontSize: 15, color: '#fff', lineHeight: 19, textAlign: isRTL ? 'right' : 'left' },
									]}
									numberOfLines={1}>
									{appName}
								</Text>
								<View
									style={{
										flexDirection: isRTL ? 'row-reverse' : 'row',
										alignItems: 'center',
										gap: 5,
										marginTop: 2,
									}}>
									<View
										style={{
											width: 5,
											height: 5,
											borderRadius: 2.5,
											backgroundColor: '#34D399',
											shadowColor: '#34D399',
											shadowOpacity: 0.9,
											shadowRadius: 4,
											shadowOffset: { width: 0, height: 0 },
										}}
									/>
									<Text style={[getFontObject('500', isRTL), { fontSize: 11.5, color: '#CFE1FF' }]} numberOfLines={1}>
										{t('auth.brandTagline')}
									</Text>
								</View>
							</View>
						</View>

						{typeof onBack === 'function' ? (
							<TouchableOpacity
								onPress={onBack}
								activeOpacity={0.8}
								hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
								accessibilityRole='button'
								accessibilityLabel={t('auth.backToDiscovery')}
								style={{
									width: 38,
									height: 38,
									borderRadius: 12,
									backgroundColor: 'rgba(255,255,255,0.16)',
									borderWidth: 1,
									borderColor: 'rgba(255,255,255,0.24)',
									alignItems: 'center',
									justifyContent: 'center',
									marginStart: 10,
								}}>
								{isRTL ? <ChevronLeft size={20} color='#fff' strokeWidth={2.4} /> : <ChevronRight size={20} color='#fff' strokeWidth={2.4} />}
							</TouchableOpacity>
						) : null}
					</Animated.View>

					<Animated.View style={[waveStyle, { marginTop: 28 }]}>
						<Animated.View entering={FadeInDown.delay(80).duration(360)} style={{ alignItems: 'center' }}>
							<Text
								style={[
									getFontObject('800', isRTL),
									{
										fontSize: 34,
										lineHeight: 42,
										color: '#fff',
										letterSpacing: -0.6,
										textAlign: 'center',
									},
								]}
								numberOfLines={1}
								adjustsFontSizeToFit
								minimumFontScale={0.7}>
								{t('auth.heroTitleLead')} <Text style={{ color: '#BFE0FF' }}>{t('auth.heroTitleAccent')}</Text>
							</Text>
							<Text
								style={[
									getFontObject('800', isRTL),
									{
										fontSize: 34,
										lineHeight: 42,
										color: '#fff',
										letterSpacing: -0.6,
										textAlign: 'center',
									},
								]}
								numberOfLines={1}
								adjustsFontSizeToFit
								minimumFontScale={0.7}>
								{t('auth.heroTitleTail')}
							</Text>
							{/* Soft accent underline under the headline */}
							<View
								style={{
									marginTop: 14,
									width: 44,
									height: 3,
									borderRadius: 2,
									backgroundColor: 'rgba(191,224,255,0.75)',
								}}
							/>
							<Text
								style={[
									getFontObject('400', isRTL),
									{
										marginTop: 14,
										fontSize: 14.5,
										color: '#D9E6FF',
										lineHeight: 22,
										maxWidth: 300,
										textAlign: 'center',
										opacity: 0.95,
									},
								]}>
								{t('auth.heroSubtitle')}
							</Text>
						</Animated.View>
					</Animated.View>
				</View>

				{/* Bottom of hero: stats — pushed down by remaining space */}
				<View
					style={{
						flexDirection: isRTL ? 'row-reverse' : 'row',
						gap: 12,
						marginTop: 8,
					}}>
					<StatCard icon={Users} value='+100' label={t('auth.hero.clients')} isRTL={isRTL} />
					<StatCard icon={Apple} value='+50' label={t('auth.hero.nutritionPrograms')} isRTL={isRTL} />
					<StatCard icon={Dumbbell} value='+35' label={t('auth.hero.exercisePrograms')} isRTL={isRTL} />
				</View>
			</View>
		</View>
	);
}

function LangToggle({ locale, setLocale }) {
	const PILL = 50;
	const tx = useSharedValue(locale === 'en' ? 2 : PILL + 2);
	useEffect(() => {
		tx.value = withSpring(locale === 'en' ? 2 : PILL + 2, { damping: 24, stiffness: 320 });
	}, [locale]);
	const slideStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));

	return (
		<View
			style={{
				width: 106,
				height: 34,
				padding: 3,
				flexDirection: 'row',
				overflow: 'hidden',
				backgroundColor: '#EAEEF6',
				borderRadius: 10,
				borderWidth: 1,
				borderColor: '#DCE2EE',
			}}>
			<Animated.View
				style={[
					slideStyle,
					{
						position: 'absolute',
						top: 3,
						bottom: 3,
						width: PILL,
						borderRadius: 8,
						overflow: 'hidden',
					},
				]}>
				<LinearGradient colors={[T.blue || '#3B6BE8', T.blueDark || '#274FC7']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
			</Animated.View>
			{['en', 'ar'].map(lang => (
				<TouchableOpacity key={lang} onPress={() => setLocale(lang)} style={{ width: PILL + 2, alignItems: 'center', justifyContent: 'center', zIndex: 1 }}>
					<Text
						style={[
							getFontObject(locale === lang ? '700' : '500'),
							{ fontSize: 11, color: locale === lang ? '#fff' : '#7A8399' },
						]}>
						{lang === 'ar' ? 'عربي' : 'EN'}
					</Text>
				</TouchableOpacity>
			))}
		</View>
	);
}

function InputField({
	label,
	placeholder,
	value,
	onChangeText,
	onBlur,
	onFocus,
	error,
	secureTextEntry,
	keyboardType = 'default',
	autoComplete,
	textContentType,
	rightIcon,
	Icon,
	onSubmitEditing,
	inputRef,
	isRTL,
}) {
	const [focused, setFocused] = useState(false);
	const { shake, shakeStyle } = useShake();

	useEffect(() => {
		if (error) shake();
	}, [error, shake]);

	const borderColor = error ? T.error : focused ? T.blue || '#3B6BE8' : '#DDE3EF';
	const iconColor = error ? T.error : focused ? T.blue || '#2E5BE0' : '#8A93AB';

	return (
		<View style={{ marginTop: 18 }}>
			{label ? (
				<Text
					style={[
						getFontObject('600', isRTL),
						{
							fontSize: 11.5,
							color: '#58607A',
							marginBottom: 7,
							letterSpacing: 0.2,
							textAlign: isRTL ? 'right' : 'left',
						},
					]}>
					{label}
				</Text>
			) : null}

			<Animated.View style={shakeStyle}>
				<View
					style={{
						flexDirection: isRTL ? 'row-reverse' : 'row',
						alignItems: 'center',
						height: 50,
						paddingHorizontal: 14,
						backgroundColor: '#fff',
						borderWidth: 1,
						borderColor,
						borderRadius: 14,
					}}>
					{Icon ? <Icon size={17} color={iconColor} strokeWidth={2} /> : null}
					<TextInput
						ref={inputRef}
						style={[
							getFontObject('500', isRTL),
							{
								flex: 1,
								fontSize: 14,
								color: '#10162B',
								paddingVertical: 12,
								paddingHorizontal: 10,
								textAlign: isRTL ? 'right' : 'left',
								writingDirection: isRTL ? 'rtl' : 'ltr',
							},
						]}
						placeholder={placeholder}
						placeholderTextColor='#A6ADC1'
						value={value}
						onChangeText={onChangeText}
						onFocus={() => {
							setFocused(true);
							onFocus?.();
						}}
						onBlur={() => {
							setFocused(false);
							onBlur?.();
						}}
						secureTextEntry={secureTextEntry}
						keyboardType={keyboardType}
						autoCapitalize='none'
						autoCorrect={false}
						autoComplete={autoComplete}
						textContentType={textContentType}
						onSubmitEditing={onSubmitEditing}
						returnKeyType={onSubmitEditing ? 'next' : 'done'}
						blurOnSubmit={false}
					/>
					{rightIcon ? rightIcon : null}
				</View>
			</Animated.View>

			{error && error.trim() ? (
				<View
					style={{
						flexDirection: isRTL ? 'row-reverse' : 'row',
						alignItems: 'center',
						gap: 5,
						marginTop: 6,
					}}>
					<AlertCircle size={12} color={T.error} strokeWidth={2.5} />
					<Text style={[getFontObject('600', isRTL), { fontSize: 12, color: T.error, textAlign: isRTL ? 'right' : 'left', flex: 1 }]}>{error}</Text>
				</View>
			) : null}
		</View>
	);
}

function PrimaryButton({ label, onPress, loading, disabled, isRTL }) {
	return (
		<TouchableOpacity
			onPress={onPress}
			disabled={disabled || loading}
			activeOpacity={0.85}
			style={{
				marginTop: 22,
				height: 54,
				borderRadius: 16,
				backgroundColor: disabled || loading ? '#C8D1E8' : T.blue || '#2F55D4',
				flexDirection: isRTL ? 'row-reverse' : 'row',
				alignItems: 'center',
				justifyContent: 'center',
				gap: 8,
				opacity: disabled ? 0.5 : 1,
			}}>
			{loading ? (
				<ActivityIndicator color='#fff' size='small' />
			) : (
				<>
					<Text style={[getFontObject('700', isRTL), { fontSize: 15.5, color: '#fff' }]}>{label}</Text>
					{isRTL ? <ArrowLeft size={16} color='#fff' strokeWidth={2.5} /> : <ArrowRight size={16} color='#fff' strokeWidth={2.5} />}
				</>
			)}
		</TouchableOpacity>
	);
}

function AlertBanner({ icon: BannerIcon, message, type = 'error', isRTL }) {
	const isErr = type === 'error';
	const color = isErr ? T.error : T.warn;
	return (
		<Animated.View
			entering={FadeInDown.duration(220)}
			style={{
				flexDirection: isRTL ? 'row-reverse' : 'row',
				alignItems: 'flex-start',
				gap: SPACING[3],
				marginBottom: SPACING[3],
				paddingHorizontal: SPACING[4],
				paddingVertical: SPACING[3],
				backgroundColor: isErr ? '#FFF5F5' : '#FFFBEB',
				borderRadius: 14,
				borderWidth: 1,
				borderColor: isErr ? '#FECACA' : '#FDE68A',
			}}>
			<BannerIcon size={16} color={color} strokeWidth={2.2} style={{ marginTop: 1 }} />
			<Text style={[getFontObject('600', isRTL), { flex: 1, fontSize: 13, color, lineHeight: 19, textAlign: isRTL ? 'right' : 'left' }]}>{message}</Text>
		</Animated.View>
	);
}

export default function AuthScreen() {
	const insets = useSafeAreaInsets();
	const { t, locale, setLocale, isRTL } = useTranslation();
	const { appName, clearTenant, colors, refreshBranding, setTenantBranding, assets } = useTenantTheme();
	T = buildAuthTokens(colors);
	const params = useLocalSearchParams();
	const prefillEmail = typeof params?.email === 'string' ? params.email : Array.isArray(params?.email) ? params.email[0] : '';

	const handleBackToDiscovery = useCallback(async () => {
		await clearTenant();
		router.replace('/TenantDiscoveryScreen');
	}, [clearTenant]);

	const [email, setEmail] = useState(prefillEmail || '');
	const [password, setPassword] = useState('');
	const [showPw, setShowPw] = useState(false);
	const [fieldErrors, setFieldErrors] = useState({});
	const [apiError, setApiError] = useState(null);
	const [loading, setLoading] = useState(false);
	const [initializing, setInitializing] = useState(true);
	const [isOffline, setIsOffline] = useState(false);
	const [keyboardHeight, setKeyboardHeight] = useState(0);
	const emailRef = useRef(null);
	const passwordRef = useRef(null);
	const scrollRef = useRef(null);
	const formAnchorY = useRef(0);

	useEffect(() => {
		if (prefillEmail) setEmail(prefillEmail);
	}, [prefillEmail]);

	const sheetY = useSharedValue(48);
	const sheetO = useSharedValue(0);

	useEffect(() => {
		sheetY.value = withDelay(160, withSpring(0, { damping: 22, stiffness: 160 }));
		sheetO.value = withDelay(160, withTiming(1, { duration: 340 }));
	}, []);

	const sheetStyle = useAnimatedStyle(() => ({
		opacity: sheetO.value,
		transform: [{ translateY: sheetY.value }],
	}));

	useEffect(() => {
		const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
		const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
		const showSub = Keyboard.addListener(showEvent, event => {
			setKeyboardHeight(event?.endCoordinates?.height || 0);
		});
		const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
		return () => {
			showSub.remove();
			hideSub.remove();
		};
	}, []);

	const scrollFocusedFieldIntoView = useCallback((offsetInsideForm = 0) => {
		requestAnimationFrame(() => {
			const y = Math.max(0, formAnchorY.current + offsetInsideForm - 24);
			scrollRef.current?.scrollTo({ y, animated: true });
		});
	}, []);

	useEffect(() => {
		const u = NetInfo.addEventListener(s => setIsOffline(!s.isConnected));
		return u;
	}, []);

	useEffect(() => {
		const sub = AppState.addEventListener('change', s => {
			if (s === 'active') NetInfo.fetch().then(n => setIsOffline(!n.isConnected));
		});
		return () => sub.remove();
	}, []);

	useEffect(() => {
		let dead = false;
		(async () => {
			try {
				const { accessToken, refreshToken } = await SecureStore.getTokens();
				if (!accessToken || !refreshToken || dead) return;
				const cached = await CacheManager.get('current_user');
				if (cached?.data && !dead) {
					router.replace(getPostLoginPath(cached.data?.role));
					return;
				}
				const user = await AuthAPI.getMe();
				if (!dead) {
					await saveUser(user);
					router.replace(getPostLoginPath(user?.role));
				}
			} catch {
			} finally {
				if (!dead) setInitializing(false);
			}
		})();
		return () => {
			dead = true;
		};
	}, []);

	const handleEmailChange = useCallback(v => {
		setEmail(v);
		setFieldErrors(p => (p.email ? { ...p, email: undefined } : p));
		setApiError(null);
	}, []);

	const handlePasswordChange = useCallback(v => {
		setPassword(v);
		setFieldErrors(p => (p.password ? { ...p, password: undefined } : p));
		setApiError(null);
	}, []);

	const handleEmailBlur = useCallback(() => {
		if (!email.trim()) return;
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
			setFieldErrors(prev => ({ ...prev, email: t('auth.errors.invalidEmail') }));
		}
	}, [email, t]);

	const handlePasswordBlur = useCallback(() => {
		if (!password.trim()) {
			setFieldErrors(prev => ({ ...prev, password: t('auth.errors.passwordRequired') }));
		}
	}, [password, t]);

	const handleLogin = useCallback(async () => {
		setApiError(null);
		const errs = validate(email, password, t);
		if (Object.keys(errs).length) {
			setFieldErrors(errs);
			return;
		}
		setFieldErrors({});
		if (isOffline) {
			setApiError(t('auth.errors.noInternet'));
			return;
		}
		setLoading(true);
		try {
			let discoveryToken = null;
			let tenantId = null;
			let hasTenantCache = false;
			try {
				const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
				const raw = await AsyncStorage.getItem('@so7bafit_tenant_branding_v1');
				if (raw) {
					const parsed = JSON.parse(raw);
					discoveryToken = parsed?.discoveryToken || null;
					tenantId = parsed?.tenant?.id || null;
					hasTenantCache = true;
				}
			} catch {}

			let session;
			try {
				session = await AuthAPI.login(email.trim(), password, {
					...(discoveryToken ? { discoveryToken } : {}),
					...(tenantId ? { tenantId } : {}),
				});
			} catch (loginError) {
				// Email belongs to another organization — switch to it and retry once.
				if (loginError?.response?.status !== 403) throw loginError;

				let discovered = null;
				try {
					discovered = await discoverTenantByEmail(email.trim());
				} catch {
					throw loginError;
				}
				if (!discovered?.found) throw loginError;

				await setTenantBranding(discovered, discovered.discoveryToken || null);
				hasTenantCache = true;
				session = await AuthAPI.login(email.trim(), password, {
					...(discovered.discoveryToken ? { discoveryToken: discovered.discoveryToken } : {}),
					...(discovered.tenant?.id ? { tenantId: discovered.tenant.id } : {}),
				});
			}

			const { accessToken, refreshToken, user } = session;
			if (!accessToken || !refreshToken) throw new Error('no tokens');
			if (!(await SecureStore.saveTokens(accessToken, refreshToken))) throw new Error('save failed');
			await saveUser(user);
			// Discovery may have been skipped — hydrate tenant branding from the session
			// so tenant headers and the cold-start gate have it on the next launch.
			if (!hasTenantCache) {
				try {
					await refreshBranding();
				} catch {}
			}
			router.replace(getPostLoginPath(user?.role));
		} catch (err) {
			if (err._offline) {
				setApiError(t('auth.errors.noInternet'));
				return;
			}
			const s = err?.response?.status;
			const msg = err?.response?.data?.message || '';
			if (s === 401) {
				const low = msg.toLowerCase();
				setApiError(
					low.includes('pending')
						? t('auth.errors.accountPending')
						: low.includes('suspended')
							? t('auth.errors.accountSuspended')
							: t('auth.errors.invalidCredentials'),
				);
				setFieldErrors({ email: ' ', password: ' ' });
			} else if (s === 403) {
				setApiError(t('auth.errors.wrongOrganization'));
			} else if (s >= 500) {
				setApiError(t('auth.errors.serverError'));
			} else {
				setApiError(msg || t('auth.errors.loginFailed'));
			}
		} finally {
			setLoading(false);
		}
	}, [email, password, isOffline, t, refreshBranding, setTenantBranding]);

	const showContactCoach = useCallback(
		titleKey => {
			Alert.alert(t(titleKey), t('auth.contactCoachHint'));
		},
		[t],
	);

	const openLegal = useCallback(
		kind => {
			const url = kind === 'terms' ? termsOfServiceUrl(isRTL ? 'ar' : 'en') : privacyPolicyUrl(isRTL ? 'ar' : 'en');
			Linking.openURL(url).catch(() => {});
		},
		[isRTL],
	);

	const startForgotPassword = useCallback(() => {
		const mail = (email || '').trim();
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
			Alert.alert(t('auth.forgotPassword'), t('auth.errors.invalidEmail'));
			return;
		}
		Alert.alert(t('auth.forgotPassword'), t('auth.forgotPasswordConfirm'), [
			{ text: t('auth.forgotCancel'), style: 'cancel' },
			{
				text: t('auth.forgotSendOtp'),
				onPress: async () => {
					try {
						await apiClient.post('/auth/forgot-password', { email: mail }, { silentErrors: true });
						Alert.alert(t('auth.resetTitle'), t('auth.resetCheckEmail'));
					} catch (e) {
						Alert.alert(t('auth.forgotPassword'), e?.response?.data?.message || t('auth.errors.serverError'));
					}
				},
			},
		]);
	}, [email, t]);

	if (initializing) return <LoadingScreen isRTL={isRTL} topH={320} />;

	const keyboardOpen = keyboardHeight > 0;

	return (
		<>
			<StatusBar barStyle='light-content' backgroundColor='transparent' translucent />
			<View style={{ flex: 1, backgroundColor: SCREEN_BG }}>
				<KeyboardAvoidingView
					style={{ flex: 1 }}
					behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
					keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}>
					<ScrollView
						ref={scrollRef}
						contentContainerStyle={{
							flexGrow: 1,
							paddingBottom: keyboardOpen ? Math.max(keyboardHeight * 0.15, 24) : Math.max(insets.bottom, 16),
						}}
						keyboardShouldPersistTaps='handled'
						keyboardDismissMode='on-drag'
						showsVerticalScrollIndicator={false}
						bounces={false}
						automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
						style={{ flex: 1 }}>
						{/* Hero shrinks when keyboard is open so the form stays above it */}
						<View
							style={{
								flexGrow: keyboardOpen ? 0 : 1,
								flexShrink: 1,
								minHeight: keyboardOpen ? 0 : 280,
								maxHeight: keyboardOpen ? 120 : undefined,
								overflow: 'hidden',
							}}>
							<TopPanel isRTL={isRTL} t={t} insets={insets} appName={appName} logoUri={assets?.logo} onBack={handleBackToDiscovery} />
						</View>

						<Animated.View
							onLayout={event => {
								formAnchorY.current = event.nativeEvent.layout.y;
							}}
							style={[
								sheetStyle,
								{
									marginTop: keyboardOpen ? 0 : -16,
									backgroundColor: SHEET_BG,
									borderTopLeftRadius: 28,
									borderTopRightRadius: 28,
									paddingHorizontal: 24,
									paddingTop: 22,
									paddingBottom: Math.max(insets.bottom, 16) + 8,
									alignSelf: 'stretch',
								},
							]}>
							{/* Sheet head — title only; description moved to bottom */}
							<View
								style={{
									flexDirection: isRTL ? 'row-reverse' : 'row',
									alignItems: 'center',
									justifyContent: 'space-between',
									gap: 12,
								}}>
								<Text
									style={[
										getFontObject('800', isRTL),
										{
											flex: 1,
											fontSize: 22,
											color: '#10162B',
											textAlign: isRTL ? 'right' : 'left',
										},
									]}>
									{t('auth.welcomeBack')}
								</Text>
								<LangToggle locale={locale} setLocale={setLocale} />
							</View>

							{isOffline ? <View style={{ marginTop: 14 }}><AlertBanner icon={WifiOff} message={t('auth.offline')} type='warn' isRTL={isRTL} /></View> : null}
							{apiError ? <View style={{ marginTop: 14 }}><AlertBanner icon={AlertCircle} message={apiError} type='error' isRTL={isRTL} /></View> : null}

							<InputField
								label={t('auth.email')}
								placeholder={t('auth.emailPlaceholder')}
								value={email}
								onChangeText={handleEmailChange}
								onBlur={handleEmailBlur}
								onFocus={() => scrollFocusedFieldIntoView(40)}
								error={fieldErrors.email?.trim() ? fieldErrors.email : undefined}
								keyboardType='email-address'
								autoComplete='email'
								textContentType='emailAddress'
								Icon={Mail}
								inputRef={emailRef}
								onSubmitEditing={() => passwordRef.current?.focus()}
								isRTL={isRTL}
							/>

							<InputField
								label={t('auth.password')}
								placeholder={t('auth.passwordPlaceholder')}
								value={password}
								onChangeText={handlePasswordChange}
								onBlur={handlePasswordBlur}
								onFocus={() => scrollFocusedFieldIntoView(120)}
								error={fieldErrors.password?.trim() ? fieldErrors.password : undefined}
								secureTextEntry={!showPw}
								autoComplete='password'
								textContentType='password'
								Icon={Lock}
								inputRef={passwordRef}
								onSubmitEditing={handleLogin}
								isRTL={isRTL}
								rightIcon={
									<TouchableOpacity
										onPress={() => setShowPw(p => !p)}
										style={{ padding: 4 }}
										accessibilityLabel={showPw ? t('auth.hidePassword') : t('auth.showPassword')}>
										{showPw ? <EyeOff size={17} color='#8A93AB' strokeWidth={2} /> : <Eye size={17} color='#8A93AB' strokeWidth={2} />}
									</TouchableOpacity>
								}
							/>
							<View style={{ alignItems: isRTL ? 'flex-start' : 'flex-end', marginTop: 10 }}>
								<TouchableOpacity onPress={startForgotPassword} activeOpacity={0.7}>
									<Text style={[getFontObject('600', isRTL), { fontSize: 12, color: T.blue || '#2E5BE0' }]}>{t('auth.forgotPassword')}</Text>
								</TouchableOpacity>
							</View>

							<PrimaryButton label={t('auth.signInButton')} onPress={handleLogin} loading={loading} disabled={isOffline} isRTL={isRTL} />

							<View
								style={{
									flexDirection: isRTL ? 'row-reverse' : 'row',
									alignItems: 'center',
									justifyContent: 'center',
									marginTop: 18,
									gap: 18,
								}}>
								{[
									{ icon: Lock, label: t('auth.trust.encrypted') },
									{ icon: Users, label: t('auth.trust.members') },
									{ icon: Shield, label: t('auth.trust.trusted') },
								].map((item, i) => (
									<View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5 }}>
										<item.icon size={11} color='#8A93AB' strokeWidth={2} />
										<Text style={[getFontObject('500', isRTL), { fontSize: 10.5, color: '#8A93AB' }]}>{item.label}</Text>
									</View>
								))}
							</View>

							{!keyboardOpen ? (
								<View style={{ marginTop: 14, alignItems: 'center', paddingHorizontal: 8 }}>
									<Text style={[getFontObject('500', isRTL), { fontSize: 12.5, color: '#7A8399', textAlign: 'center' }]}>
										{t('auth.noAccountCoach')}
									</Text>
									<TouchableOpacity onPress={() => showContactCoach('auth.needAccount')} activeOpacity={0.7} style={{ marginTop: 6 }}>
										<Text style={[getFontObject('700', isRTL), { color: T.blue || '#2E5BE0', fontSize: 12.5 }]}>
											{t('auth.contactCoachCta')}
										</Text>
									</TouchableOpacity>
								</View>
							) : null}

							{!keyboardOpen ? (
								<View style={{ marginTop: 16, alignItems: 'center', gap: 8 }}>
									<View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 16 }}>
										<TouchableOpacity onPress={() => openLegal('privacy')} accessibilityRole="link">
											<Text style={[getFontObject('600', isRTL), { fontSize: 12, color: T.blue || '#2E5BE0' }]}>
												{t('legal.privacy')}
											</Text>
										</TouchableOpacity>
										<TouchableOpacity onPress={() => openLegal('terms')} accessibilityRole="link">
											<Text style={[getFontObject('600', isRTL), { fontSize: 12, color: T.blue || '#2E5BE0' }]}>
												{t('legal.terms')}
											</Text>
										</TouchableOpacity>
									</View>
									<Text
										style={[
											getFontObject('500', isRTL),
											{
												fontSize: 12.5,
												color: '#7A8399',
												textAlign: 'center',
												lineHeight: 18,
											},
										]}>
										{t('auth.subtitle')}
									</Text>
								</View>
							) : null}
						</Animated.View>
					</ScrollView>
				</KeyboardAvoidingView>
			</View>
		</>
	);
}
