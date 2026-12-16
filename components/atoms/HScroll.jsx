import React, { forwardRef, useEffect, useRef } from 'react';
import { ScrollView } from 'react-native';
import { useTranslation } from '../../helpers/i18n';

/**
 * A horizontal row that starts on the reading side: in Arabic the first item sits on the right
 * and the row opens scrolled to it. Native RTL is off in this app, so a plain horizontal
 * ScrollView would always start on the left.
 */
const HScroll = forwardRef(function HScroll({ contentContainerStyle, onContentSizeChange, children, ...rest }, ref) {
  const { isRTL } = useTranslation();
  const own = useRef(null);
  const placed = useRef(false);

  // The language can change while the row stays on screen: go back to the reading start.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    placed.current = isRTL;
    if (isRTL) own.current?.scrollToEnd({ animated: false });
    else own.current?.scrollTo({ x: 0, animated: false });
  }, [isRTL]);

  const setRef = node => {
    own.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };

  return (
    <ScrollView
      ref={setRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      {...rest}
      contentContainerStyle={[contentContainerStyle, { flexDirection: isRTL ? 'row-reverse' : 'row' }, isRTL ? { flexGrow: 1 } : null]}
      onContentSizeChange={(w, h) => {
        if (isRTL && !placed.current) {
          placed.current = true;
          own.current?.scrollToEnd({ animated: false });
        }
        onContentSizeChange?.(w, h);
      }}>
      {children}
    </ScrollView>
  );
});

export default HScroll;
