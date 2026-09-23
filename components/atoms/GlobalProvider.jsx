import React, {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';

const GlobalContext = createContext(null);

export function GlobalProvider({ children }) {
	const [isFloatingBarVisible, setIsFloatingBarVisible] = useState(true);
	const hideCountRef = useRef(0);

	/** Reference-counted hide/show — safe when multiple sheets overlap. */
	const setFloatingBarVisible = useCallback(visible => {
		if (visible) {
			hideCountRef.current = Math.max(0, hideCountRef.current - 1);
			if (hideCountRef.current === 0) setIsFloatingBarVisible(true);
			return;
		}
		hideCountRef.current += 1;
		setIsFloatingBarVisible(false);
	}, []);

	/** Absolute override (Chat fullscreen, etc.) — resets the hide counter. */
	const forceFloatingBarVisible = useCallback(visible => {
		hideCountRef.current = visible ? 0 : 1;
		setIsFloatingBarVisible(!!visible);
	}, []);

	const toggleFloatingBar = useCallback(() => {
		forceFloatingBarVisible(!isFloatingBarVisible);
	}, [forceFloatingBarVisible, isFloatingBarVisible]);

	const value = useMemo(
		() => ({
			isFloatingBarVisible,
			setIsFloatingBarVisible: forceFloatingBarVisible,
			setFloatingBarVisible,
			toggleFloatingBar,
		}),
		[
			isFloatingBarVisible,
			forceFloatingBarVisible,
			setFloatingBarVisible,
			toggleFloatingBar,
		]
	);

	return (
		<GlobalContext.Provider value={value}>
			{children}
		</GlobalContext.Provider>
	);
}

export function useGlobal() {
	const context = useContext(GlobalContext);

	if (!context) {
		throw new Error('useGlobal must be used inside GlobalProvider');
	}

	return context;
}

/**
 * Hide the bottom floating navigator while `open` is true.
 * Restores it on close/unmount. Safe with multiple concurrent sheets.
 */
export function useHideFloatingBar(open) {
	const { setFloatingBarVisible } = useGlobal();

	useEffect(() => {
		if (!open) return undefined;
		setFloatingBarVisible(false);
		return () => setFloatingBarVisible(true);
	}, [open, setFloatingBarVisible]);
}
